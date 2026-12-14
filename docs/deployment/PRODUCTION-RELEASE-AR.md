# دليل إصدار AlfaBeta إلى الإنتاج

## تحديث P6 — الاستقرار وربط إعادة البناء

أثبتت سجلات الإنتاج الواردة في التقرير أن مسار CMS العام كان يضع GET في حصة الكتابة البالغة 20 طلبًا في الدقيقة. كان الرفض يصدر من Nginx بحالة 503 قبل وصول الطلب إلى Strapi، فلا تمر ترويسات CORS الخاصة به. يفصل P6 بين القراءة GET/HEAD بمعدل 20 في الثانية ودفعة 60، وOPTIONS بمعدل 5 في الثانية ودفعة 20، وسائر الطرق بحصة الكتابة الحالية 20 في الدقيقة ودفعة 10. يردّ الوكيل على رفضه بـ429 و`Retry-After: 3`، ويضيف CORS في رده فقط لمنشأَي الموقع المعتمدين. تمر استجابة Strapi وترويساتها كما هي. تأكد قبل التفعيل أن `$remote_addr` يمثل العميل الفعلي. إذا سبقت Nginx شبكة CDN أو وكيل، اكتشف عناوين وسطاء موثوقين قبل إعداد Real IP. لا تثق بترويسة يرسلها الزائر مباشرة.

كان CSS يتضمن مصادر `data:font/woff2` و`data:font/woff` لا تسمح بها السياسة. يصدر البناء الملفات على أصل الموقع نفسه. تسمح السياسة بتضمين `www.youtube.com` و`player.vimeo.com` وبفيديو CMS المحلي، وتحتفظ بمنع تأطير صفحات الموقع. تُدمَج قراءات عنوان API المطابق فقط أثناء جريان الطلب في المتصفح. لا تُخزَّن الأخطاء ولا تُدمج قراءات SSR. يظل تحديث المحتوى عبر إعادة البناء كما هو.

### نتائج القبول المحلي

اختُبرت نسختا الموقع خلف Nginx وHTTPS على سطح المكتب والهاتف ببيانات معزولة. في النسخة السابقة رفض الوكيل 93 طلب قراءة بـ503 ضمن 113 طلبًا في سجله. سجّل المتصفح 86 طلب API فاشلًا من 106 و452 رسالة خطأ في وحدة التحكم. بعد التعديل نجحت 26 زيارة مباشرة و6 تنقلات بين المنتجات، وسجّل المتصفح صفر فشل من 164 طلب API وصفر أخطاء في وحدة التحكم. بلغت ذروة القراءة 14 طلبًا في ثانية واحدة بعد التعديل، لذلك ترك حد 20 طلبًا في الثانية هامشًا فوق الذروة، وتستوعب الدفعة 60 الطلبات المتزامنة عند بدء الصفحة.

في اختبار عبر Strapi 5.65.0 مع PostgreSQL معزول وصورة الويب المولَّدة منه، اجتازت جولة المتصفح الصفحات والتنقلات نفسها مع سبعة منتجات منشورة. سجّل المتصفح 170 طلب API، منها 160 استجابة مكتملة بحالة 200، وصفر أخطاء في وحدة التحكم. نجح طلب OPTIONS للمنشأ المعتمد، ولم يُمنح المنشأ الخارجي إذن CORS. أعطت دفعة 85 قراءة 19 ردًا بحالة 429، وأعطت 15 محاولة إرسال بيانات غير صالحة 4 ردود 429 و11 رد تحقق من Strapi بحالة 400. جرى فحص الترويسات على 429. نجح أيضًا تحميل منتج بالحقول الإلزامية فقط وإظهار إطار YouTube مع استجابة اختبار محلية. تحقّق من تشغيل الفيديو والصفحات المنشورة ببياناتها الفعلية عند قبول الإنتاج.

اتصل بناء Docker بخدمة Strapi المعزولة عبر عنوانها الداخلي وأنشأ قائمة البرمجيات والصفحات السبع. تضمّنت خريطة الموقع 14 مسارًا ثابتًا وستة منتجات، واستُبعد `pos-demo` وفق قاعدة استبعاد محتوى الاختبار القائمة. نجح فحص عدم تسرب عنوان CMS الداخلي إلى مخرجات الويب. اجتاز اختبار Hydration المستقل 24 حالة.

كشفت اختبارات الحمل أن إعادة تحميل الوكيل مرة إضافية بعد إثبات هوية الإصدار الجديد قد تجعل كل فحوص الإنهاء ترى الحاوية المؤقتة، فيحتفظ السكربت بسجل التعافي ويخرج برمز 31 مع استمرار خدمة الطلبات. يعتمد المسار الناجح الآن إثبات الهوية الأول، ويعيد التحقق بعد فصل الحاوية المؤقتة وإعادة تحميل الوكيل. يستمر مسار التعافي في التحقق قبل الفصل وبعده. نجح التبديل بعد التعديل تحت حمل 6,808 طلبات من داخل مساحة شبكة الوكيل المثبّت على `nginx:1.31.9-alpine`، وظهرت هويات الإصدار السابق والحاوية المؤقتة والإصدار الجديد. انتهت خمس محاولات أولى عند مهلة قدرها 15 ثانية، ونجحت الإعادات كلها دون فقد أصول. اجتازت مجموعة Linux حالات التعافي الـ19، وأعيدت الحالات الست المتأثرة بتعديل الإنهاء والاتصال الداخلي بنجاح. اختبر التبديل تحت حركة معزولة على خادم الإنتاج قبل السماح لـWebhook بطلب إعادة البناء تلقائيًا، وراجع فشل المحاولة الأولى ومهلة الاستجابة وسجل الحالة.

### اتصال البناء في Ubuntu

يضبط المشغّل `BUILD_CMS_FROM_COMPOSE=1` في ملف إعداد إعادة البناء الفعّال عند اعتماد تغييرات P6. يتحقق السكربت على المضيف من حاوية `cms` وعنوانها الحالي في الشبكة المشتركة مع الويب والوكيل. يشترط HTTP 204 من `/_health` قبل البدء، ثم يمرّر هذا العنوان لمرحلة التوليد فقط عبر `PRERENDER_CMS_URL` ويطلب `WEB_BUILD_NETWORK=host` لهذه العملية. تُستخدم شبكة المضيف في خطوات Docker Build لهذه العملية، وهي أوسع صلاحية من الشبكة الافتراضية. اعتمدها فقط على Linux وبمصدر بناء موثوق ومراجَع، بعد أن ثبت أن شبكة البناء الافتراضية لا تصل إلى CMS في البيئة القائمة. لا تضف نشرًا لمنفذ CMS ولا تغيّر شبكة تشغيل الحاويات. تبقى عناوين الوسائط والواجهة عامة، ويفشل البناء إذا ظهر عنوان CMS الداخلي في الملفات المقدَّمة. يستمر القفل وسجل التعافي وصورة التراجع في العمل.

### إجراء المالك بعد اعتماد الإصدار والنسخ الاحتياطي

ابدأ من المسار والمشروع الإنتاجيين المؤكدين. افحص `docker-compose.build-network.yml` و`docker-compose.rebuild.yml` و`/etc/alphabeta/rebuild-web-manual.conf` محليًا على الخادم، وسجّل مواضعها ومن يستعملها. احفظها في مجلد نسخة خاص قبل أي ترحيل. لا تطبع محتويات قد تتضمن أسرارًا. راجع فرق Compose المحلي واحتفظ بالإعدادات الضرورية. بعد تحديث checkout إلى SHA المعتمد باتباع قسم جلب الإصدار، طبّق إعداد الاتصال على ملف إعادة البناء الأساسي وتوقف عن تمرير overrides المؤقتة فقط بعد التحقق من تكافؤ الإعداد المحلول. احتفظ بالملفات المؤقتة للأرشفة إلى حين إثبات عمل التفعيل.

```bash
(
set -e
cd /opt/alphabeta/apps/alphabetawebsite
DC=(docker compose -p alphabetawebsite -f docker-compose.prod.yml --env-file .env.production)
"${DC[@]}" config --quiet
"${DC[@]}" ps
"${DC[@]}" run --rm --no-deps nginx nginx -t
"${DC[@]}" up -d --no-deps --no-build --pull never --force-recreate nginx
"${DC[@]}" exec -T nginx nginx -t
# شغّل بهوية النشر المعتمدة، مع ملف إعداد يطابق هذا المشروع.
COMPOSE_PROJECT_NAME=alphabetawebsite REBUILD_CONFIG=/etc/alphabeta/rebuild-web.conf bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps web cms nginx
)
```

إعادة إنشاء الوكيل خطوة منفصلة قد تقطع اتصالاته لحظيًا. تحقّق أولًا من وجود صورة الوكيل المعتمدة ومن نسخة إعداد Nginx السابقة. عند تعثر الوكيل أعد ملفه المحفوظ ثم أعد إنشاء خدمته فقط من الصورة القائمة. عند تعثر بناء الويب اتبع التعافي في قسم التراجع. لا تنفّذ `down` أو إزالة أحجام.

### Webhook بعد قبول الموقع

استخدم Node.js 22 على المضيف، وتحقق من أن المسار في `ExecStart` يشير إلى إصدار التشغيل المعتمد. استخدم القالبين الخاصين بالإعداد والوحدة وتحقق من `visudo -c` و`systemd-analyze verify`. اضبط `COMPOSE_PROJECT_NAME=alphabetawebsite` في بيئة Compose المعتمدة التي يقرؤها سكربت البناء إن لم يشتقه Compose من المجلد. اجعل ملف السر 600 ومملوكًا لـroot، ويصل إليه المستمع بواسطة `LoadCredential`. اربط المستمع بعنوان بوابة Docker الخاص بعد اكتشافه، وحدد CIDR شبكة CMS الفعلية واتصالها إلى TCP 9010 فحسب. تحقق من منع الاتصال من خارج الشبكة. لا تمرّر المسار في Nginx العام.

ضع عنوان المضيف الخاص في Webhook ضمن Strapi وأرسل السر في `X-Rebuild-Token`. عند الحاجة إلى `host.docker.internal` ثبّت `extra_hosts: ["host.docker.internal:host-gateway"]` لــCMS في إعداد Compose المعتمد بعد التحقق من العنوان والجدار الناري. أي إعادة إنشاء لخدمة CMS تتطلب موافقة تنفيذ ومراجعة أحجامها. اختبار create/update لمسودة ينبغي أن يُتجاهل، وتحديث سجل منشور وأحداث publish وunpublish وdelete لأنواع المحتوى الداخلة في التوليد تُجمَّع لإعادة البناء. اختبر بالسجل التجريبي المعتمد وراقب الهوية والخريطة وسجل الوحدة من دون عرض بيانات الاعتماد. اترك التفعيل معلقًا حتى يتحقق الوصول من CMS والرفض من المصدر الخارجي وصلاحية التراجع على الإنتاج.

اعتمد المالك تثبيت صورة الوكيل `nginx:1.31.9-alpine` في `docker-compose.prod.yml` لمطابقة التحديث الأمني المطبّق على الخادم. يبقى إعداد Nginx الحالي والأحجام الدائمة كما هي. قبل تحديث checkout، احفظ الفرق المحلي في ملف Compose وراجع مطابقته لهذا التثبيت وأي فروق أخرى. تحقّق من وسم الصورة ومعرّفها الفعلي قبل تشغيل إجراء تحديث الويب.

ينفّذ المالك هذه الخطوات يدويًا بعد صدور قبول محلي وموافقته على SHA محدد في فرع `main`. المستودع الرسمي هو `https://github.com/sufyanalphabeta/alphabetawebsite.git`. التحقق المحلي استند إلى `docker-compose.prod.yml`. اكتشف إعدادات الخادم الفعلية قبل التنفيذ، واستعمل الأمر نفسه الذي يدير المشروع القائم بما فيه ملفات overrides وترتيبها.

## 1. اكتشاف بيئة الإنتاج والتحقق قبل النشر

### دفعة الاكتشاف الأولى للقراءة فقط

ينفّذ المالك الكتل التالية بعد الاتصال بالخادم بصلاحية قراءة مناسبة. ترجع أوامر Docker أسماء الحاويات والصور ومواضع الملفات والأحجام فقط. استعمل ملصق `workdir` لتحديد مجلد المشروع الصحيح، ثم انتقل إليه قبل كتلة Git. إذا غاب الملصق أو وجد أكثر من مشروع، أرسل ناتج الكتلة الأولى للمراجعة قبل اختيار المجلد.

```bash
cat /etc/os-release
uname -sr
pwd -P
df -h
free -h
docker version --format 'Client={{.Client.Version}} Server={{.Server.Version}}'
docker compose version
docker compose ls
docker ps --format '{{.Names}} service={{.Label "com.docker.compose.service"}} project={{.Label "com.docker.compose.project"}} image={{.Image}} workdir={{.Label "com.docker.compose.project.working_dir"}} compose={{.Label "com.docker.compose.project.config_files"}}'
```

```bash
git rev-parse --show-toplevel
git rev-parse HEAD
git branch --show-current
git status --short --branch --untracked-files=no
git remote get-url origin | sed -E 's#(https?://)[^/]*@#\1[redacted]@#; s/[?#].*$//'
df -h .
```

عيّن `PROJECT` إلى اسم مشروع Compose المؤكد. تُظهر الأوامر الحاويات الجارية ومعرّفات الصور والـ mounts. يعطي SHA مجلد Git الشيفرة على القرص، بينما يحدد معرّف الصورة الإصدار الجاري. اربطهما بسجل النشر أو ملصق مراجعة الصورة إن وُجد.

```bash
docker ps --filter "label=com.docker.compose.project=$PROJECT" \
  --format '{{.ID}} {{.Names}} {{.Label "com.docker.compose.service"}} {{.Image}} {{.Status}}'
for id in $(docker ps -q --filter "label=com.docker.compose.project=$PROJECT"); do
  docker inspect --format '{{.Name}} image-id={{.Image}} source-revision={{index .Config.Labels "org.opencontainers.image.revision"}}{{range .Mounts}}{{println}}{{.Type}} {{.Source}} -> {{.Destination}} writable={{.RW}}{{end}}' "$id"
done
docker volume ls --filter "label=com.docker.compose.project=$PROJECT"
```

تحقق من أسماء وحدات النشر والنسخ، وملفات cron المطابقة، مع إبقاء محتوياتها على الخادم. استعمل أسماء ومسارات Nginx الظاهرة في mounts أو معلومات الوحدة لتحديد مواضع الإعداد الفعلية. اذكر أي نظام نسخ أو نشر تديره لوحة الاستضافة أو خدمة خارجية، مع اسم المهمة والفرع والجدول وآخر نتيجة معروفة. فحص حساب SSH الواحد قد يعجز عن رؤية crontab لمستخدمي الخدمة والحسابات الأخرى.

```bash
systemctl list-timers --all --no-pager
systemctl list-unit-files --type=service --no-pager | grep -Ei 'nginx|alphabeta|deploy|rebuild|backup|snapshot|restic|borg' || true
systemctl show nginx.service alphabeta-web-rebuild.service -p Id -p LoadState -p FragmentPath -p DropInPaths
grep -rilE 'alphabeta|docker[[:space:]]+compose|git[[:space:]]+(pull|fetch)|pg_dump|backup|restic|borg' /etc/cron.d /etc/cron.daily /etc/cron.weekly /etc/cron.monthly /etc/crontab 2>/dev/null || true
crontab -l 2>/dev/null | awk '!/^[[:space:]]*(#|$)/ && /alphabeta|docker|git|pg_dump|backup|restic|borg/ {n++} END {print "Current account matching cron lines:", n+0}'
```

أرسل أسماء المهام والمسارات ومعرّفات الصور فقط، بعد إخفاء أي بيانات حساسة تظهر عرضًا. لا ترسل محتوى `.env` أو crontab أو إعداد الوكيل. تنتهي دفعة الاكتشاف هنا. بقية الدليل مرجع للتنفيذ بعد مراجعة النتائج والموافقة.

على الخادم، اكتشف أسماء مشاريع Compose والحاويات وملفات إعدادها، ثم حدّد مجلد Git وملف البيئة المعتمدين من إعداد الخدمة أو سجل النشر. احفظ النتائج في سجل خاص.

```bash
set -Eeuo pipefail
docker compose ls
docker ps --format '{{.Names}} {{.Image}} {{.Label "com.docker.compose.project"}} {{.Label "com.docker.compose.service"}}'
docker version
docker compose version
node --version
command -v bash flock curl sha256sum
```

بعد تحديد القيم، اضبط المتغيرات التالية في جلسة Bash خاصة. تأكد من توافر مساحة النسخ والصور ومن صلاحية اتصال CMS من شبكة البناء. يحتاج مسار التوليد إلى منتج برمجيات منشور واحد على الأقل حسب إعداد هذا الفرع.

```bash
cd "$DEPLOY_CHECKOUT"
test -f "$PROD_ENV"
DC=(docker compose -p "$COMPOSE_PROJECT" -f docker-compose.prod.yml --env-file "$PROD_ENV")
"${DC[@]}" config --quiet
"${DC[@]}" config --services
"${DC[@]}" ps
git status --short --branch
git rev-parse HEAD
git remote get-url origin
WEB_CID=$("${DC[@]}" ps -q web)
CMS_CID=$("${DC[@]}" ps -q cms)
DB_CID=$("${DC[@]}" ps -q db)
NGINX_CID=$("${DC[@]}" ps -q nginx)
for cid in "$WEB_CID" "$CMS_CID" "$DB_CID" "$NGINX_CID"; do
  test -n "$cid" || { printf '%s\n' 'خدمة متوقعة غائبة' >&2; exit 1; }
  docker inspect --format '{{.Name}} {{.Image}} {{range .Mounts}}{{.Name}}:{{.Destination}} {{end}}' "$cid"
done
df -h "$DEPLOY_CHECKOUT"
```

يتوقع المستودع الخدمات `db` و`cms` و`web` و`nginx`، ومجلد رفع Strapi داخل الحاوية `/app/apps/cms/public/uploads`. تحقق من أن أسماء وأحجام البيانات تطابق البيئة القائمة. SHA مجلد Git يحدد الشيفرة الموجودة على القرص. لإثبات SHA المنشور فعليًا، طابقه مع سجل آخر نشر أو بيانات صورة موجودة، وسجّل معرّف صورة الحاوية حتى عند غياب الربط بينه وبين SHA المصدر. احتفظ باسم مشروع Compose نفسه عند كل عملية.

## 2. النسخ الاحتياطي قبل جلب الإصدار

عيّن `BACKUP_DIR` إلى مجلد خاص جديد خارج checkout وعلى قرص مناسب. أوقف تحرير محتوى Strapi خلال نافذة النسخ إذا أردت مجموعة متطابقة من سجلات PostgreSQL والملفات المرفوعة. النسخ التالية تحتاج إذن قراءة إعداد البيئة والمجلدات المحمية. شغّلها بجلسة تتوقف عند فشل أي أمر.

```bash
set -Eeuo pipefail
umask 077
mkdir -m 700 -- "$BACKUP_DIR"
git rev-parse HEAD > "$BACKUP_DIR/source-before.txt"
docker inspect --format '{{.Image}}' "$WEB_CID" > "$BACKUP_DIR/web-before.txt"
docker inspect --format '{{.Image}}' "$CMS_CID" > "$BACKUP_DIR/cms-before.txt"
cp -p -- "$PROD_ENV" "$BACKUP_DIR/environment"
cp -p -- docker-compose.prod.yml nginx/nginx.conf "$BACKUP_DIR/"
"${DC[@]}" exec -T db sh -ec 'exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$BACKUP_DIR/postgres.dump"
"${DC[@]}" exec -T db pg_restore -l < "$BACKUP_DIR/postgres.dump" > "$BACKUP_DIR/postgres.contents"
"${DC[@]}" exec -T cms tar -C /app/apps/cms/public/uploads -czf - . > "$BACKUP_DIR/strapi-uploads.tar.gz"
tar -tzf "$BACKUP_DIR/strapi-uploads.tar.gz" > "$BACKUP_DIR/uploads.contents"
"${DC[@]}" exec -T nginx tar -C /etc/letsencrypt -czf - . > "$BACKUP_DIR/letsencrypt.tar.gz"
tar -tzf "$BACKUP_DIR/letsencrypt.tar.gz" > "$BACKUP_DIR/letsencrypt.contents"
WEB_BEFORE=$(cat "$BACKUP_DIR/web-before.txt")
BACKUP_WEB_TAG="${COMPOSE_PROJECT}-web:before-$(date -u +%Y%m%dT%H%M%S)"
docker tag "$WEB_BEFORE" "$BACKUP_WEB_TAG"
printf '%s\n' "$BACKUP_WEB_TAG" > "$BACKUP_DIR/web-backup-tag.txt"
docker image save "$BACKUP_WEB_TAG" > "$BACKUP_DIR/web-image.tar"
test -s "$BACKUP_DIR/postgres.dump"
test -s "$BACKUP_DIR/web-image.tar"
```

انسخ أيضًا ملفات overrides الفعلية وإعداد Webhook وملفات الخدمة وsudo والسر الموجود إذا كانت مثبتة. تعامل مع مجلد النسخ كمواد سرية. فحص فهرس `pg_restore` خطوة أولية. اختبر الاستعادة في PostgreSQL معزول قبل أي ترقية لـ CMS قد تغيّر بنية البيانات. [توثيق pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html)

للتحقق من قابلية الاستعادة، عيّن `RESTORE_TEST_CID` بعد التحقق من أنها حاوية PostgreSQL اختبارية معزولة بقاعدة فارغة وبأدوار وصلاحيات اختبارية. نفّذ هذه الخطوة على بيئة الاستعادة المعزولة، وراجع الجداول وعيّنة من السجلات فيها قبل اعتماد النسخة.

```bash
docker exec -i "$RESTORE_TEST_CID" sh -ec 'exec pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$BACKUP_DIR/postgres.dump"
```

## 3. جلب الإصدار وتحديث الويب

أوقف خدمة إعادة البناء مؤقتًا إذا كانت مثبتة، وانتظر انتهاء أي عملية قائمة. إذا وجد سجل تعافٍ سابق، احسمه بإجراء التعافي قبل جلب الشيفرة. عيّن `APPROVED_SHA` إلى SHA وافق عليه المالك، وراجع أي تعديلات محلية وكل mount أو override قد يتأثر بتحديث checkout. نفّذ أوامر Git التالية من `main` بعد تسوية تغييرات الملفات المتتبعة وحفظ الملفات المؤقتة غير المتتبعة ومراجعتها.

```bash
(
set -e
case "$(git remote get-url origin)" in
  git@github.com:sufyanalphabeta/alphabetawebsite.git|https://github.com/sufyanalphabeta/alphabetawebsite.git) ;;
  *) exit 1 ;;
esac
test "$(git branch --show-current)" = main
test -z "$(git status --porcelain --untracked-files=no)"
git fetch origin refs/heads/main:refs/remotes/origin/main
test "$(git rev-parse origin/main)" = "$APPROVED_SHA"
git merge --ff-only "$APPROVED_SHA"
test "$(git rev-parse HEAD)" = "$APPROVED_SHA"
"${DC[@]}" config --quiet
"${DC[@]}" ps
)
```

ضع في ملف إعداد السكربت المعتمد `REBUILD_WORKDIR` و`COMPOSE_FILE` و`ENV_FILE` و`PUBLIC_CHECK_URL` و`STATE_DIR` الصحيحة. يجب أن يحل Compose داخل السكربت إلى اسم المشروع نفسه. إذا كان الاسم على الخادم يتحدد بخيار `-p`، فثبّته كذلك في ملف البيئة باستخدام `COMPOSE_PROJECT_NAME` أو في إعداد Compose المعتمد. تحقّق من ذلك بعد استعمال `sudo` أيضًا. يقبل السكربت ملف Compose واحدًا. إذا كان الخادم يعتمد عدة ملفات، يلزم اعتماد مدخل مكافئ يحافظ على المجموعة الفعلية قبل تفعيل السكربت.

```bash
# نفّذه بهوية مستخدم النشر المعتمدة ومن checkout المعتمد.
REBUILD_CONFIG="$SERVER_REBUILD_CONFIG" bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps web nginx
```

يبني السكربت `web` ويعيد إنشاء خدمة `web` وحدها عبر `up -d --no-deps --no-build --force-recreate web` بعد الفحوص. يحافظ على volumes الخاصة بـ PostgreSQL وStrapi والشهادات. قيمة الخروج 30 تعني أن التراجع نجح. القيمة 31 تعني أن سجل التعافي ما زال قائمًا ويحتاج فحصًا. [خيارات Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

## 4. تحديث CMS عند الحاجة

تحديث محتوى Strapi يتم في لوحة الإدارة. تحديث تطبيق CMS نفسه يتطلب وجود تغيير معتمد في `apps/cms` أو اعتماداته أو إعداداته. راجع التوافق مع صورة CMS القديمة وقاعدة البيانات واختبر استعادة النسخ أولًا. بعد اعتماد ذلك، احتفظ بصورة CMS القديمة ثم نفّذ من checkout المعتمد:

```bash
docker tag "$(cat "$BACKUP_DIR/cms-before.txt")" "${COMPOSE_PROJECT}-cms:before-release"
"${DC[@]}" build cms
"${DC[@]}" up -d --no-deps --no-build cms
"${DC[@]}" exec -T cms wget -q --spider http://127.0.0.1:1337/_health
"${DC[@]}" exec -T nginx nginx -t
"${DC[@]}" exec -T nginx nginx -s reload
```

أثبت بعد إعادة التحميل وصول CMS من النطاق العام. إذا أضاف تحديث CMS ترحيل بيانات، فالتراجع عن الصورة يتطلب تحققًا من توافق البنية. تُستعاد قاعدة البيانات والملفات في بيئة استعادة أولًا مع تقييم أي بيانات جديدة، وبقرار منفصل عن تراجع الويب.

## 5. خدمة Webhook والأذونات وجدار الحماية

اتبع القوالب الموجودة تحت `deployment/rebuild/`. حدّد مسار checkout الفعلي في وحدة systemd وملف الأمر وsudoers. اجعل المستمع مستخدمًا بلا وصول إلى Docker. أعط مستخدم النشر صلاحية الأداة فقط عبر قاعدة sudo ذات المسار المطلق ووسيط فارغ `""`، وتحقق منها باستخدام `visudo -c`. امنع مستخدم المستمع من كتابة السكربت وCompose ومجلد الحالة وإعدادات الخدمة. السر ملف مملوك لـ root بصلاحية 600 يسلّم عبر `LoadCredential`. استخدم سجلًا خاصًا ومجلد حالة 750 على نظام ملفات Linux محلي، ومملوكًا لمستخدم النشر.

تحقق من شبكة CMS وعنوان بوابة المضيف المتاح له. ضع `host.docker.internal:host-gateway` ضمن `extra_hosts` لخدمة `cms` في override معتمد إذا احتاجته الشبكة الفعلية. اضبط عنوان الاستماع الخاص ومصدر Strapi المحدد من هذه الشبكة. اقصر منفذ 9010 على المسار المعتمد من CMS وفق نظام الجدار الناري الموجود، وتحقق من الرفض من خارج المصدر. لا توجد قاعدة ثابتة قبل معرفة الشبكة والجدار الناري.

بعد تثبيت الوحدة والملفات الفعلية واختبار الأذونات، عيّن `SYSTEMD_UNIT_FILE` إلى المسار المطلق للوحدة المثبّتة. أعد تحميل وحدات systemd وفعّل الخدمة، ثم راقب الحالة.

```bash
sudo visudo -c
sudo systemd-analyze verify "$SYSTEMD_UNIT_FILE"
sudo systemctl daemon-reload
sudo systemctl enable --now alphabeta-web-rebuild.service
sudo systemctl status alphabeta-web-rebuild.service
sudo journalctl -u alphabeta-web-rebuild.service -n 30 --no-pager
```

قبل إضافة Webhook في Strapi، تحقق أن الوحدة الفعلية تستخدم `LoadCredential` وأن مسار ملف السر المعتمد مملوك لـ root بصلاحية 600. استخدم `systemctl show -p LoadCredential -p User -p MainPID alphabeta-web-rebuild.service` للتحقق من الحقول من دون طباعة محتوى السر. تطابق حالة الخدمة النشطة وسجل بدء المستمع مع اختبار طلب مصادق من شبكة CMS يثبتان قبول إعداد التفعيل. نفّذ فحصًا سلبيًا للاتصال بالمنفذ 9010 من خارج المصدر المسموح، واحتفظ بنتائج الفحص. هذه بوابات إنتاج تُنفّذ بعد الموافقة.

في Strapi، أضف Webhook إلى `http://host.docker.internal:9010/hooks/strapi` عند اعتماد هذا العنوان، وأضف `X-Rebuild-Token` من القناة السرية. فعّل أحداث المحتوى التي يحتاجها البناء. تحقق من التجميع ومن ظهور إصدار جديد باستخدام محتوى اختباري معتمد. يساعد نطاق الاستماع الخاص وقائمة المصادر على حصر أثر استخدام ترويسة صالحة مجددًا. تأكد من عدم نشر المنفذ عبر Nginx أو فتحه للإنترنت.

## 6. التحقق بعد النشر

```bash
"${DC[@]}" ps
WEB_AFTER=$("${DC[@]}" ps -q web)
EXPECTED_WEB_ID=$(docker inspect --format '{{.Image}}' "$WEB_AFTER")
test "$(curl -fsS "$SITE_ORIGIN/alphabeta-release.txt")" = "$EXPECTED_WEB_ID"
curl -fsS "$SITE_ORIGIN/" > "$BACKUP_DIR/home-after.html"
curl -fsS "$SITE_ORIGIN/software" > "$BACKUP_DIR/software-after.html"
curl -fsS "$SITE_ORIGIN/sitemap.xml" > "$BACKUP_DIR/sitemap-after.xml"
grep -q data-prerendered "$BACKUP_DIR/software-after.html"
test "$(curl -sS -o /dev/null -w '%{http_code}' "$SITE_ORIGIN/design-lab")" = 404
```

تحقق من صفحة منتج منشور من دون JavaScript، وملفات JS وCSS والصور، والهواتف وRTL، وصفحات الأجهزة والخدمات، وروابط canonical وrobots والخريطة. تحقق من مسار عرض نموذج التواصل وعرض السعر دون إرسال استفسار عميل حقيقي. احفظ SHA ومعرّف الصورة ونتائج الفحص مع سجل النشر.

## 7. التعافي والتراجع

بعد نتيجة 31 أو انقطاع التنفيذ، اترك حاوية الحجز واتصالاتها والسجل كما هي. تحقق من حالة Docker وNginx والصور، وأصلح المانع الموثّق. ثم شغّل التعافي وحده بهوية النشر نفسها.

```bash
REBUILD_CONFIG="$SERVER_REBUILD_CONFIG" REBUILD_RECOVER_ONLY=1 bash deployment/rebuild/rebuild-web.sh
"${DC[@]}" ps web nginx
curl -fsS "$SITE_ORIGIN/alphabeta-release.txt"
```

إذا كان الإصدار قد اكتمل واكتُشف عيب لاحقًا، استعمل الصورة المحفوظة في نافذة تراجع يدوية بعد التأكد من غياب سجل معلق وتوقف Webhook. قد يقع انقطاع قصير في هذا التراجع اليدوي. اضبط `COMPOSE_WEB_IMAGE` إلى الاسم الذي يظهر لخدمة `web` من إعداد Compose المحلول، وراجع الاسم قبل إعادة الوسم.

```bash
"${DC[@]}" config --images web
WEB_BEFORE=$(cat "$BACKUP_DIR/web-before.txt")
docker image inspect "$WEB_BEFORE" >/dev/null
docker tag "$WEB_BEFORE" "$COMPOSE_WEB_IMAGE"
"${DC[@]}" up -d --no-deps --no-build --force-recreate web
RESTORED=$("${DC[@]}" ps -q web)
test "$(docker inspect --format '{{.Image}}' "$RESTORED")" = "$WEB_BEFORE"
"${DC[@]}" exec -T web wget -q --spider http://127.0.0.1:3000/
"${DC[@]}" exec -T nginx nginx -t
"${DC[@]}" exec -T nginx nginx -s reload
curl -fsS "$SITE_ORIGIN/software"
```

إذا كانت الصورة غائبة، أعد تحميل `web-image.tar` باستخدام `docker image load -i "$BACKUP_DIR/web-image.tar"` ثم طابق معرّفها. يكمل التراجع التحقق من HTML والأصول وsitemap عبر الوكيل. اربط آخر شيفرة معتمدة بسجل التشغيل قبل إعادة تمكين Webhook. تراجع الويب يقتصر على خدمة `web`، وتبقى volumes وحسابات الإدارة والاستفسارات والشهادات في مكانها.

## 8. إدارة المحتوى بعد الإطلاق

يدير المالك سجلات البرامج والأجهزة والخدمات والوسائط من Strapi، ويعاين البيانات الأساسية وslug وعناوين SEO والصور قبل النشر. تحقق من أحداث البناء للنماذج المولّدة، ومن ظهور التغيير في الصفحة وخريطة الموقع بعد اكتمال البناء. يستعمل تطوير التصميم والشيفرة مسار GitHub و`main` وعملية النشر المعتمدة. وثّق قرار أي استبعاد من sitemap واعتمده قبل ضبط `SITEMAP_EXCLUDE_SLUGS`.
