export type ProductActivity =
  | "restaurants"
  | "trade"
  | "health"
  | "construction"
  | "archive"
  | "workforce"
  | "enterprise";

export type PublishedProductSeed = {
  slug: string;
  title: string;
  englishTitle: string;
  summary: string;
  activity: ProductActivity;
  activityLabel: string;
  image: string;
  imageAlt: string;
  dimensions: string;
  creator: string;
  photoSource: string;
  note?: string;
};

export const PUBLISHED_SOFTWARE_SOURCE = "https://alphabeta.com.ly/software";

export const PRODUCT_ACTIVITY_FILTERS: {
  id: ProductActivity | "all";
  label: string;
}[] = [
  { id: "all", label: "كل الأنشطة" },
  { id: "restaurants", label: "المطاعم والمقاهي" },
  { id: "trade", label: "التجارة والمخازن" },
  { id: "health", label: "الصحة والتأمين" },
  { id: "construction", label: "المشاريع والمقاولات" },
  { id: "archive", label: "الأرشفة" },
  { id: "workforce", label: "الموارد البشرية" },
  { id: "enterprise", label: "إدارة المؤسسات" },
];

export const PUBLISHED_PRODUCT_SEED: PublishedProductSeed[] = [
  {
    slug: "posflow",
    title: "POSFlow — منظومة إدارة المطاعم والمقاهي",
    englishTitle: "POSFlow for Restaurants & Cafés",
    summary:
      "يسجّل الكاشير طلبات الصالة والسفري والتوصيل ويرسل الأصناف إلى المطبخ. ويتابع مدير المطعم جلسات البيع وحركة الخزائن والمشتريات والمخزون والمصروفات.",
    activity: "restaurants",
    activityLabel: "تشغيل المطاعم",
    image: "/design-assets/industry-photography/posflow-terminal.jpg",
    imageAlt: "موظف يستخدم شاشة طلب تعمل باللمس داخل مطعم؛ صورة مرجعية خارجية",
    dimensions: "1400 × 933",
    creator: "iMin Technology",
    photoSource:
      "https://www.pexels.com/photo/touchscreen-to-make-orders-at-restaurant-12935078/",
    note: "تظهر في الصورة علامة جهاز خارجية؛ المرجع للمشهد فقط وليس لهوية AlfaBeta.",
  },
  {
    slug: "software-product",
    title: "نظام الركيزة للتجارة وادارة المخازن",
    englishTitle: "ALRakiza System for Trade and Warehouse Management",
    summary:
      "يجمع الركيزة أعمال المبيعات والمخازن والمحاسبة، حتى يتمكن التاجر من متابعة حركة الصنف والرجوع إلى الفواتير المرتبطة به.",
    activity: "trade",
    activityLabel: "التجارة والمخازن",
    image: "/design-assets/industry-photography/warehouse-workers.jpg",
    imageAlt: "عاملان يتابعان البضائع بين رفوف مستودع؛ صورة مرجعية خارجية",
    dimensions: "1400 × 933",
    creator: "Tiger Lily",
    photoSource:
      "https://www.pexels.com/photo/workers-walking-along-aisle-in-warehouse-4487383/",
  },
  {
    slug: "rakiza-erp-system",
    title: "نظام الركيزة للتجارة وإدارة المخازن",
    englishTitle: "Rakiza ERP & Inventory Management",
    summary:
      "نظام متكامل للمبيعات والمشتريات والمخازن والحسابات، مصمم للمتاجر والجملة والصيدليات والشركات متعددة الفروع.",
    activity: "trade",
    activityLabel: "التجارة والمخازن",
    image: "/design-assets/industry-photography/trade-checkout.jpg",
    imageAlt: "عميل يدفع عند نقطة بيع في متجر؛ صورة مرجعية خارجية",
    dimensions: "1400 × 935",
    creator: "Kampus Production",
    photoSource: "https://www.pexels.com/photo/paying-using-a-card-8422732/",
  },
  {
    slug: "tpa-medical-claims-system",
    title: "نظام TPA لإدارة النفقات الطبية",
    englishTitle: "TPA Medical Claims Management",
    summary:
      "منصة مؤسسية لإدارة النفقات الطبية: شبكة مزودي الخدمة، وثائق المنافع، معالجة فورية للمطالبات، موافقات طبية، وضبط للتكاليف.",
    activity: "health",
    activityLabel: "إدارة النفقات الطبية",
    image: "/design-assets/industry-photography/tpa-medical-claims.jpg",
    imageAlt: "طبيب ومراجع يراجعان مستندًا طبيًا في جلسة استشارة؛ صورة مرجعية خارجية",
    dimensions: "1400 × 788",
    creator: "Vitaly Gariev",
    photoSource:
      "https://www.pexels.com/photo/doctor-discussing-medical-report-with-patient-39192334/",
  },
  {
    slug: "alpha-care-insurance-system",
    title: "نظام ألفا كير لإدارة التأمين الطبي",
    englishTitle: "Alpha Care Insurance Medical Limits",
    summary:
      "نظام مؤسسي لإدارة السقوف المالية للتأمين الطبي: خصم لحظي، تحقق من التغطية، إدارة المستفيدين، وتكامل مع مزودي الخدمة.",
    activity: "health",
    activityLabel: "التأمين الطبي",
    image: "/design-assets/industry-photography/alpha-care-policy.jpg",
    imageAlt: "شخصان يوقعان وثيقة تأمين؛ صورة مرجعية عامة وليست نموذج AlfaBeta",
    dimensions: "1400 × 925",
    creator: "Mikhail Nilov",
    photoSource: "https://www.pexels.com/photo/a-person-holding-a-black-pen-7734574/",
    note: "الصورة توضيحية عامة للتأمين ولا تمثل نموذجًا أو مستندًا من النظام.",
  },
  {
    slug: "rakiza-restaurant-system",
    title: "نظام الركيزة لإدارة المطاعم والمقاهي",
    englishTitle: "Rakiza Restaurant & Café Management",
    summary:
      "نقاط بيع سريعة، شاشات مطبخ، إدارة طاولات وتوصيل، ووصفات تضبط تكلفة كل طبق.",
    activity: "restaurants",
    activityLabel: "تشغيل المطاعم",
    image: "/design-assets/industry-photography/rakiza-restaurant-kitchen.jpg",
    imageAlt: "شاشة طلبات ومطبخ يعمل فيه الطاهي؛ صورة مرجعية خارجية",
    dimensions: "1400 × 933",
    creator: "iMin Technology",
    photoSource:
      "https://www.pexels.com/photo/digital-system-to-make-orders-at-restaurant-12935084/",
    note: "تظهر في الصورة علامة جهاز خارجية؛ المرجع للمشهد فقط وليس لهوية AlfaBeta.",
  },
  {
    slug: "rakiza-projects-system",
    title: "نظام الركيزة لإدارة المشاريع والمقاولات",
    englishTitle: "Rakiza Projects & Contracting Management",
    summary:
      "إدارة العقود والمستخلصات وتكاليف المشاريع والمقاولين بالباطن والمعدات في منصة واحدة.",
    activity: "construction",
    activityLabel: "المشاريع والمقاولات",
    image: "/design-assets/industry-photography/projects-construction.jpg",
    imageAlt: "مبنى قيد الإنشاء ورافعة ومعدات موقع؛ صورة مرجعية خارجية",
    dimensions: "1400 × 933",
    creator: "Mike van Schoonderwalt",
    photoSource:
      "https://www.pexels.com/photo/construction-crane-on-a-building-site-5505125/",
  },
  {
    slug: "rakiza-archive-system",
    title: "نظام الركيزة للأرشفة الإلكترونية",
    englishTitle: "Rakiza Electronic Archive",
    summary:
      "أرشفة إلكترونية كاملة بالمسح الضوئي والفهرسة الذكية والبحث النصي، تعمل دون إنترنت وتناسب الجهات الحكومية والمؤسسات.",
    activity: "archive",
    activityLabel: "الأرشفة والوثائق",
    image: "/design-assets/industry-photography/electronic-archive.jpg",
    imageAlt: "ملفات محفوظة في حافظات زرقاء على رف؛ صورة مرجعية للأرشفة",
    dimensions: "1400 × 933",
    creator: "Zulfugar Karimov",
    photoSource:
      "https://www.pexels.com/photo/organized-blue-office-binders-on-shelf-34293528/",
  },
  {
    slug: "attendance-workforce-system",
    title: "نظام إدارة الحضور والانصراف",
    englishTitle: "Attendance & Workforce Management",
    summary:
      "ربط أجهزة البصمة، ورديات مرنة، إدارة الإجازات والأذونات، وتقارير التزام جاهزة للرواتب.",
    activity: "workforce",
    activityLabel: "الحضور والموارد البشرية",
    image: "/design-assets/industry-photography/attendance-workforce.jpg",
    imageAlt: "موظف يراجع ساعته أثناء التنقل؛ صورة مرجعية لمفهوم الوقت",
    dimensions: "1400 × 2097",
    creator: "Anete Lusina",
    photoSource:
      "https://www.pexels.com/photo/ethnic-manager-with-laptop-watching-time-on-wristwatch-in-city-5721021/",
  },
  {
    slug: "medical-management-system",
    title: "نظام الإدارة الطبية",
    englishTitle: "Medical Management System",
    summary:
      "ينظّم نظام الإدارة الطبية مواعيد المراجعين وملفاتهم الطبية وأعمال المختبر والفوترة في المستشفيات والعيادات.",
    activity: "health",
    activityLabel: "العيادات والمستشفيات",
    image: "/design-assets/industry-photography/medical-management.jpg",
    imageAlt: "طبيبة تتحدث مع مراجع في عيادة؛ صورة مرجعية خارجية",
    dimensions: "1400 × 788",
    creator: "Vitaly Gariev",
    photoSource:
      "https://www.pexels.com/photo/healthcare-professional-consulting-patient-in-office-39192383/",
  },
  {
    slug: "erp-system",
    title: "نظام تخطيط موارد المؤسسات",
    englishTitle: "ERP System",
    summary:
      "يجمع نظام تخطيط موارد المؤسسات العمل المالي والإداري، ويساعد الأقسام على متابعة المشتريات والمخزون والحسابات.",
    activity: "enterprise",
    activityLabel: "إدارة المؤسسات",
    image: "/design-assets/industry-photography/erp-operations.jpg",
    imageAlt: "فريق عمل يراجع مستندات ورسومًا خلال اجتماع؛ صورة مرجعية خارجية",
    dimensions: "1400 × 933",
    creator: "Yan Krukau",
    photoSource:
      "https://www.pexels.com/photo/businesspeople-brainstorming-in-a-meeting-7693692/",
  },
  {
    slug: "insurance-management-system",
    title: "نظام إدارة التأمين",
    englishTitle: "Insurance Management System",
    summary:
      "تُصدر شركة التأمين الوثائق وتتابع المطالبات والموافقات الطبية في النظام نفسه. وتستخدم إدارة الحسابات الوحدة المالية لمتابعة التسويات مع مزوّدي الخدمة.",
    activity: "health",
    activityLabel: "التأمين وإدارة الوثائق",
    image: "/design-assets/industry-photography/insurance-management.jpg",
    imageAlt: "وثائق تأمين بجانب حاسوب محمول؛ صورة مرجعية عامة",
    dimensions: "1400 × 1752",
    creator: "Mikhail Nilov",
    photoSource:
      "https://www.pexels.com/photo/black-pens-on-white-printer-paper-7735624/",
    note: "الوثيقة الظاهرة من تأمين منزلي؛ المرجع للتكوين فقط وليس لمحتوى النظام.",
  },
];
