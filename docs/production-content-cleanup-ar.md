# خطة تنظيف المحتوى التجريبي في Strapi الإنتاجي

> **ملغاة:** حلّ محلها دليل إعادة ضبط المحتوى [P8-CLEAN-CONTENT-RESET-AR.md](P8-CLEAN-CONTENT-RESET-AR.md). لا تُنفَّذ هذه الخطة.

**الحالة:** خطة للمراجعة والاعتماد فقط. لم يُنفذ أي حذف أو تعديل على الإنتاج.

**مصدر البيانات:** قراءة فقط عبر الـAPI العام لـ https://cms.alphabeta.com.ly بتاريخ 2026-12-11. المعرّف `documentId` هو المعرّف الذي يظهر في لوحة Strapi.

---

## المرحلة 0 — النسخة الاحتياطية الموثقة (قبل أي تعديل)

تُنفذ على خادم الإنتاج من مجلد المشروع:

```bash
./deployment/backups/backup-postgres.sh      # pg_dump مضغوط بتاريخ ووقت
./deployment/backups/backup-uploads.sh       # أرشيف مجلد uploads
ls -la backups/postgres backups/uploads      # سجّل اسم الملفين وحجميهما وتاريخهما
```

التوثيق المطلوب قبل الانتقال للمرحلة 1:
- اسم ملف قاعدة البيانات وحجمه، وقيمة `sha256sum` له.
- اسم أرشيف uploads وحجمه، وقيمة `sha256sum` له.
- اختبار سلامة النسخة: `gunzip -t` لملف القاعدة، و`tar -tzf … | head` للأرشيف.
- نسخ الملفين إلى مكان خارج الخادم.

طريقة الاسترجاع موثقة في `deployment/backups/restore-guide.md`.

---

## المرحلة 1 — إلغاء النشر (Unpublish) بدل الحذف

إلغاء النشر يخفي السجل من الموقع فوراً، ويمكن التراجع عنه بنقرة واحدة. يُترك الحذف النهائي للمرحلة 3 بعد التأكد.

### أ. قصص النجاح (success-stories) — 3 سجلات وهمية

| id | documentId | slug | العلاقات |
|---|---|---|---|
| 1 | xzk4p33q3obesj7hr5rvl686 | libya-insurance-claims-digitization | عميل: libya-insurance-company · منتج: alpha-care-insurance-system · صور معرض: 2 · مؤشرات: 3 (75%، +4,000، 12 فرعاً) |
| 2 | ulwl9kcmx00k6m0h6mwwzkgw | tripoli-hospital-unified-emr | عميل: tripoli-specialist-hospital · منتج: tpa-medical-claims-system · صور: 2 · مؤشرات: 3 (50%، +30,000، 600) |
| 3 | hkugtihwtj836f06zezk6roy | al-amal-charity-erp-transparency | عميل: al-amal-charity · منتج: rakiza-erp-system · صور: 2 · مؤشرات: 2 (93%، 99%) |

**التأثير:** صفحة `/success-stories` تصبح فارغة وتعرض رسالة «لا يوجد محتوى». لا يتأثر أي منتج، فالعلاقة مسجلة على جهة القصة فقط. المؤشرات (success_metrics) مكوّنات تابعة للقصة وتُحذف معها لاحقاً.

### ب. آراء العملاء (testimonials) — 3 سجلات وهمية

| id | documentId | الاسم | العلاقات |
|---|---|---|---|
| 1 | ds55zoxoib41gtzdu0w5idqf | أحمد المنصوري | صورة: testimonial-1-avatar.svg · عميل: libya-insurance-company |
| 2 | hhue7qi18plitjl4cijfguup | د. سارة الفيتوري | صورة: testimonial-2-avatar.svg · عميل: tripoli-specialist-hospital |
| 3 | g9lfl9alyiip614jtjbrkyc9 | محمد الزوي | صورة: testimonial-3-avatar.svg · عميل: al-amal-charity |

**التأثير:** صفحة `/testimonials` تصبح فارغة.

### ج. العملاء (clients) — 3 وهميون، وعميل واحد يُحتفظ به

| id | documentId | slug | العلاقات | القرار |
|---|---|---|---|---|
| 1 | gi3aziwjh4fpg7qdy4ml4kdi | libya-insurance-company | شعار SVG · قطاع: insurance · منتج: alpha-care-insurance-system | إلغاء النشر |
| 2 | cndtbhdgqpxgnfgqpogxgzxs | tripoli-specialist-hospital | شعار SVG · قطاع: healthcare · منتج: tpa-medical-claims-system | إلغاء النشر |
| 3 | qk6aa71si59v386ywqvg192w | al-amal-charity | شعار SVG · قطاع: ngo · منتج: rakiza-erp-system | إلغاء النشر |
| 4 | gl1158djl3wpk3nclggakqna | al-waha-insurance | قطاع: insurance · منتج: alpha-care-insurance-system | **يُحتفظ به إذا كان عميلاً حقيقياً** — يحتاج تأكيدك |

**التأثير:** تبقى في `/clients` الواحة للتأمين فقط. يجب إلغاء نشر القصص والآراء (أ، ب) **قبل** العملاء، لأنها مرتبطة بهم.

### د. الشركاء (partners) — 5 سجلات

| id | documentId | slug | العلاقات |
|---|---|---|---|
| 1 | rpbnfbpxnougop8l1tfl4zz6 | microsoft | شعار · نوع: technology-partner |
| 2 | z0a8gls2eounpegxtzrgb6x8 | cisco | شعار · نوع: networking-partner |
| 3 | uut56l41vp34ze3vttmdcaf4 | dell | شعار · نوع: infrastructure-partner |
| 4 | uvuuo6qqm22ejyumvhda20nz | dahua | شعار · نوع: surveillance-partner |
| 6 | wgut9gomtv3tqwfyguj33h94 | partner | شعار: images.png · نوع: infrastructure-partner |

**التأثير:** صفحة `/partners` تصبح فارغة. أنواع الشركاء (partner-types) تبقى كما هي. إذا وُجدت شراكة حقيقية موثقة، تُستثنى من القائمة.

### هـ. التحميلات (download-items) — 5 سجلات تحتاج تأكيدك

| id | documentId | slug | الملف | المنتج |
|---|---|---|---|---|
| 7 | kb0axpxvh1j9md1zioyofyxf | rakiza-erp-brochure | rakiza-erp-brochure.pdf | rakiza-erp-system |
| 8 | rjg2sy5dcdd4q3ba16x6tufx | rakiza-erp-manual | rakiza-erp-manual.pdf | rakiza-erp-system |
| 9 | xr90xesvk1hs55w2hmqetimj | tpa-brochure | tpa-brochure.pdf | tpa-medical-claims-system |
| 10 | jgr51v2gds0jnl4pgejt8q0l | alpha-care-brochure | alpha-care-brochure.pdf | alpha-care-insurance-system |
| 11 | ygfb13ky5jyfykjkz3xfg283 | rakiza-restaurant-brochure | rakiza-restaurant-brochure.pdf | rakiza-restaurant-system |

**التأثير:** الملفات أُنشئت بواسطة Seed. افتح كل ملف PDF قبل القرار: إذا كان حقيقياً يُحتفظ به، وإذا كان تجريبياً يُلغى نشره. بعد إلغائها تصبح `/downloads` وقسم التحميلات في صفحات المنتجات فارغة.

---

## المرحلة 2 — تصحيح ادعاءات غير موثقة داخل سجلات حقيقية (تعديل نص، لا حذف)

| السجل | الحقل | النص الحالي | الإجراء المقترح |
|---|---|---|---|
| software-products id 7 · `e0h76591rsbn39o82k6n7vlq` · rakiza-erp-system | tagline_ar / tagline_en | «…أكثر من 15,000 مستخدم…» / «trusted by 15,000+ users» | استبدال بوصف بلا أرقام، مثل: «نظام الركيزة لإدارة التجارة والمخازن» |
| نفس المنتج | long_description_ar (الفقرة الأولى) | «…بأكثر من 15,000 مستخدم.» | حذف الجملة الرقمية |
| product-features id 24 · `xkttgdz1tezojquik296xqrs` | ميزة «+15,000 مستخدم يثقون به» مرتبطة بـ rakiza-erp-system | — | إلغاء النشر أو الحذف |
| faq-items id 10 · `y3t2cbeg46jehmonndi6y6hg` | «كم عدد العملاء الذين تخدمونهم حالياً؟» (تصنيف: about) | الإجابة تذكر 15,000 | إلغاء النشر، أو إعادة صياغة الإجابة بلا أرقام |
| company-profile · `ngryg6ik70bsr1kvxyil03kp` | founded_year = 2015 · employee_count = 50 | — | إدخال القيم الحقيقية أو تفريغ الحقلين |

**ملاحظة:** الرقم يظهر أيضاً في صفحات الركيزة للمطاعم والمشاريع والأرشيف والحضور، لكن فقط عبر «منتجات ذات صلة» تشير إلى rakiza-erp-system. تصحيح السجل الأصلي يكفي لتصحيحها كلها.

---

## المرحلة 3 — منتجات تحتاج قراراً منك

القائمة العلوية والتذييل يعرضان الآن كل منتج منشور تلقائياً.

| id | documentId | slug | الاسم | ملاحظة |
|---|---|---|---|---|
| 25 | dw7vytfb879707nhaxdkhjqa | software-product | نظام الركيزة للتجارة وادارة المخازن | يبدو نسخة مكررة من rakiza-erp-system |
| 24 | tu995t0cyzxgsnt9l7a2p0xc | erp-system | نظام تخطيط موارد المؤسسات | سجل قديم (2026-06) |
| 26 | sqnivarutkrlowabmyeo8egb | insurance-management-system | نظام إدارة التأمين | قديم، وقد يتداخل مع ألفا كير |
| 23 | f46475awj9ls4bv33a2317m0 | medical-management-system | نظام الإدارة الطبية | قديم |
| 22 | rjlk22us2stp51qpv88yxvrg | posflow | POSFlow | **منتج مستقل — يُحتفظ به** |

**تنبيه:** صفحة الخدمات تحتوي أداة اختيار احتياج تشير إلى `insurance-management-system` و`medical-management-system`. إذا أُلغي نشرهما، يجب تحديث الروابط في `apps/web/app/routes/services.tsx` قبل النشر.

---

## المرحلة 4 — الحذف النهائي (بعد أسبوع من المراجعة)

- حذف السجلات التي أُلغي نشرها في المرحلة 1.
- حذف ملفات الوسائط المرتبطة بها فقط من مكتبة الوسائط: الشعارات وصور الآراء والمعارض.
- التحقق من أن الملف غير مستخدم في سجل آخر قبل حذفه.

## التحقق بعد كل مرحلة

```bash
for t in clients partners testimonials success-stories download-items; do
  curl -s "https://cms.alphabeta.com.ly/api/$t?pagination[pageSize]=100" | jq '.meta.pagination.total'
done
curl -s "https://cms.alphabeta.com.ly/api/software-products?populate=*" | grep -c "15,000"   # المتوقع 0
```

## ملاحظة إضافية

`maintenance_mode` في إعدادات الموقع مفعّل (true)، والواجهة الحالية لا تستخدمه.
