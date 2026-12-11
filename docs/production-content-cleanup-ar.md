# تنظيف المحتوى التجريبي في Strapi الإنتاجي — قائمة تنفيذ يدوية

لم يُعدَّل أي محتوى إنتاجي. هذه القائمة لينفذها مالك المشروع من لوحة https://cms.alphabeta.com.ly/admin.

نتائج الفحص للقراءة فقط بتاريخ 2026-12-11 عبر الـAPI العام.

## قبل البدء

1. خذ نسخة احتياطية لقاعدة الإنتاج (`deployment/backups/backup-postgres.sh`) ولمجلد `uploads`.
2. يُفضَّل **إلغاء النشر (Unpublish)** بدل الحذف في المرحلة الأولى.

## السجلات التجريبية المنشورة حالياً

| النوع | السجلات |
|---|---|
| العملاء (clients) | libya-insurance-company، tripoli-specialist-hospital، al-amal-charity. يُحتفظ بـ al-waha-insurance إذا كان عميلاً حقيقياً |
| الشركاء (partners) | microsoft، cisco، dell، dahua، وسجل باسم `partner` |
| آراء العملاء (testimonials) | أحمد المنصوري، د. سارة الفيتوري، محمد الزوي |
| قصص النجاح (success-stories) | libya-insurance-claims-digitization، tripoli-hospital-unified-emr، al-amal-charity-erp-transparency |
| التحميلات (download-items) | 5 ملفات تجريبية (brochures/manuals). يُحتفظ بما هو حقيقي فقط |

## ادعاءات غير موثقة داخل سجلات حقيقية

- منتج `rakiza-erp-system`: الشعار الفرعي والوصف الطويل يذكران «أكثر من 15,000 مستخدم».
- السؤال الشائع «كم عدد العملاء الذين تخدمونهم حالياً؟»، وإجابته تذكر 15,000 مستخدم.
- ميزة المنتج «+15,000 مستخدم يثقون به».
- ملف الشركة (company-profile): `founded_year = 2015` و`employee_count = 50`. تُعتمد القيم الحقيقية أو تُترك فارغة.

## منتجات تحتاج قراراً

المنتجات المنشورة التالية تبدو قديمة أو مكررة: `software-product` (نسخة مكررة من الركيزة للتجارة)، `erp-system`، `insurance-management-system`، `medical-management-system`.

القائمة العلوية وتذييل الموقع يعرضان كل منتج منشور تلقائياً، لذلك يجب تأكيد هذه المنتجات أو إلغاء نشرها.

## ملاحظة

إعداد `maintenance_mode` في إعدادات الموقع مفعّل (true)، والواجهة الحالية لا تستخدمه.
