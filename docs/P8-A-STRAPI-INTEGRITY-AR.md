# فحص سلامة محتوى Strapi وإصلاح المسودات القديمة

يُنفَّذ هذا الدليل بعد اعتماد المالك. شُخّصت المشكلة من Seed التاريخي وأُعيد إنتاجها ببيانات اصطناعية في Strapi 5.65.0 وPostgreSQL 16. الأعداد الواردة عن الإنتاج مصدرها فحص المالك، وتُعاد مطابقتها عند فتح نافذة الصيانة.

## سبب المشكلة ونطاق الأداة

استخدم `apps/cms/src/bootstrap/seed.ts` في الالتزام `9fbd79f` استعلامات مباشرة لإنشاء محتوى منشور. وكرر `apps/cms/src/bootstrap/seed-phase6.ts` النمط للمنتجات السبعة في الالتزام `da025ba`، عبر `strapi.db.query(...).create` وتعيين `publishedAt` مباشرة. أنشأ هذا الاستدعاء صفًا منشورًا دون المسودة التي يديرها Document Service. يبحث Public API في النسخة المنشورة، بينما يقرأ Content Manager المسودة عند عرض المجموعة. لذلك يمكن أن يظهر المنتج على الموقع ويغيب عن لوحة التحرير. تهيئ الشيفرة الحالية الأدوار والأذونات والرموز، ويُشغّل إصلاح المسودات كعملية صيانة مستقلة.

تراجع الأداة نماذج Draft & Publish المسجّلة في نسخة Strapi، وتفرّق بين الزوج الطبيعي `draft + published` وبين تكرار النسخة في حالة نشر ولغة واحدة. تفحص تصادمات `slug` بين وثائق مختلفة ضمن النوع واللغة، بما في ذلك اختلاف حالة الحروف، وتحصي العلاقات والوسائط والمكونات القابلة للقراءة في الوثائق المستهدفة. يحافظ بناء الويب على حالة الأحرف في روابط مثل `ALrakiza`.

## 1. تثبيت الحالة والنسخة الاحتياطية

ابدأ من مجلد المشروع الإنتاجي المعتمد وبهوية النشر. قارن SHA بنسخة الإصدار وسجّل معرّفات صور الحاويات الحالية. اتفق على نافذة تمنع تعديل المحتوى أثناء إعداد الخطة وتطبيقها. يبقى Webhook متوقفًا. احتفظ بنسخة قاعدة البيانات، ومجلد رفع الوسائط، وصورة الويب السابقة، وإعدادات النشر في الموقع الآمن المعتمد.

```bash
cd /opt/alphabeta/apps/alphabetawebsite
set -euo pipefail
umask 077
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
# عيّن BACKUP_DIR إلى مجلد خاص وموجود في مساحة النسخ المعتمدة.
test -d "$BACKUP_DIR"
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
sha256sum "$BACKUP_DIR/postgres.dump" "$BACKUP_DIR/strapi-uploads.tar.gz" "$BACKUP_DIR/web-image.tar" > "$BACKUP_DIR/sha256.txt"
```

## 2. إثبات قابلية الاستعادة

استعد النسخة في قاعدة PostgreSQL 16 جديدة ومعزولة، واستخرج الوسائط إلى مجلد معزول يمكن أن يركبه Strapi الاختباري. استخدم PostgreSQL وStrapi معزولين عن شبكة الإنتاج. عيّن `RESTORE_TEST_CID` بعد التحقق من هوية الحاوية الاختبارية والقاعدة الفارغة، ثم نفّذ من بيئة الاستعادة.

```bash
sha256sum -c "$BACKUP_DIR/sha256.txt"
docker exec -i "$RESTORE_TEST_CID" sh -ec +  'exec pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' +  < "$BACKUP_DIR/postgres.dump"
```

شغّل Strapi 5.65.0 على النسخة الاختبارية، وراجع عدد الوثائق وعينة من روابط الوسائط والملفات. أجرِ Audit ثم Dry Run ثم Apply على النسخة المعزولة قبل الموافقة على تطبيق أي خطة في الإنتاج. تحقق من بقاء آخر تعديلات المحرر على المسودات القائمة.

## 3. Audit ثم Dry Run

تستخدم الحاوية المؤقتة صورة CMS الحالية، وتحمّل الأداة للقراءة فقط. قبل الاستخدام طابق معرّف الصورة التي سيستخدمها Compose مع الحاوية العاملة. عيّن `CMS_DATABASE` إلى اسم قاعدة CMS الفعلي المتحقق منه. تُصدر الأداة المعرّفات والأعداد والبصمات دون طباعة حقول المحتوى.

```bash
CMS_IMAGE=$("${DC[@]}" config --images cms)
test "$(docker image inspect -f '{{.Id}}' "$CMS_IMAGE")" = +  "$(docker inspect -f '{{.Image}}' "$("${DC[@]}" ps -q cms)")"
MAINT=("${DC[@]}" run --rm --no-deps -T --pull never +  -v "$PWD/apps/cms/maintenance:/maintenance:ro" +  --entrypoint node cms /maintenance/content-integrity.cjs)
"${MAINT[@]}" audit --database "$CMS_DATABASE" > "$BACKUP_DIR/audit-before.json"
```

طابق الصفوف ذات المعرّفات 7 إلى 13 وأسماء المنتجات التي وثّقها المالك مع نتيجة الحقل `selected`. عيّن مصفوفة `TARGETS` إلى أزواج `--target` وقيم `target` نفسها من التقرير، مثل الصيغة `api::software-product.software-product=DOCUMENT_ID@-` للنوع غير المترجم. يوضح `linkedMissingDraftTargets` الوثائق المرتبطة التي تحتاج مسودات. راجعها واعتمدها قبل إضافتها إلى الدفعة، وراجع معرّفات الوسائط في `mediaIds` مع فحص الملفات الفعلية في نسخة الاستعادة. تظهر تصادمات المعرّفات أو الأسماء في `conflicts` وتتوقف الأداة في وضع Apply إذا بقي منها شيء.

```bash
"${MAINT[@]}" dry-run --database "$CMS_DATABASE" "${TARGETS[@]}" > "$BACKUP_DIR/dry-run.json"
```

راجع `plan` والأهداف والبصمات مع المالك. يسجّل Dry Run الحالة دون كتابة. الأداة تعتمد على تهيئة قارئ Strapi المقيّد بالإصدار 5.65.0، وبذلك تتجاوز Bootstrap ومزامنة المخطط.

## 4. Apply والتحقق

بعد الموافقة الصريحة، عيّن `PLAN` إلى قيمة `plan` المعتمدة. أبقِ نافذة منع تحرير المحتوى حتى اكتمال التحقق.

```bash
"${MAINT[@]}" apply --database "$CMS_DATABASE" "${TARGETS[@]}" --expect "$PLAN" > "$BACKUP_DIR/apply.json"
"${MAINT[@]}" audit --database "$CMS_DATABASE" > "$BACKUP_DIR/audit-after.json"
```

يستدعي Apply عملية `discardDraft` للوثائق التي لها منشور واحد ولم توجد لها مسودة عند الفحص. تقارن الأداة محتوى المسودة الجديدة ومجموعة علاقاتها وترتيب مكوناتها ووسائطها مع الأصل، وتتحقق من بصمات الصفوف الموجودة مسبقًا وترتيب روابطها. قد يعيد Strapi ترتيب بعض العلاقات العكسية في المسودة الجديدة. يعيد PostgreSQL كامل الدفعة عند اختلاف المحتوى أو فقد الروابط أو حصول خطأ. وجود زوج سليم يجعل إعادة التشغيل تتجاوز الوثيقة. راجع الوثائق داخل Content Manager، وطابق المعرّفات القديمة والمحتوى المنشور والوسائط، وراجع سلامة المسودات الخمس الحديثة. تجرى تجارب التحرير والنشر وإلغاء النشر على النسخة المعزولة.

## 5. التراجع وإعادة بناء الويب

إذا فشل Apply، افحص Audit لتأكيد بقاء حالة ما قبل الإصلاح ثم شخّص سبب الفشل. عند اكتشاف مشكلة بعد تثبيت المعاملة، احفظ الحالة الحالية وقارنها بالنسخة في قاعدة معزولة. اعتمد إجراء استعادة مستقلًا مع المالك إذا لزم، مع حماية التغييرات اللاحقة على النسخة الاحتياطية. لا تستخدم حذف SQL لعكس الإصلاح ولا تسترجع فوق القاعدة العاملة.

بعد قبول فحص CMS، أعِد بناء الويب بالإجراء المعتمد، مع `BUILD_CMS_FROM_COMPOSE=1` في إعداد P6. راجع تطابق المنتجات المنشورة بين Public API والواجهة وSitemap مع مراعاة استبعادات الفهرسة المعتمدة. تحقّق من الرابط `/software/ALrakiza` ورابط المنتج غير المنشور ومن المحتوى والوسائط. يبقى Webhook متوقفًا.

```bash
export COMPOSE_PROJECT_NAME=alphabetawebsite
export REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf
bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps web cms db nginx
```

يعني رمز الخروج 30 نجاح تراجع الويب تلقائيًا. عند رمز 31 أو انقطاع التبديل، احتفظ بالسجل والحاوية المؤقتة، ثم استخدم وضع التعافي بعد معالجة العائق. لتراجع لاحق بعد تبديل ناجح، استخدم صورة `web` الموثقة في قسم التعافي من [دليل إصدار الإنتاج](deployment/PRODUCTION-RELEASE-AR.md). تراجع صورة الويب عملية مستقلة عن استعادة بيانات CMS.
