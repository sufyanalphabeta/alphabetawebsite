# دليل الإطلاق الموحد لـ AlfaBeta

نفّذ من حساب التشغيل المعتمد وفي نافذة صيانة واحدة. أوقف تعديلات المحتوى قبل النسخ. تحتاج خطة P8-CLEAN إلى موافقة المالك على بصمتها. يبقى Webhook معطلًا.

## 1. فحص الموارد وحفظ المصدر والتكوين

راجع استخدام المعالج والذاكرة ومساحة Docker والنسخ الاحتياطية. الخادم سبق أن أظهر نحو 2 vCPU و8 GB RAM و48 GB مساحة متوفرة. تحقّق مجددًا قبل حجز مساحة لنسخ PostgreSQL والوسائط وصور Docker وبيئة الاستعادة. خطّط للبناء بالتتابع.

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
nproc
free -h
df -h /opt/alphabeta /var/backups/alphabeta "$(docker info --format '{{.DockerRootDir}}')"
docker system df
"${DC[@]}" config --quiet
"${DC[@]}" ps
git status --short
)
```

احفظ حالة الإنتاج قبل تحديث checkout. راجع ملف الفرق المحمي مع المالك داخل جلسة التشغيل وأعد تطبيق ما يلزم بعد التحديث وقبل تشغيل أي أمر Compose يغيّر الحاويات. ثبّت Nginx على `nginx:1.31.9-alpine` وتحقق من نقاط ربط البيانات والوسائط والشهادات. توقّف إذا بقي تعارض في التكوين. استخدم النسخة الكاملة للمقارنة والـpatch مرجعًا، ولا تطبّقه آليًا.

```bash
(
set -Eeuo pipefail
umask 077
cd /opt/alphabeta/apps/alphabetawebsite
STATE="$HOME/.p8-release-backup"
test ! -e "$STATE"
test "$(git branch --show-current)" = main
BACKUP=$(mktemp -d /var/backups/alphabeta/p8-release.XXXXXXXX)
git rev-parse HEAD > "$BACKUP/source-before.txt"
git status --short > "$BACKUP/git-status.txt"
git diff --binary HEAD -- docker-compose.prod.yml > "$BACKUP/compose.patch"
cp -- .env.production docker-compose.prod.yml "$BACKUP/"
printf '%s\n' "$BACKUP" > "$STATE"
printf 'Protected backup: %s\n' "$BACKUP"
)
```

## 2. إتاحة أداة الصيانة عبر تحديث checkout فقط

إذا ظهر تعديل متتبّع لـCompose، تسمح الكتلة بتسويته فقط عندما يطابق الملف المحفوظ وملف الإصدار المعتمد بايتًا ببايت. أي فرق آخر يوقف الانتقال إلى أن يراجعه المالك. تمنع المقارنة انحدار SHA أو استخدام نسخة خارج `origin/main`. لا تشغّل بناءً أو إعادة إنشاء للحاويات في هذه المرحلة.

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
read -r -p "Approved release SHA: " release_sha
[[ "$release_sha" =~ ^[0-9a-f]{40}$ ]]
test "$(git branch --show-current)" = main
git fetch origin main
git merge-base --is-ancestor "$release_sha" origin/main
git merge-base --is-ancestor HEAD "$release_sha"
git cat-file -e "$release_sha:apps/cms/maintenance/content-reset.cjs"
if ! git diff --quiet HEAD -- docker-compose.prod.yml; then
  IFS= read -r backup < "$HOME/.p8-release-backup"
  test "$(git rev-parse HEAD)" = "$(cat "$backup/source-before.txt")"
  cmp -- "$backup/docker-compose.prod.yml" docker-compose.prod.yml
  git show "$release_sha:docker-compose.prod.yml" > "$backup/compose-in-release.yml"
  cmp -- "$backup/compose-in-release.yml" docker-compose.prod.yml
  git restore --source=HEAD --worktree --staged -- docker-compose.prod.yml
fi
test -z "$(git status --porcelain --untracked-files=no)"
git merge --ff-only "$release_sha"
test "$(git rev-parse HEAD)" = "$release_sha"
test -f apps/cms/maintenance/content-reset.cjs
)
```

## 3. النسخ والاستعادة والتجربة

اتبع [دليل P8-CLEAN](P8-CLEAN-CONTENT-RESET-AR.md) بالترتيب التالي مع بقاء صورة CMS الأصلية قيد التشغيل:

نفّذ الخطوة 1 من P8-CLEAN لنسخ PostgreSQL والوسائط وصورة Web، ثم احفظ معرّف وصورة CMS الأصلية بالكتلة التالية قبل التصدير. مسار `~/.p8c-session.sh` خاص بجلسة P8-CLEAN. تحمي دالة `assert_original_cms` مراحل الصيانة والكتابة. بعد ترقية CMS استخدم فحوص الخدمات والـAPI مع الحاوية الجديدة.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
IFS= read -r backup < "$HOME/.p8-release-backup"
test -d "$backup"
printf '%s\n' "$CMS_IMAGE_ID" > "$backup/cms-image-id.txt"
docker image save "$CMS_IMAGE_ID" > "$backup/cms-image.tar"
(cd "$backup" && sha256sum cms-image.tar cms-image-id.txt .env.production docker-compose.prod.yml compose.patch source-before.txt > SHA256SUMS)
)
```

بعد حفظ الصورتين، أكمل الخطوات التالية من دليل P8-CLEAN.\n\n| خطوات P8-CLEAN | الإجراء |
| --- | --- |
| 1b | تصدير المحتوى وإجراء Audit وحفظ بصمات النسخ |
| 2 | التحقق من النسخ والأرشيف والتصدير |
| 3 | الاستعادة في شبكة Docker داخلية وقاعدة منفصلة بلا بريد أو Webhook |
| 4 و5 | Audit ومطابقة الاستعادة ومراجعة العوائق والنطاق، وإعادة النسخ والتجربة إذا تغير المحتوى |
| 6 | Dry Run ثم Apply في الاستعادة المعزولة |
| 7 | التحقق من البيانات المحمية والمراجع والوسائط |
| 8 و9 | Dry Run للإنتاج ثم موافقة مستقلة من المالك على بصمة الخطة |
| 10 | Apply في الإنتاج ثم Audit بينما CMS الأصلي يعمل |

## 4. تحديث CMS ثم بناء Web وتحويله

بعد نجاح الخطوة 10 ومراجعة Audit، تحقق من أي إعداد Compose محلي أُعيد تطبيقه. نفّذ بناء CMS واختبار صحته ثم ابدأ Web بالتتابع. يتولى إجراء P6 خطوة 11 من دليل P8-CLEAN، مع حفظ الصورة والأصول والتحقق قبل التحويل. افحص إعداد `/etc/alphabeta/rebuild-web.conf` وصلاحيات مجلد الحالة. تبقى Nginx وPostgreSQL على الحاويتين العاملتين.

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
"${DC[@]}" config --quiet
"${DC[@]}" build cms
"${DC[@]}" up -d --no-deps --no-build --wait --wait-timeout 180 cms
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps
)
```

## 5. التحقق النهائي

نفّذ الخطوة 12 من P8-CLEAN للتحقق من الصفحات والروابط القديمة وSitemap. وفي نافذة الاعتماد افحص HTTPS وصحة CMS وAPI وCanonical والوسائط والحسابات والصلاحيات. قارن مع تقرير الحماية من الخطوة 7، وافحص الجوال وسطح المكتب والوضعين الفاتح والداكن. قبل إغلاق النافذة تحقّق من التحويل تحت حمل مراقب، وأبقِ Webhook معطلًا.


بعد ترقية CMS، تشغّل الكتلة التالية فحصًا للقراءة فقط. تُحدِّد الحاوية الحالية من Compose، وتقارن هوية قاعدة البيانات، وتسجل معرّف الصورة الجديدة دون اشتراط مساواتها للصورة المحفوظة.

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
active_cms=$("${DC[@]}" ps -q cms)
test -n "$active_cms"
docker inspect -f '{{.Image}} {{.State.Health.Status}}' "$active_cms"
cms_db=$("${DC[@]}" exec -T cms printenv DATABASE_NAME)
test -n "$cms_db"
test "$cms_db" = "$("${DC[@]}" exec -T db printenv POSTGRES_DB)"
test "$cms_db" != p8c_restore
test "$cms_db" = "$("${DC[@]}" exec -T db sh -ec 'exec psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT current_database()"')"
test "$("${DC[@]}" exec -T db sh -ec 'exec psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM software_products"')" = 0
)
```
## 6. الاسترجاع حسب نوع العطل

1. **المصدر:** استرجع SHA من `source-before.txt` في المسار المسجل داخل `~/.p8-release-backup`. احفظ أي تعديلات لاحقة أولًا. للتدقيق أو إعادة البناء أنشئ worktree على ذلك SHA باستخدام `git worktree add --detach <recovery-path> <prior-sha>` مع مسار فارغ معتمد. يبقى checkout الإنتاجي وتكوينه محفوظين حتى يقرر المالك أي نسخة ستبنى. انتقال Git وحده لا يغير الحاويات أو المحتوى.
2. **CMS:** استخدم صورة الحاوية الأصلية من النسخة المحمية. تحقق من التوافق مع قاعدة البيانات الحالية قبل إعادة إنشاء CMS وحده. أوامر الاسترجاع أدناه لا تستخدم جلسة P8-CLEAN.
3. **Web:** بعد فشل البناء، تحقّق من استمرار الصورة الحالية. لمعالجة تحويل متعثر، شغّل وضع الاستعادة أدناه. للتراجع اليدوي بعد تحويل ناجح، استخدم صورة Web المحفوظة في P8-CLEAN واتبع قسم التعافي في [دليل إصدار الإنتاج](deployment/PRODUCTION-RELEASE-AR.md) لكي يعاد تحميل Nginx ويُتحقق من التوجيه.
4. **المحتوى وPostgreSQL:** إعادة صور CMS أو Web لا تعيد وثائق حذفها P8-CLEAN. وقد يعرض Web القديم HTML أو Sitemap من وقت سابق. استرجع محتوى بعينه من التصدير عند الإمكان. تتطلب الاستعادة الكاملة موافقة مستقلة ونسخة حديثة من الحالة الحالية واستعادة معزولة ناجحة، ثم تنفيذ إجراء PostgreSQL المعتمد في الخطوة 13 وإعادة بناء Web. لا تُحذف أي وحدات تخزين ولا تُستعاد قاعدة الإنتاج آليًا.

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf REBUILD_RECOVER_ONLY=1 bash deployment/rebuild/rebuild-web.sh
)
```

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
IFS= read -r backup < "$HOME/.p8-release-backup"
(cd "$backup" && sha256sum -c SHA256SUMS)
IFS= read -r old_cms < "$backup/cms-image-id.txt"
[[ "$old_cms" =~ ^sha256:[a-f0-9]{64}$ ]]
cms_tag=$("${DC[@]}" config --format json | node -e 'const c=JSON.parse(require("node:fs").readFileSync(0)); process.stdout.write(c.services.cms.image || (c.name + "-cms"));')
test -n "$cms_tag"
docker image inspect "$old_cms" >/dev/null 2>&1 || docker image load -i "$backup/cms-image.tar"
docker image tag "$old_cms" "$cms_tag"
"${DC[@]}" up -d --no-deps --no-build --force-recreate --wait --wait-timeout 180 cms
test "$(docker inspect -f '{{.Image}}' "$("${DC[@]}" ps -q cms)")" = "$old_cms"
)
```

احتفظ بالنسخ والصور وتقارير التدقيق وبيئة الاستعادة إلى أن يعتمد المالك نتيجة التحقق النهائي. بعد القبول، نفّذ تنظيف بيئة الاستعادة المعزولة وفق دليل P8-CLEAN، واحفظ النسخ والصور وفق مدة الاحتفاظ، وأعد فتح تحرير المحتوى في Strapi.
