# فحص سلامة محتوى Strapi وإصلاح المسودات القديمة

> **ملغى بقرار المالك:** أُلغي استرجاع المسودات القديمة (P8-A.1). لا يُنفَّذ هذا الدليل على الإنتاج؛ المرجع المعتمد هو [P8-CLEAN-CONTENT-RESET-AR.md](P8-CLEAN-CONTENT-RESET-AR.md).

يُنفَّذ هذا الدليل بعد اعتماد المالك ودمج الفرع. شُخّصت المشكلة من Seed التاريخي وأُعيد إنتاجها ببيانات اصطناعية في Strapi 5.65.0 وPostgreSQL 16. الأعداد الواردة عن الإنتاج مصدرها فحص المالك، وتُعاد مطابقتها عند فتح نافذة الصيانة.

## سبب المشكلة ونطاق الأداة

استخدم `apps/cms/src/bootstrap/seed.ts` في الالتزام `9fbd79f` استعلامات مباشرة لإنشاء محتوى منشور. وكرر `apps/cms/src/bootstrap/seed-phase6.ts` النمط للمنتجات السبعة في الالتزام `da025ba`، عبر `strapi.db.query(...).create` وتعيين `publishedAt` مباشرة. أنشأ هذا الاستدعاء صفًا منشورًا دون المسودة التي يديرها Document Service. يبحث Public API في النسخة المنشورة، بينما يقرأ Content Manager المسودة عند عرض المجموعة. لذلك يمكن أن يظهر المنتج على الموقع ويغيب عن لوحة التحرير. تهيئ الشيفرة الحالية الأدوار والأذونات والرموز فقط، ويُشغّل إصلاح المسودات كعملية صيانة مستقلة يدوية.

تفحص الأداة `apps/cms/maintenance/content-integrity.cjs` كل نماذج Draft & Publish المسجّلة، وعددها 12 في هذا الإصدار: العملاء، والشركاء، وقصص النجاح، والأسئلة الشائعة، والخدمات، وعناصر التنزيل، والقطاعات، والصفحات، وملف الشركة، ومقالات الدعم، والشهادات، ومنتجات البرمجيات. وتفرّق بين الزوج الطبيعي `draft + published` وبين تكرار النسخة في حالة نشر ولغة واحدة. وتفحص تصادمات `slug` بين وثائق مختلفة ضمن النوع واللغة، بما في ذلك اختلاف حالة الحروف.

ضمانات الأداة:

- تعمل يدويًا فقط. لا يستدعيها Strapi عند التشغيل، ولا تدخل صورة CMS، وتُركَّب للقراءة فقط عند الحاجة.
- تفتح Strapi دون Bootstrap ودون مزامنة المخطط ودون Seed. لا تُطلق Webhooks ولا ترسل بريدًا. ثبت ذلك باختبار مقارنة: Strapi كامل أطلق Webhook عند إنشاء وثيقة، ولم تُطلق الأداة أي طلب عند الإصلاح.
- `audit` و`dry-run` للقراءة فقط داخل معاملة `READ ONLY`.
- `apply` يعمل في معاملة `SERIALIZABLE` مع قفل استشاري. يرفض التنفيذ إذا اختلفت قاعدة البيانات المتصلة عن `--database`، أو بقي تعارض، أو تغيّرت الخطة عن `--expect`. أي تعديل على هدف بين Dry Run وApply يغيّر الخطة ويوقف التنفيذ.
- يضيف `apply` مسودة لكل وثيقة منشورة تفتقدها عبر `discardDraft`. لا يحذف صفًا منشورًا ولا يعدّل مسودة قائمة. يتحقق قبل التثبيت من بصمات كل صفوف Draft & Publish الموجودة مسبقًا وروابطها، ومن تطابق محتوى المسودة الجديدة ووسائطها وعلاقاتها ومكوّناتها مع الأصل. أي اختلاف يعيد المعاملة كاملة.
- يُطبع التقرير بصيغة JSON على stdout وحده، وتذهب سجلات Strapi إلى stderr. يحوي التقرير المعرّفات والأعداد والبصمات دون حقول المحتوى.

## طريقة تنفيذ الكتل

نفّذ الدليل من جلسة SSH واحدة على خادم الإنتاج وبهوية النشر. كل كتلة مستقلة وقصيرة ومحاطة بقوسين `( ... )`. فشل أي أمر يوقف الكتلة وحدها ولا يغلق الجلسة. تنتهي كل كتلة ناجحة بسطر `P8A ... OK`. إذا لم يظهر هذا السطر فتوقف وشخّص السبب قبل المتابعة. تُحفظ القيم المشتركة في ملف جلسة، وتُحفظ الأهداف والخطة في ملفات داخل مجلد النسخ. لذلك يمكن إعادة الاتصال ومتابعة الكتلة التالية.

تبقى نافذة منع تحرير المحتوى سارية من الكتلة 3 حتى اكتمال الكتلة 13. ويبقى Webhook إعادة البناء متوقفًا طوال الصيانة.

## المرحلة أ: التحضير والفحص للقراءة فقط

**الكتلة 1: ملف الجلسة.** عدّل قيمة `BACKUP_ROOT` إلى مساحة النسخ المعتمدة خارج مجلد المشروع، ثم نفّذ الكتلة مرة واحدة.

```bash
(
set -Eeuo pipefail
umask 077
BACKUP_ROOT='/var/backups/alphabeta'   # عدّل إلى المسار المعتمد
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
test -d "$BACKUP_ROOT"
test ! -e "$HOME/.p8a-session.sh"
CMS_DATABASE=$("${DC[@]}" exec -T cms printenv DATABASE_NAME)
test "$CMS_DATABASE" = "$("${DC[@]}" exec -T db printenv POSTGRES_DB)"
CMS_IMAGE=$("${DC[@]}" config --images cms)
{
  echo 'cd /opt/alphabeta/apps/alphabetawebsite || return 1'
  echo 'DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)'
  printf 'BACKUP_DIR=%q\n' "$BACKUP_ROOT/p8a-$(date -u +%Y%m%dT%H%M%SZ)"
  printf 'CMS_DATABASE=%q\n' "$CMS_DATABASE"
  printf 'CMS_IMAGE=%q\n' "$CMS_IMAGE"
  echo 'RESTORE_NET=p8a-restore-net'
  echo 'MAINT=("${DC[@]}" run --rm --no-deps -T --pull never -v "$PWD/apps/cms/maintenance:/maintenance:ro" --entrypoint node cms /maintenance/content-integrity.cjs)'
  echo 'RMAINT=(docker run --rm --pull never --network "$RESTORE_NET" --env-file "$BACKUP_DIR/restore-cms.env" -v "$PWD/apps/cms/maintenance:/maintenance:ro" --entrypoint node "$CMS_IMAGE" /maintenance/content-integrity.cjs)'
} > "$HOME/.p8a-session.sh"
chmod 600 "$HOME/.p8a-session.sh"
echo "P8A block 1 OK"
)
```

**الكتلة 2: هوية الإصدار والصورة.** تتحقق من أن مجلد المشروع على الالتزام المدموج المعتمد، ومن أن صورة CMS التي سيستخدمها Compose هي صورة الحاوية العاملة. سجّل المخرجات في محضر الصيانة.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8a-session.sh"
git status --short --branch
git rev-parse HEAD
sha256sum apps/cms/maintenance/content-integrity.cjs
test "$(docker image inspect -f '{{.Id}}' "$CMS_IMAGE")" = "$(docker inspect -f '{{.Image}}' "$("${DC[@]}" ps -q cms)")"
echo "CMS_DATABASE=$CMS_DATABASE CMS_IMAGE=$CMS_IMAGE"
echo "P8A block 2 OK"
)
```

## المرحلة ب: النسخة الاحتياطية

**الكتلة 3: النسخ.** تبدأ نافذة منع التحرير هنا. ينشئ الأمر مجلدًا جديدًا بصلاحية 700 ويفشل إذا كان موجودًا، فلا يكتب فوق نسخة سابقة. ينسخ قاعدة البيانات والوسائط وصورة الويب الحالية، ثم يحسب البصمات.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
mkdir -m 700 -- "$BACKUP_DIR"
git rev-parse HEAD > "$BACKUP_DIR/source-before.txt"
docker inspect -f '{{.Image}}' "$("${DC[@]}" ps -q web)" > "$BACKUP_DIR/web-before.txt"
docker image save "$(cat "$BACKUP_DIR/web-before.txt")" > "$BACKUP_DIR/web-image.tar"
"${DC[@]}" exec -T db sh -ec 'exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$BACKUP_DIR/postgres.dump"
"${DC[@]}" exec -T db pg_restore -l < "$BACKUP_DIR/postgres.dump" > "$BACKUP_DIR/postgres.contents"
"${DC[@]}" exec -T cms tar -C /app/apps/cms/public/uploads -czf - . > "$BACKUP_DIR/strapi-uploads.tar.gz"
tar -tzf "$BACKUP_DIR/strapi-uploads.tar.gz" > "$BACKUP_DIR/uploads.contents"
test -s "$BACKUP_DIR/web-image.tar"
test -s "$BACKUP_DIR/postgres.contents"
test -s "$BACKUP_DIR/uploads.contents"
(cd "$BACKUP_DIR" && sha256sum postgres.dump strapi-uploads.tar.gz web-image.tar > sha256.txt)
echo "P8A block 3 OK: $BACKUP_DIR"
)
```

تحتوي النسخة على تجزئات كلمات مرور المشرفين ورموز API وبيانات التواصل. وتحتوي التقارير اللاحقة على معرّفات المحتوى. أبقِ المجلد بصلاحية 700 لدى هوية النشر، ولا تنقله إلى مستودع أو قناة محادثة أو تذكرة عامة. انقله إلى التخزين المعتمد عبر قناة مشفرة فقط.

## المرحلة ج: استعادة معزولة وتجربة كاملة

تعمل بيئة الاستعادة على شبكة Docker داخلية من نوع `--internal`. لا تصل هذه الشبكة إلى الإنترنت ولا إلى شبكات Compose الإنتاجية. تستخدم قاعدة PostgreSQL جديدة باسم `p8a_restore` وأسرارًا عشوائية خاصة بها. يُعطَّل كل Webhook في القاعدة المستعادة قبل تشغيل Strapi. ويشير SMTP إلى منفذ محلي مغلق، فلا يُرسل أي بريد.

**الكتلة 4: قاعدة الاستعادة.**

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
(cd "$BACKUP_DIR" && sha256sum -c sha256.txt)
rnd() { head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32; }
DB_PASS=$(rnd)
printf 'POSTGRES_USER=restore\nPOSTGRES_DB=p8a_restore\nPOSTGRES_PASSWORD=%s\n' "$DB_PASS" > "$BACKUP_DIR/restore-db.env"
{
  printf 'DATABASE_HOST=p8a-restore-db\nDATABASE_PORT=5432\nDATABASE_NAME=p8a_restore\n'
  printf 'DATABASE_USERNAME=restore\nDATABASE_PASSWORD=%s\n' "$DB_PASS"
  printf 'APP_KEYS=%s,%s\nADMIN_JWT_SECRET=%s\nAPI_TOKEN_SALT=%s\n' "$(rnd)" "$(rnd)" "$(rnd)" "$(rnd)"
  printf 'JWT_SECRET=%s\nTRANSFER_TOKEN_SALT=%s\n' "$(rnd)" "$(rnd)"
  printf 'SMTP_HOST=127.0.0.1\nSMTP_PORT=9\nSMTP_USER=\nSMTP_PASS=\n'
  printf 'PUBLIC_URL=http://127.0.0.1:1337\nCORS_ORIGINS=http://127.0.0.1\n'
} > "$BACKUP_DIR/restore-cms.env"
docker network create --internal "$RESTORE_NET"
docker run -d --pull never --name p8a-restore-db --network "$RESTORE_NET" --env-file "$BACKUP_DIR/restore-db.env" postgres:16-alpine
until docker exec p8a-restore-db pg_isready -h 127.0.0.1 -U restore -d p8a_restore > /dev/null; do sleep 2; done
docker exec -i p8a-restore-db sh -ec 'exec pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$BACKUP_DIR/postgres.dump"
echo "P8A block 4 OK"
)
```

**الكتلة 5: تعطيل Webhooks في القاعدة المستعادة.** يجب أن يطبع الاستعلام الأخير `0`. لا تشغّل Strapi الاختباري قبل نجاح هذه الكتلة.

```bash
(
set -Eeuo pipefail
docker exec p8a-restore-db sh -ec 'exec psql -v ON_ERROR_STOP=1 -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "UPDATE strapi_webhooks SET enabled = false"'
test "$(docker exec p8a-restore-db sh -ec 'exec psql -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM strapi_webhooks WHERE enabled"')" = 0
echo "P8A block 5 OK"
)
```

**الكتلة 6: Strapi الاختباري والتحقق من العزل.** تتحقق الكتلة من استجابة Strapi، ومن تعذّر الوصول إلى الإنترنت، ومن تعذّر الوصول إلى خدمة `db` الإنتاجية من شبكة الاستعادة.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8a-session.sh"
mkdir -m 700 -- "$BACKUP_DIR/restore-uploads"
tar -xzf "$BACKUP_DIR/strapi-uploads.tar.gz" -C "$BACKUP_DIR/restore-uploads"
docker run -d --pull never --name p8a-restore-cms --network "$RESTORE_NET" --env-file "$BACKUP_DIR/restore-cms.env" -v "$BACKUP_DIR/restore-uploads:/app/apps/cms/public/uploads" "$CMS_IMAGE"
for i in $(seq 1 60); do
  docker exec p8a-restore-cms node -e 'fetch("http://127.0.0.1:1337/_health").then(r=>process.exit(r.status===204?0:1),()=>process.exit(1))' && break
  sleep 3
done
docker exec p8a-restore-cms node -e 'fetch("http://127.0.0.1:1337/_health").then(r=>process.exit(r.status===204?0:1),()=>process.exit(1))'
docker exec p8a-restore-cms node -e 'fetch("https://example.com",{signal:AbortSignal.timeout(5000)}).then(()=>process.exit(1),()=>process.exit(0))'
docker exec p8a-restore-cms node -e 'require("dns").lookup("db",(e)=>process.exit(e?0:1))'
echo "P8A block 6 OK"
)
```

إذا احتاج المالك مراجعة Content Manager على النسخة المستعادة، فاعرض عنوان الحاوية بالأمر التالي، ثم افتح نفقًا من جهازه بالأمر `ssh -N -L 127.0.0.1:1338:<IP>:1337 <user>@<server>` وافتح `http://127.0.0.1:1338/admin`. إذا تعذّر الوصول إلى العنوان من المضيف فلا تربط الحاوية بشبكة أخرى، واكتفِ بفحوص الأداة.

```bash
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' p8a-restore-cms
```

**الكتلة 7: Audit على النسخة المستعادة وعرض المرشحين.** يطبع الأمر الأخير سطرًا لكل وثيقة منشورة بلا مسودة: الحالة، والهدف، والـ slug، والوثائق المرتبطة التي تفتقد مسودة أيضًا. ويطبع بعده التعارضات وعدد الصفوف في كل نوع.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
"${RMAINT[@]}" audit --database p8a_restore > "$BACKUP_DIR/restore-audit.json"
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
for (const s of r.selected) console.log([s.status, s.target, s.slug ?? "", (s.linkedMissingDraftTargets ?? []).join(",")].join("\t"));
console.log("conflicts:", JSON.stringify(r.conflicts));
for (const t of r.types) console.log(t.uid, "rows", t.rows, "published", t.published, "missingDrafts", t.missingDrafts);
' < "$BACKUP_DIR/restore-audit.json"
echo "P8A block 7 OK"
)
```

### اختيار الأهداف

1. يجب أن تكون قائمة `conflicts` فارغة. إذا ظهر تعارض فتوقف. تحتاج معالجته قرارًا تحريريًا مستقلًا، والأداة ترفض Apply ما دام موجودًا.
2. طابق كل سطر `missing-draft` مع قائمة المالك: المعرّفات 7 إلى 13 وأسماء المنتجات السبعة، وأي وثيقة أخرى من الأنواع الاثني عشر تظهر في التقرير.
3. صيغة الهدف `<uid>=<documentId>@<locale>`، وتظهر `-` مكان اللغة للنوع غير المترجم. انسخ قيمة `target` كما هي ولا تكتبها يدويًا.
4. إذا ظهر هدف في العمود الأخير `linkedMissingDraftTargets` فهو وثيقة مرتبطة تفتقد مسودة أيضًا. أضِفه إلى الدفعة نفسها بعد اعتماده، وإلا ظهرت العلاقة ناقصة في المسودة الجديدة.
5. راجع معرّفات الوسائط في الحقل `evidence.mediaIds` داخل التقرير، وتأكد من وجود ملفاتها في `restore-uploads`.

**الكتلة 8: ملف الأهداف.** تكتب الكتلة كل أهداف `missing-draft` إلى `targets.txt`. احذف من الملف أي هدف لم يعتمده المالك، ثم احفظه بصيغة سطر لكل هدف.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
node -e '
const r = JSON.parse(require("fs").readFileSync(0));
for (const s of r.selected) if (s.status === "missing-draft") console.log(s.target);
' < "$BACKUP_DIR/restore-audit.json" > "$BACKUP_DIR/targets.txt"
cat "$BACKUP_DIR/targets.txt"
echo "P8A block 8 OK: edit $BACKUP_DIR/targets.txt if needed"
)
```

**الكتلة 9: Dry Run ثم Apply على النسخة المستعادة.** تتحقق الكتلة من صيغة كل هدف، وتنشئ الخطة، وتطبقها على القاعدة المستعادة فقط، ثم تطبع النتيجة. يجب أن يساوي `repaired` عدد أسطر `targets.txt`. ويجب أن يساوي `missingDrafts` عدد المرشحين الذين استبعدتهم من الملف، وأن تكون `conflicts` فارغة.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
TARGETS=()
while IFS= read -r t; do
  [[ "$t" =~ ^[A-Za-z0-9_:.-]+=[A-Za-z0-9]+@[A-Za-z0-9_-]+$ ]] || { echo "invalid target: $t" >&2; exit 1; }
  TARGETS+=(--target "$t")
done < "$BACKUP_DIR/targets.txt"
test "${#TARGETS[@]}" -gt 0
"${RMAINT[@]}" dry-run --database p8a_restore "${TARGETS[@]}" > "$BACKUP_DIR/restore-dry-run.json"
PLAN=$(node -p 'JSON.parse(require("fs").readFileSync(0)).plan' < "$BACKUP_DIR/restore-dry-run.json")
"${RMAINT[@]}" apply --database p8a_restore "${TARGETS[@]}" --expect "$PLAN" > "$BACKUP_DIR/restore-apply.json"
node -p 'const r = JSON.parse(require("fs").readFileSync(0)); `repaired ${r.repaired.length} after ${JSON.stringify(r.after)}`' < "$BACKUP_DIR/restore-apply.json"
echo "P8A block 9 OK"
)
```

راجع الوثائق المُصلحة في Content Manager على النسخة المستعادة. طابق المحتوى المنشور والوسائط والعلاقات، وتحقق من بقاء آخر تعديلات المحرر على المسودات القائمة. تجرى تجارب التحرير والنشر وإلغاء النشر هنا فقط. لا تخرج رسائل ولا Webhooks من هذه البيئة.

## المرحلة د: الإنتاج

**الكتلة 10: Audit وDry Run على الإنتاج، للقراءة فقط.** تقارن الكتلة أهداف الإنتاج وبصماتها بنتيجة النسخة المستعادة قبل الإصلاح. أي اختلاف يعني تغيّر المحتوى بعد النسخ. عندها توقف، وأعد النسخ والتجربة.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
TARGETS=()
while IFS= read -r t; do TARGETS+=(--target "$t"); done < "$BACKUP_DIR/targets.txt"
"${MAINT[@]}" audit --database "$CMS_DATABASE" > "$BACKUP_DIR/audit-before.json"
"${MAINT[@]}" dry-run --database "$CMS_DATABASE" "${TARGETS[@]}" > "$BACKUP_DIR/dry-run.json"
pick='const r = JSON.parse(require("fs").readFileSync(0)); for (const s of r.selected) console.log(s.target, s.status, s.fingerprint ?? "")'
node -e "$pick" < "$BACKUP_DIR/dry-run.json" > "$BACKUP_DIR/prod-fingerprints.txt"
diff <(node -e "$pick" < "$BACKUP_DIR/restore-dry-run.json") "$BACKUP_DIR/prod-fingerprints.txt"
test "$(node -p 'JSON.parse(require("fs").readFileSync(0)).conflicts.length' < "$BACKUP_DIR/dry-run.json")" = 0
node -p 'JSON.parse(require("fs").readFileSync(0)).plan' < "$BACKUP_DIR/dry-run.json" > "$BACKUP_DIR/plan.txt"
cat "$BACKUP_DIR/plan.txt"
echo "P8A block 10 OK"
)
```

اعرض `plan.txt` والأهداف والبصمات على المالك. قيمة الخطة في الإنتاج تختلف عن قيمتها في النسخة المستعادة لأن اسم قاعدة البيانات جزء منها. المعتمد هو قيمة `plan.txt`.

**الكتلة 11: Apply على الإنتاج.** تُنفَّذ بعد الموافقة الصريحة على `plan.txt` فقط. إذا تغيّر أي هدف بعد الكتلة 10 ترفض الأداة التنفيذ برسالة `The plan changed`. عندها أعد الكتلة 10 واطلب الموافقة من جديد.

```bash
(
set -Eeuo pipefail
umask 077
source "$HOME/.p8a-session.sh"
TARGETS=()
while IFS= read -r t; do TARGETS+=(--target "$t"); done < "$BACKUP_DIR/targets.txt"
"${MAINT[@]}" apply --database "$CMS_DATABASE" "${TARGETS[@]}" --expect "$(cat "$BACKUP_DIR/plan.txt")" > "$BACKUP_DIR/apply.json"
"${MAINT[@]}" audit --database "$CMS_DATABASE" > "$BACKUP_DIR/audit-after.json"
node -p 'const r = JSON.parse(require("fs").readFileSync(0)); `repaired ${r.repaired.length} after ${JSON.stringify(r.after)}`' < "$BACKUP_DIR/apply.json"
echo "P8A block 11 OK"
)
```

تنفذ الأداة الإصلاح كله أو لا شيء. إذا فشلت أعاد PostgreSQL المعاملة كاملة، وبقيت القاعدة على حالة ما قبل التنفيذ. إعادة التشغيل بعد نجاح سابق لا تكرر الإصلاح، لأن الوثيقة صار لها زوج سليم.

**الكتلة 12: التحقق في الإنتاج.** راجع الوثائق داخل Content Manager الإنتاجي دون تعديلها أثناء النافذة. طابق المعرّفات القديمة والمحتوى المنشور والوسائط مع `apply.json`، وراجع سلامة المسودات الحديثة الخمس.

## المرحلة هـ: إعادة بناء الويب

**الكتلة 13: إعادة البناء.** تُنفَّذ بعد قبول فحص CMS، مع `BUILD_CMS_FROM_COMPOSE=1` في ملف الإعداد المعتمد حسب [دليل إصدار الإنتاج](deployment/PRODUCTION-RELEASE-AR.md). يبقى Webhook متوقفًا.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8a-session.sh"
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps web cms db nginx
echo "P8A block 13 OK"
)
```

رمز الخروج 0 يعني نجاح التبديل. ورمز 20 يعني فشل البناء مع بقاء النسخة السابقة. ورمز 30 يعني فشل الفحص بعد التبديل ونجاح التراجع التلقائي. عند رمز 31 أو انقطاع التبديل احتفظ بالسجل والحاوية المؤقتة، ثم استخدم وضع التعافي بعد معالجة العائق.

بعد النجاح، طابق المنتجات المنشورة بين Public API والواجهة وSitemap مع مراعاة `SITEMAP_EXCLUDE_SLUGS`. المقارنة بين قيم الاستبعاد والـ slug لا تفرّق بين الحروف الكبيرة والصغيرة. تحقق من الرابط `/software/ALrakiza` بحالة حروفه الأصلية، ومن أن `canonical` وعنصر Sitemap يستخدمان الحالة نفسها. يفشل البناء إذا وُجد slug منشوران يختلفان في حالة الحروف فقط.

## المرحلة و: إنهاء بيئة الاستعادة

**الكتلة 14: الحذف.** تحذف الكتلة حاويتي الاستعادة وشبكتها بأسمائها فقط، وتحذف ملفات الأسرار المؤقتة. تبقى النسخة الاحتياطية والتقارير.

```bash
(
set -Eeuo pipefail
source "$HOME/.p8a-session.sh"
docker rm -f -v p8a-restore-cms p8a-restore-db
docker network rm "$RESTORE_NET"
rm -f -- "$BACKUP_DIR/restore-db.env" "$BACKUP_DIR/restore-cms.env"
rm -rf -- "$BACKUP_DIR/restore-uploads"
ls -la "$BACKUP_DIR"
echo "P8A block 14 OK"
)
```

احذف ملف الجلسة `~/.p8a-session.sh` بعد إغلاق محضر الصيانة.

## التراجع

- **فشل Apply:** لا يلزم تراجع، لأن المعاملة أُعيدت كاملة. أكّد ذلك بمقارنة `audit-before.json` بنتيجة Audit جديدة، ثم شخّص السبب من رسالة الخطأ.
- **مشكلة بعد Apply ناجح:** يضيف الإصلاح صفوف مسودات فقط، ولا يحذف ولا يعدّل الصفوف المنشورة. احفظ الحالة الحالية بنسخة جديدة، وقارنها بالنسخة السابقة في بيئة استعادة معزولة جديدة. اعتمد مع المالك إجراء استعادة مستقلًا يحمي التعديلات اللاحقة. لا تحذف صفوفًا بـ SQL، ولا تسترجع النسخة فوق القاعدة العاملة.
- **الويب:** لتراجع لاحق بعد تبديل ناجح، استخدم صورة `web` المحفوظة في `web-before.txt` و`web-image.tar` حسب قسم التعافي في [دليل إصدار الإنتاج](deployment/PRODUCTION-RELEASE-AR.md). تراجع صورة الويب عملية مستقلة عن استعادة بيانات CMS.
