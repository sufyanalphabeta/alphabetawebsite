# إعادة ضبط المحتوى التجاري في Strapi (P8-CLEAN)

قرر المالك إزالة المحتوى التجاري والتجريبي القديم، ثم إدخال المحتوى الفعلي يدويًا من Strapi. أُلغي مسار استرجاع المسودات القديمة P8-A.1. يُنفَّذ هذا الدليل بعد دمج الفرع واعتماد المالك. يبقى Webhook إعادة البناء متوقفًا طوال العملية.

## ما يُحذف وما يبقى

**يُحذف** كل إصدار من كل وثيقة في 21 نوعًا: المسودات، والمنشورة، والمنشورة بلا مسودة التي لا تظهر في Content Manager، وكل اللغات:
- البرمجيات وفئاتها، وميزاتها، ووحداتها، وأسئلتها.
- الخدمات، والقطاعات، والعملاء، والشركاء، وأنواع الشركاء.
- قصص النجاح ومؤشراتها، وآراء العملاء.
- فئات الأسئلة الشائعة وعناصرها.
- أقسام الدعم ومقالاته، وفئات التحميلات وعناصرها.
- الصفحات التحريرية (Pages)، وملف الشركة (Company Profile).

يُحذف مع كل وثيقة ما يتبعها فقط: مكوّناتها، وروابط علاقاتها، وروابط وسائطها.

**يبقى دون تغيير**، ويُتحقق منه ببصمات قبل التثبيت:
- حسابات المشرفين، والأدوار والصلاحيات، ورموز API والنقل.
- إعدادات Strapi والـ Webhooks.
- إعدادات الموقع، والشعار، ومعلومات الاتصال، والمكاتب، وإعدادات SEO الافتراضية، والقائمة العلوية والتذييل.
- رسائل التواصل، ومشتركو النشرة، ولغات i18n.
- سجلات مكتبة الوسائط وملفاتها الفعلية: الأداة لا تلمس مجلد الرفع ولا تُركّبه أصلًا.
- مخطط قاعدة البيانات.

لإبقاء نوع من الأنواع المحذوفة، مرّر `--keep <uid>`. مثال: `--keep api::company-profile.company-profile`. يدخل هذا الخيار في بصمة الخطة.

## الأداة وضماناتها

الأداة `apps/cms/maintenance/content-reset.cjs` يدوية. لا يستدعيها Strapi عند التشغيل، ولا تدخل صورة CMS، ولا يوجد Seed يعيد المحتوى بعد إعادة التشغيل. أوضاعها:
- `audit`: جرد للقراءة فقط.
- `export`: نسخة JSON مرجعية من المحتوى قبل الحذف. **ليست ملف استيراد**: تُستخدم لنسخ نص أو قيمة يدويًا. الاسترجاع الكامل من `postgres.dump` فقط.
- `dry-run`: خطة للقراءة فقط.
- `apply`: التنفيذ.

`audit` و`export` و`dry-run` تعمل في معاملة `READ ONLY`، فلا تستطيع الكتابة في القاعدة.

يحوي كل تقرير أيضًا:
- `editorialReview`: كل نص في البيانات المحمية التحريرية (إعدادات الموقع، SEO، القائمة العلوية، التذييل، المكاتب). الأداة لا تعدّلها، ويراجعها المالك بحثًا عن ادعاءات تسويقية غير موثقة أو إشارات إلى محتوى قديم.
- `notices`: ملاحظات لا تمنع التنفيذ. منها أن `maintenance_mode` في إعدادات الموقع **لا تقرؤه الواجهة العامة**، فتفعيله لا يغلق الموقع. لا يضيف هذا الإصدار وضع صيانة.
- `webhooks`: عدد الـ Webhooks وعدد المفعّل منها.

ضمانات التنفيذ:
- تفتح Strapi دون Bootstrap ودون مزامنة المخطط، فلا تُطلق Webhooks ولا ترسل بريدًا.
- تحذف عبر Document Service داخل معاملة `SERIALIZABLE` واحدة مع قفل استشاري.
- يرفض `apply` التنفيذ في ثلاث حالات:
  - اختلاف القاعدة المتصلة عن `--database`؛
  - اختلاف الخطة عن `--expect`، وأي تعديل في المحتوى بعد Dry Run يغيّرها؛
  - وجود عائق (`blockers`). أنواعه:
    - `link-to-reset-content`: نص أو رابط في بيانات محمية يشير إلى صفحة ستُحذف، نسبيًا (`/software/<slug>`) أو مطلقًا على نطاق الموقع. الأداة لا تعدّل البيانات المحمية ولا تحذف عناصر القائمة.
    - `release-action-to-reset-content`: إصدار (Release) لم يُنفَّذ بعد يتضمن وثيقة ستُحذف.
    - `missing-documentId`: صف تالف بلا معرّف وثيقة.
- قبل التثبيت تتحقق الأداة من:
  - خلو الأنواع المحذوفة تمامًا؛
  - عدم بقاء روابط علاقات أو وسائط معلّقة؛
  - عدم ظهور مكوّنات يتيمة جديدة؛
  - تطابق بصمة كل صف محمي.

  أي اختلاف يعيد المعاملة كاملة. التشغيل الثاني لا يغيّر شيئًا (`nothing-to-reset`).

كل عائق رابط يذكر: نوع المحتوى `uid`، ومعرّف الوثيقة `documentId`، والحالة واللغة، ومسار الحقل `field` (مثل `nav_items[0].children[0].url`)، والقيمة الحالية `url`، والسبب `reason`، والتصحيح المقترح `correction`، والموضع في اللوحة `location` و`adminPath`. يصحّح المحرر الحقل من Content Manager وينشر، ثم يُعاد الفحص.

## طريقة التنفيذ

نفّذ الكتل في جلسة SSH واحدة على الخادم وبهوية النشر:
- كل كتلة محاطة بقوسين `( ... )`. فشل أي أمر يوقف الكتلة وحدها ولا يغلق الجلسة.
- الكتلة الناجحة تنتهي بسطر `P8C block N OK`. إذا لم يظهر فتوقف.
- تُحفظ القيم في ملف جلسة، وتُحفظ التقارير في مجلد النسخ بصلاحية 700.

**تصحيح تحديد صورة CMS.** خدمة `cms` تُبنى بـ `build:` دون `image:`. لذلك قد يعيد `docker compose config --images cms` اسمًا لا يطابق الصورة التي تشغّلها الحاوية فعلًا، مثلًا بعد بناء جديد لم تُعَد بعده الحاوية. يقرأ هذا الدليل معرّف الصورة من الحاوية العاملة نفسها ويثبّته، ويتحقق منه قبل كل كتلة. تعمل الأداة بهذه الصورة نفسها وعلى شبكة الحاوية نفسها. متغيرات بيئتها منسوخة من الحاوية بعد حذف متغيرات SMTP والبريد.

## الخطوات

### 1. نسخة احتياطية جديدة

عدّل `BACKUP_ROOT` إلى مساحة النسخ المعتمدة خارج مجلد المشروع. تبدأ هنا نافذة منع تحرير المحتوى.

```bash
(
set -Eeuo pipefail
umask 077
BACKUP_ROOT='/var/backups/alphabeta'   # عدّل إلى المسار المعتمد
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
test -d "$BACKUP_ROOT"
test ! -e "$HOME/.p8c-session.sh"
test -z "$(docker ps -aq --filter name=p8c-restore-)"
test -f apps/cms/maintenance/content-reset.cjs
CMS_CID=$("${DC[@]}" ps -q cms)
test -n "$CMS_CID"
CMS_IMAGE_ID=$(docker inspect -f '{{.Image}}' "$CMS_CID")
CMS_DATABASE=$(docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$CMS_CID" | sed -n 's/^DATABASE_NAME=//p')
test -n "$CMS_DATABASE"
test "$CMS_DATABASE" != p8c_restore
test "$CMS_DATABASE" = "$("${DC[@]}" exec -T db printenv POSTGRES_DB)"
HOOKS=$("${DC[@]}" exec -T db sh -ec 'exec psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM strapi_webhooks WHERE enabled"')
test "$HOOKS" = 0 || { echo "enabled webhooks: $HOOKS. Stop: the owner decides before any reset." >&2; exit 1; }
BACKUP_DIR="$BACKUP_ROOT/p8c-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -m 700 -- "$BACKUP_DIR"
{
  echo 'cd /opt/alphabeta/apps/alphabetawebsite || return 1'
  echo 'DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)'
  printf 'BACKUP_DIR=%q\nCMS_DATABASE=%q\nCMS_IMAGE_ID=%q\n' "$BACKUP_DIR" "$CMS_DATABASE" "$CMS_IMAGE_ID"
  echo 'RESTORE_NET=p8c-restore-net'
  echo 'CMS_CID=$("${DC[@]}" ps -q cms)'
  echo 'test "$CMS_DATABASE" != p8c_restore || return 1'
  echo 'assert_original_cms() { test -n "$CMS_CID" && test "$(docker inspect -f "{{.Image}}" "$CMS_CID")" = "$CMS_IMAGE_ID" || { echo "original cms image changed" >&2; return 1; }; }'
  echo 'MAINT=(docker run --rm --pull never --network "container:$CMS_CID" --env-file "$BACKUP_DIR/maint.env" -v "$PWD/apps/cms/maintenance:/maintenance:ro" --entrypoint node "$CMS_IMAGE_ID" /maintenance/content-reset.cjs)'
  echo 'RMAINT=(docker run --rm --pull never --network "$RESTORE_NET" --env-file "$BACKUP_DIR/restore-cms.env" -v "$PWD/apps/cms/maintenance:/maintenance:ro" --entrypoint node "$CMS_IMAGE_ID" /maintenance/content-reset.cjs)'
} > "$HOME/.p8c-session.sh"
chmod 600 "$HOME/.p8c-session.sh"
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$CMS_CID" | awk 'NF && !/^(SMTP_|EMAIL_)/' > "$BACKUP_DIR/maint.env"
git rev-parse HEAD > "$BACKUP_DIR/source.txt"
sha256sum apps/cms/maintenance/*.cjs > "$BACKUP_DIR/tool.sha256"
docker inspect -f '{{.Image}}' "$("${DC[@]}" ps -q web)" > "$BACKUP_DIR/web-before.txt"
docker image save "$(cat "$BACKUP_DIR/web-before.txt")" > "$BACKUP_DIR/web-image.tar"
"${DC[@]}" exec -T db sh -ec 'exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$BACKUP_DIR/postgres.dump"
"${DC[@]}" exec -T cms tar -C /app/apps/cms/public/uploads -czf - . > "$BACKUP_DIR/strapi-uploads.tar.gz"
echo "P8C block 1 OK: $BACKUP_DIR"
)
```

ثم تصدير المحتوى الحالي بصيغة JSON، ومنه الركيزة وPOSFlow بآخر تعديلاتهما، وجرد الإنتاج لحظة النسخ (`prod-audit-at-backup.json`). يُقارن هذا الجرد لاحقًا بالنسخة المستعادة لإثبات أنها مطابقة لهذه النسخة. كلا الأمرين للقراءة فقط.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
"${MAINT[@]}" export --database "$CMS_DATABASE" > "$BACKUP_DIR/content-export.json"
"${MAINT[@]}" audit --database "$CMS_DATABASE" > "$BACKUP_DIR/prod-audit-at-backup.json"
(cd "$BACKUP_DIR" && sha256sum postgres.dump strapi-uploads.tar.gz web-image.tar content-export.json prod-audit-at-backup.json > sha256.txt)
echo "P8C block 1b OK"
)
```

تحوي النسخ تجزئات كلمات المرور، ورموز API، ورسائل العملاء، وكل المحتوى. ويحوي `maint.env` أسرار الإنتاج. أبقِ المجلد بصلاحية 700، ولا تنقله إلا إلى التخزين المعتمد عبر قناة مشفرة.

### 2. التحقق من النسخة

يجب أن يطبع السطر الأخير وثائق الركيزة وPOSFlow بحالتها.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8c-session.sh"
assert_original_cms
(cd "$BACKUP_DIR" && sha256sum -c sha256.txt)
"${DC[@]}" exec -T db pg_restore -l < "$BACKUP_DIR/postgres.dump" | awk '/TABLE DATA public software_products/ { found=1 } END { exit !found }'
tar -tzf "$BACKUP_DIR/strapi-uploads.tar.gz" > /dev/null
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
const p = r.documents["api::software-product.software-product"];
console.log("products rows:", p.length);
for (const d of p) if (/rakiza|posflow/i.test(d.slug)) console.log(d.documentId, d.slug, d.publishedAt ? "published" : "draft", d.updatedAt);
' < "$BACKUP_DIR/content-export.json"
echo "P8C block 2 OK"
)
```

### 3. استعادة معزولة

تعمل بيئة الاستعادة على شبكة Docker داخلية `--internal`، بلا إنترنت ولا وصول إلى شبكات الإنتاج. تستخدم قاعدة جديدة `p8c_restore` وأسرارًا عشوائية خاصة بها، ويشير SMTP إلى منفذ محلي مغلق. تُعطَّل كل Webhooks في القاعدة المستعادة قبل تشغيل Strapi.

تُبنى البيئة من جديد من نسخة الخطوة 1، ولا تُستخدم أي بيئة استعادة سابقة على الخادم (مثل `p8a-restore-*`) لأن بياناتها لا تطابق النسخة الجديدة. إذا وُجدت فلا تلمسها، وتوقف الكتلة إن وُجدت حاوية أو شبكة باسم `p8c-restore`.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
test -z "$(docker ps -aq --filter name=p8c-restore-)"
if docker network inspect "$RESTORE_NET" > /dev/null 2>&1; then echo "network $RESTORE_NET exists" >&2; exit 1; fi
rnd() { openssl rand -hex 24; }
DB_PASS=$(rnd)
printf 'POSTGRES_USER=restore\nPOSTGRES_DB=p8c_restore\nPOSTGRES_PASSWORD=%s\n' "$DB_PASS" > "$BACKUP_DIR/restore-db.env"
{
  printf 'DATABASE_HOST=p8c-restore-db\nDATABASE_PORT=5432\nDATABASE_NAME=p8c_restore\nDATABASE_USERNAME=restore\nDATABASE_PASSWORD=%s\n' "$DB_PASS"
  app_key_one=$(rnd)
  app_key_two=$(rnd)
  printf 'APP_KEYS=%s,%s\n' "$app_key_one" "$app_key_two"
  for var in ADMIN_JWT_SECRET API_TOKEN_SALT JWT_SECRET TRANSFER_TOKEN_SALT; do
    value=$(rnd)
    printf '%s=%s\n' "$var" "$value"
  done
  printf 'SMTP_HOST=127.0.0.1\nSMTP_PORT=9\nSMTP_USER=\nSMTP_PASS=\nPUBLIC_URL=http://127.0.0.1:1337\nCORS_ORIGINS=http://127.0.0.1\n'
} > "$BACKUP_DIR/restore-cms.env"
docker network create --internal --label "ly.alphabeta.restore=$BACKUP_DIR" "$RESTORE_NET"
docker run -d --pull never --name p8c-restore-db --label "ly.alphabeta.restore=$BACKUP_DIR" --network "$RESTORE_NET" --env-file "$BACKUP_DIR/restore-db.env" postgres:16-alpine
for attempt in {1..45}; do
  if timeout 5 docker exec p8c-restore-db pg_isready -h 127.0.0.1 -U restore -d p8c_restore >/dev/null; then break; fi
  sleep 2
done
test "$(timeout 5 docker exec p8c-restore-db psql -At -U restore -d p8c_restore -c 'SELECT current_database()')" = p8c_restore
docker exec -i p8c-restore-db sh -ec 'exec pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$BACKUP_DIR/postgres.dump"
docker exec p8c-restore-db sh -ec 'exec psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE strapi_webhooks SET enabled = false"'
test "$(docker exec p8c-restore-db sh -ec 'exec psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM strapi_webhooks WHERE enabled"')" = 0
mkdir -m 700 -- "$BACKUP_DIR/restore-uploads"
tar -xzf "$BACKUP_DIR/strapi-uploads.tar.gz" -C "$BACKUP_DIR/restore-uploads"
docker run -d --pull never --name p8c-restore-cms --label "ly.alphabeta.restore=$BACKUP_DIR" --network "$RESTORE_NET" --env-file "$BACKUP_DIR/restore-cms.env" -v "$BACKUP_DIR/restore-uploads:/app/apps/cms/public/uploads" "$CMS_IMAGE_ID"
health='fetch("http://127.0.0.1:1337/_health",{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.status===204?0:1),()=>process.exit(1))'
for attempt in {1..45}; do timeout 5 docker exec p8c-restore-cms node -e "$health" && break; sleep 2; done
docker exec p8c-restore-cms node -e "$health"
docker exec p8c-restore-cms node -e 'fetch("https://example.com",{signal:AbortSignal.timeout(5000)}).then(()=>process.exit(1),()=>process.exit(0))'
docker exec p8c-restore-cms node -e 'require("dns").lookup("db",(e)=>process.exit(e?0:1))'
echo "P8C block 3 OK"
)
```

### 4. Audit المحتوى والتحقق من أساس الاستعادة

تتحقق الكتلة أولًا من أن البيئة المستعادة تطابق جرد الإنتاج لحظة النسخ: نفس الوثائق والصفوف ونفس أعداد البيانات المحمية. أي اختلاف يعني أن الاستعادة لا تمثل هذه النسخة، فتتوقف الكتلة.

ثم تطبع عدد الوثائق والصفوف لكل نوع، والعوائق بتفاصيلها، والملاحظات. وتكتب نصوص البيانات المحمية في `editorial-review.txt` لمراجعة المالك.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
"${RMAINT[@]}" audit --database p8c_restore > "$BACKUP_DIR/restore-audit.json"
base='const r = JSON.parse(require("fs").readFileSync(0)); console.log(JSON.stringify([r.scope, r.types.map((t) => [t.uid, t.list]), r.blockers.map((b) => [b.kind, b.uid, b.documentId, b.field, b.url]), r.protected["api::site-setting.site-setting"], r.protected["admin::user"], r.protected["plugin::upload.file"], r.editorialReview]))'
node -e "$base" < "$BACKUP_DIR/prod-audit-at-backup.json" > "$BACKUP_DIR/production-comparison.json"
node -e "$base" < "$BACKUP_DIR/restore-audit.json" > "$BACKUP_DIR/restore-comparison.json"
diff -q "$BACKUP_DIR/production-comparison.json" "$BACKUP_DIR/restore-comparison.json"
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
console.log("totals:", JSON.stringify(r.totals));
for (const t of r.types) console.log(t.uid, "documents", t.documents, "rows", t.rows, "published-only", t.publishedOnly);
console.log("blockers:", r.blockers.length);
for (const b of r.blockers) console.log(JSON.stringify(b, null, 1));
for (const n of r.notices) console.log("notice:", n.kind, n.field, n.value);
console.log("webhooks:", JSON.stringify(r.webhooks));
console.log("protected:", JSON.stringify(r.protected));
' < "$BACKUP_DIR/restore-audit.json"
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
for (const v of r.editorialReview) console.log([v.uid, v.status, v.locale ?? "-", v.field, v.value.replace(/\s+/g, " ")].join(" | "));
' < "$BACKUP_DIR/restore-audit.json" > "$BACKUP_DIR/editorial-review.txt"
wc -l < "$BACKUP_DIR/editorial-review.txt"
echo "P8C block 4 OK"
)
```

إذا ظهر عائق:
- `link-to-reset-content`: افتح `adminPath` في لوحة الإنتاج، وعدّل الحقل `field` إلى صفحة باقية (مثل `/software`) أو احذف العنصر، ثم انشر.
- `release-action-to-reset-content`: أزل الوثيقة من الإصدار المذكور، أو احذف الإصدار.

ثم أعد الخطوات من 1. القائمة الكاملة لكل وثيقة في الحقل `types[].list` داخل التقرير.

### 5. اعتماد خطة الإعادة

يراجع المالك التقرير `restore-audit.json`:
- نطاق `scope` وأي `kept`؛
- أعداد كل نوع، وظهور الركيزة وPOSFlow في القائمة؛
- `dependencies`: علاقات تُزال وروابط وسائط تُحذف مع بقاء ملفاتها؛
- أعداد `protected`؛
- الملف `editorial-review.txt`: نصوص إعدادات الموقع وSEO والقوائم والمكاتب.

البيانات المحمية لا تعدّلها الأداة. إذا وجد المالك فيها ادعاءً غير موثق (أرقام عملاء، سنوات خبرة) أو إشارة إلى منتج أو عميل سيُحذف، فهذا قرار له:
- يعدّل النص من Content Manager في الإنتاج قبل الإعادة، ثم تُعاد الخطوات من 1؛
- أو يؤجله إلى ما بعد الإعادة، ويُسجَّل ذلك في المحضر.

ثم يعتمد الانتقال إلى البروفة.

### 6. بروفة الإعادة

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
"${RMAINT[@]}" dry-run --database p8c_restore > "$BACKUP_DIR/restore-dry-run.json"
PLAN=$(node -p 'JSON.parse(require("fs").readFileSync(0)).plan' < "$BACKUP_DIR/restore-dry-run.json")
"${RMAINT[@]}" apply --database p8c_restore --expect "$PLAN" > "$BACKUP_DIR/restore-apply.json"
node -p 'const r = JSON.parse(require("fs").readFileSync(0)); `${r.result} ${JSON.stringify(r.deleted)}`' < "$BACKUP_DIR/restore-apply.json"
echo "P8C block 6 OK"
)
```

### 7. التحقق من البيانات المحمية

يجب أن تتطابق أعداد البيانات المحمية قبل الإعادة وبعدها، وأن تكون الروابط المعلّقة صفرًا.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8c-session.sh"
assert_original_cms
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
const same = JSON.stringify(r.protected) === JSON.stringify(r.protectedAfter);
console.log("protected unchanged:", same, "references after:", JSON.stringify(r.referencesAfter));
process.exit(same && !Object.keys(r.referencesAfter.dangling).length && !r.referencesAfter.mediaLinks ? 0 : 1);
' < "$BACKUP_DIR/restore-apply.json"
echo "P8C block 7 OK"
)
```

افتح لوحة Strapi المستعادة عبر نفق SSH إلى عنوان الحاوية، إن كان متاحًا. راجع:
- حسابات المشرفين؛
- إعدادات الموقع والشعار والتواصل والمكاتب والقوائم؛
- رسائل التواصل ومشتركي النشرة؛
- مكتبة الوسائط.

ثم أنشئ منتجًا تجريبيًا وانشره واحذفه.

```bash
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' p8c-restore-cms
```

### 8. Dry Run الإنتاج

للقراءة فقط. تقارن الكتلة الجرد الحالي بجرد النسخة المستعادة، وأي اختلاف يعني تعديلًا بعد النسخ: توقف وأعد الخطوات من 1.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
"${MAINT[@]}" dry-run --database "$CMS_DATABASE" > "$BACKUP_DIR/dry-run.json"
pick='const r = JSON.parse(require("fs").readFileSync(0)); console.log(JSON.stringify([r.scope, r.types.map((t) => [t.uid, t.list]), r.blockers]))'
diff <(node -e "$pick" < "$BACKUP_DIR/restore-audit.json") <(node -e "$pick" < "$BACKUP_DIR/dry-run.json")
node -p 'JSON.parse(require("fs").readFileSync(0)).plan' < "$BACKUP_DIR/dry-run.json" > "$BACKUP_DIR/plan.txt"
cat "$BACKUP_DIR/plan.txt"
echo "P8C block 8 OK"
)
```

### 9. الموافقة الصريحة

يعتمد المالك قيمة `plan.txt` كتابيًا، وهي موافقة مستقلة عن اعتماد البروفة في الخطوة 5. تختلف قيمتها عن خطة النسخة المستعادة لأن اسم القاعدة جزء منها، فلا تصلح موافقة البروفة لتنفيذ الإنتاج.

انسخ القيمة من نص موافقة المالك، لا من الشاشة، واكتب اسمه:

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
APPROVED_PLAN='الصق هنا القيمة من موافقة المالك'
APPROVED_BY='اسم المالك'
test "$APPROVED_PLAN" = "$(cat "$BACKUP_DIR/plan.txt")"
printf '%s\n%s\n%s\n' "$APPROVED_PLAN" "$APPROVED_BY" "$(date -u +%FT%TZ)" > "$BACKUP_DIR/approval.txt"
echo "P8C block 9 OK"
)
```

### 10. إعادة الضبط في الإنتاج

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8c-session.sh"
assert_original_cms
test "$(head -n 1 "$BACKUP_DIR/approval.txt")" = "$(cat "$BACKUP_DIR/plan.txt")"
test "$("${DC[@]}" exec -T db sh -ec 'exec psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM strapi_webhooks WHERE enabled"')" = 0
"${MAINT[@]}" apply --database "$CMS_DATABASE" --expect "$(cat "$BACKUP_DIR/plan.txt")" > "$BACKUP_DIR/apply.json"
"${MAINT[@]}" audit --database "$CMS_DATABASE" > "$BACKUP_DIR/audit-after.json"
node -p 'const r = JSON.parse(require("fs").readFileSync(0)); `${r.result} ${JSON.stringify(r.deleted)}`' < "$BACKUP_DIR/apply.json"
node -p 'JSON.stringify(JSON.parse(require("fs").readFileSync(0)).totals)' < "$BACKUP_DIR/audit-after.json"
echo "P8C block 10 OK"
)
```

إذا ظهرت رسالة `The plan changed` فقد عُدّل المحتوى بعد الخطوة 8. أعد الخطوة 8 واطلب موافقة جديدة. أي فشل آخر يعيد المعاملة كاملة، وتبقى القاعدة كما كانت.

### 11. إعادة بناء الموقع

يحذف البناء الجديد صفحات المنتجات المولّدة سابقًا، ويُرجع nginx الحالة 404 لروابطها.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8c-session.sh"
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf bash deployment/rebuild/rebuild-web.sh
echo "P8C block 11 OK"
)
```

معاني رموز الخروج:
- 0: نجح التبديل.
- 20: فشل البناء وبقيت النسخة السابقة.
- 30: فشل الفحص بعد التبديل ونجح التراجع التلقائي.
- 31: يلزم وضع التعافي حسب [دليل إصدار الإنتاج](deployment/PRODUCTION-RELEASE-AR.md).

### 12. التحقق النهائي

تتحقق الكتلة من ثلاثة أمور:
- استجابة الصفحات الثابتة بالحالة 200؛
- رد روابط المنتجات القديمة، المأخوذة من نسخة التصدير، بالحالة 404؛
- خلو خريطة الموقع من روابط المنتجات.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8c-session.sh"
SITE=https://alphabeta.com.ly
for path in / /software /services /industries /about /partners /clients /contact /faq /downloads /support; do
  test "$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$SITE$path")" = 200 || { echo "not 200: $path" >&2; exit 1; }
done
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
for (const slug of new Set(r.documents["api::software-product.software-product"].map((d) => d.slug))) console.log(slug);
' < "$BACKUP_DIR/content-export.json" | while IFS= read -r slug; do
  test "$(curl -sS --max-time 15 -o /dev/null -w '%{http_code}' "$SITE/software/$slug")" = 404 || { echo "still served: /software/$slug" >&2; exit 1; }
done
curl -fsS --max-time 15 "$SITE/sitemap.xml" > "$BACKUP_DIR/sitemap-after.xml"
if grep -q '/software/' "$BACKUP_DIR/sitemap-after.xml"; then echo "sitemap still lists products" >&2; exit 1; fi
echo "P8C block 12 OK"
)
```

بعدها:
1. افتح الموقع على الهاتف وسطح المكتب وفي الوضعين الفاتح والداكن.
2. تحقق من بقاء الكتالوج فارغًا بعد إعادة تشغيل CMS المقررة للإصدار. بعد ترقية الصورة استخدم فحص القراءة للحاوية الحالية في دليل الإطلاق الموحد.
3. احذف بيئة الاستعادة وملفات الأسرار المؤقتة:

```bash
(
set -Eeuo pipefail
source "$HOME/.p8c-session.sh"
for name in p8c-restore-cms p8c-restore-db; do
  test "$(docker inspect -f '{{ index .Config.Labels "ly.alphabeta.restore" }}' "$name")" = "$BACKUP_DIR"
done
test "$(docker network inspect -f '{{ index .Labels "ly.alphabeta.restore" }}' "$RESTORE_NET")" = "$BACKUP_DIR"
docker rm -f p8c-restore-cms p8c-restore-db
docker network rm "$RESTORE_NET"
rm -f -- "$BACKUP_DIR/restore-db.env" "$BACKUP_DIR/restore-cms.env" "$BACKUP_DIR/maint.env"
rm -rf -- "$BACKUP_DIR/restore-uploads"
echo "P8C cleanup OK"
)
```

ثم احذف `~/.p8c-session.sh` بعد إغلاق محضر الصيانة. يبدأ بعد ذلك إدخال المحتوى الفعلي من Content Manager حسب [دليل إدارة المحتوى](P7-CONTENT-MANAGEMENT-AR.md).

### 13. الاسترجاع

- **فشل Apply:** لا يلزم إجراء. المعاملة أُعيدت كاملة. أكّد ذلك بـ Audit جديد.
- **استرجاع نص أو صورة بعينها بعد نجاح الإعادة:** خذ القيم من `content-export.json`، وأدخلها من Content Manager. الملفات ما زالت في مكتبة الوسائط.
- **استرجاع المحتوى كاملًا:** إجراء منفصل يعتمده المالك:
  1. جرّب الاستعادة أولًا في بيئة معزولة كالخطوة 3.
  2. في نافذة صيانة، أوقف `cms`.
  3. استعد `postgres.dump` إلى قاعدة الإنتاج.
  4. شغّل `cms`، ثم أعد بناء الموقع.

  الملفات الفعلية لم تُحذف، فلا يلزم استرجاع مجلد الرفع. أي محتوى أُدخل بعد الإعادة يضيع في هذا الخيار، فصدّره أولًا بالأداة.
- **لا تُحذف** وحدات تخزين Docker ولا ملفات مجلد الرفع في أي حالة. لا يحتاج أي مسار استرجاع إلى ذلك.
- **الويب:** صورة الويب السابقة محفوظة في `web-image.tar` و`web-before.txt`. أعدها حسب قسم التعافي في [دليل إصدار الإنتاج](deployment/PRODUCTION-RELEASE-AR.md).
