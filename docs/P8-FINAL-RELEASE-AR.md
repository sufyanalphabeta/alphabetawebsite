# دليل الإطلاق الموحد لـ AlfaBeta

تُنفّذ المراحل التالية في نافذة صيانة واحدة بعد قبول الإصدار ومراجعته. تحتاج خطة P8-CLEAN المطابقة للحالة الفعلية إلى موافقة مستقلة قبل تنفيذها. يظل Webhook معطلًا حتى قبول اختبار التحويل على الإنتاج تحت الحمل.

## 1. اكتشاف التكوين وحفظ الحالة

نفّذ من المسار المعتمد. قارِن تعديل Compose المحلي قبل تحديث checkout. احفظ الملف والتعديل كاملين في مساحة النسخ الخاصة، وتحقق من بقاء صورة Nginx على `nginx:1.31.9-alpine`. إذا حالت تعديلات الخادم دون انتقال Git آمن، توقّف لتسويتها قبل الصيانة.

```bash
cd /opt/alphabeta/apps/alphabetawebsite
git status --short
git rev-parse HEAD
git diff -- docker-compose.prod.yml
docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production config --quiet
docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production ps
git fetch origin main
```

بعد إعداد النسخة الجديدة وفق المرحلة 1 من [دليل P8-CLEAN](P8-CLEAN-CONTENT-RESET-AR.md)، احفظ التكوين وصورة CMS المعرّفة من الحاوية الحالية. تحفظ المرحلة نفسها قاعدة PostgreSQL والوسائط وصورة Web والتقارير.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
cp -p -- .env.production docker-compose.prod.yml "$BACKUP_DIR/"
git diff --binary -- docker-compose.prod.yml > "$BACKUP_DIR/compose.patch"
docker image save "$CMS_IMAGE_ID" > "$BACKUP_DIR/cms-image.tar"
(cd "$BACKUP_DIR" && sha256sum cms-image.tar .env.production docker-compose.prod.yml compose.patch > deployment-sha256.txt)
)
```

## 2. استعادة معزولة وتدقيق وتجربة

استخدم خطوات 2–5 من دليل P8-CLEAN للتحقق من تجزئات النسخ، واستعادة PostgreSQL والوسائط في شبكة Docker داخلية منفصلة، وإجراء Audit وDry Run وApply تجريبي. افحص مطابقة البصمات والحسابات والصلاحيات والمحتوى المحمي والوسائط. أبقِ التحرير متوقفًا حتى القرار. اجعل النسخ والتقارير متاحة لمسؤول التشغيل فقط. تبقى أدوات النسخ والاحتفاظ وتجديد SSL المجدولة على الخادم كما هي.

## 3. قرار المالك وتنفيذ الخطة المعتمدة

قدّم للمالك نتيجة تجربة الاستعادة وتقرير Dry Run الإنتاجي وبصمته. بعد اعتماد نفس البصمة، نفّذ المرحلتين 6–7 من دليل P8-CLEAN وتحقق من تقرير Audit الناتج. إذا تغيرت البصمة، ابدأ بخطة جديدة وموافقة جديدة. أكمل هذه الخطوة بينما CMS القديم يعمل لأن دليل التدقيق يتحقق من معرّف صورته.

## 4. انتقال الإصدار وبناء الخدمات

حدّث checkout إلى SHA النهائي الذي يحدده المالك من `main`. قارِن Compose بكل تعديل محفوظ وتحقق من تطابق ربط البيانات والشهادات، ثم نفّذ بناء CMS وإعادة إنشائه لتطبيق إعداد حد الرفع. أعِد بناء Web عبر إجراء P6 الذي يحفظ الصورة السابقة والأصول ويختبر المرشح قبل التحويل.

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
read -r -p "Approved release SHA: " release_sha
[[ "$release_sha" =~ ^[0-9a-f]{40}$ ]]
test "$(git branch --show-current)" = main
test -z "$(git status --porcelain --untracked-files=no)"
git merge-base --is-ancestor "$release_sha" origin/main
git merge --ff-only "$release_sha"
test "$(git rev-parse HEAD)" = "$release_sha"
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
"${DC[@]}" config --quiet
"${DC[@]}" build cms
"${DC[@]}" up -d --no-deps --no-build --wait --wait-timeout 180 cms
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps
)
```

تحقق من إعداد `/etc/alphabeta/rebuild-web.conf` وصلاحيات دليل حالته قبل تشغيل السكربت. تكفي إعادة إنشاء `cms` وإعادة بناء وتحويل `web` لهذا الإصدار. استمر باستخدام Nginx وPostgreSQL الجاريين.

## 5. القبول والتراجع

افحص HTTPS وCMS وAPI وSitemap والمسارات والحالة المتوقعة 404 بعد إعادة البناء. تحقق من Canonical والتنقل والصور، وجرّب الجوال وسطح المكتب. أعد مراجعة سلامة بيانات Strapi والوسائط والحسابات والصلاحيات بعد تغيير الخدمة. افحص كذلك سلوك Web عند تعذر CMS وتوقيت التحويل تحت حمل مراقب.

- إذا فشل بناء Web، احتفظ بالخدمة الحالية. إذا فشل التحويل، راجع تقرير سكربت P6 وحالته للتحقق من rollback، ثم استخدم وضع الاستعادة من الدليل الإنتاجي عند طلبه.
- إذا فشلت صحة CMS، استخدم صورة الحاوية المحفوظة وتكوين Compose الحالي المتحقق منه. استخرج اسم الصورة المحلول بأمر Compose أدناه، ثم أعد إنشاء CMS وحده. تحقق من صحة الخدمة.
- أثر تغيير محتوى P8-CLEAN مستقل عن الرجوع إلى الصور السابقة. عند الحاجة إلى استعادة بيانات الإنتاج، اتبع قسم التراجع في دليل P8-CLEAN وبعد قرار المالك ونسخة من الوضع الحالي. تحقق من استعادة معزولة أولًا، ومن تطابق حالة Web مع المحتوى المستعاد.

```bash
cd /opt/alphabeta/apps/alphabetawebsite
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf REBUILD_RECOVER_ONLY=1 bash deployment/rebuild/rebuild-web.sh
```

```bash
(
set -Eeuo pipefail
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
read -r -p "Protected backup folder: " backup_dir
(cd "$backup_dir" && sha256sum -c deployment-sha256.txt)
old_cms=$(sed -n 's/^CMS_IMAGE_ID=//p' "$HOME/.p8c-session.sh")
[[ "$old_cms" =~ ^sha256:[a-f0-9]{64}$ ]]
cms_tag=$("${DC[@]}" config --format json | node -e 'const c=JSON.parse(require("node:fs").readFileSync(0)); process.stdout.write(c.services.cms.image || (c.name + "-cms"));')
test -n "$cms_tag"
docker image inspect "$old_cms" >/dev/null 2>&1 || docker image load -i "$backup_dir/cms-image.tar"
docker image tag "$old_cms" "$cms_tag"
"${DC[@]}" up -d --no-deps --no-build --force-recreate --wait --wait-timeout 180 cms
)
```

بعد التحقق النهائي، أبقِ الصور والنسخ متاحة وفق مدة الاحتفاظ المعتمدة وأعد فتح التحرير من Strapi.
