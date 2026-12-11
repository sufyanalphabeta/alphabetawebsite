import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft, Boxes, CreditCard, Cpu, ExternalLink, Globe, LayoutTemplate, Palette,
  PackagePlus, Rocket, Server, Shirt, ShoppingCart, SlidersHorizontal, Smartphone,
  Sofa, Sparkles, Store, Truck, UserPlus, Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useSeo } from "~/lib/seo";
import { Container, cx } from "~/components/ui";
import {
  COMMERCE_CONTACT_TOPIC, COMMERCE_PUBLIC_URL, getCreateStoreAction,
} from "~/lib/commerce";

export const Route = createFileRoute("/commerce")({
  component: CommercePage,
});

/*
 * Copy on this page reflects the AlfaBeta Commerce project's own documentation
 * (productization roadmap). Only capabilities recorded there as complete are
 * listed as available; everything else is explicitly marked as planned.
 * Update this file when the Commerce roadmap changes, or move it to a Strapi
 * single type once one is approved.
 */

const AVAILABLE: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Store, title: "واجهة متجر ولوحة إدارة", text: "واجهة عرض للعملاء ولوحة تحكم لإدارة المتجر من مكان واحد." },
  { icon: Boxes, title: "إدارة المنتجات والتصنيفات", text: "تصنيفات ومنتجات بخصائص وخيارات مثل اللون والمقاس." },
  { icon: SlidersHorizontal, title: "فلاتر بحث ديناميكية", text: "فلاتر قابلة للإعداد تساعد العميل على الوصول إلى المنتج المناسب." },
  { icon: Palette, title: "أنماط تصميم جاهزة", text: "أنماط عرض متعددة يمكن تخصيصها بهوية المتجر دون تعديل الكود." },
  { icon: CreditCard, title: "الدفع عند الاستلام والتحويل المصرفي", text: "استقبال الطلبات مع مراجعة التحويلات المصرفية من لوحة الإدارة." },
  { icon: UserPlus, title: "حسابات العملاء والدعم", text: "تسجيل العملاء، قائمة المفضلة، وتذاكر الدعم." },
];

const JOURNEY: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: UserPlus, title: "إنشاء حساب", text: "تسجيل التاجر وبيانات النشاط الأساسية." },
  { icon: Store, title: "اختيار النشاط التجاري", text: "تحديد نوع النشاط لتجهيز الإعدادات المناسبة له." },
  { icon: Rocket, title: "اختيار باقة الاشتراك", text: "اختيار الباقة بحسب حجم المتجر واحتياجه." },
  { icon: LayoutTemplate, title: "اختيار قالب المتجر", text: "قالب يناسب طبيعة المنتجات وطريقة عرضها." },
  { icon: Palette, title: "تخصيص الشعار والألوان", text: "تطبيق هوية المتجر على الواجهة." },
  { icon: PackagePlus, title: "إضافة المنتجات", text: "إدخال المنتجات وتصنيفاتها وخياراتها." },
  { icon: Truck, title: "إعداد الدفع والتوصيل", text: "تحديد طرق الدفع ومناطق التوصيل." },
  { icon: Globe, title: "نشر المتجر", text: "إطلاق المتجر على نطاقه الخاص." },
];

type TemplateStatus = "reference" | "pilot" | "concept";
const TEMPLATE_STATUS: Record<TemplateStatus, string> = {
  reference: "نشاط مرجعي — قيد الاعتماد",
  pilot: "تجربة مخططة",
  concept: "مفهوم تصميمي",
};

const TEMPLATES: Array<{ icon: LucideIcon; title: string; text: string; status: TemplateStatus }> = [
  { icon: Cpu, title: "الإلكترونيات", text: "مواصفات تفصيلية ومقارنة بين المنتجات.", status: "reference" },
  { icon: Shirt, title: "الأزياء", text: "عرض الألوان والمقاسات بصرياً.", status: "pilot" },
  { icon: Sparkles, title: "العطور ومستحضرات التجميل", text: "صور منتجات بارزة ومجموعات مختارة.", status: "concept" },
  { icon: ShoppingCart, title: "السوبرماركت", text: "تصفح سريع لعدد كبير من الأصناف.", status: "concept" },
  { icon: Sofa, title: "الأثاث والمفروشات", text: "صور واسعة وتفاصيل الأبعاد والخامات.", status: "concept" },
  { icon: Store, title: "التجارة العامة", text: "قالب مرن لتشكيلة منتجات متنوعة.", status: "concept" },
];

const ROADMAP: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: Wand2, title: "معالج إعداد المتجر", text: "خطوات موجهة لإعداد المتجر وفتحه أو إيقافه مؤقتاً." },
  { icon: Rocket, title: "الباقات والاشتراكات", text: "باقات اشتراك واضحة تُدار من داخل المنصة." },
  { icon: Server, title: "التجهيز التلقائي للمتاجر", text: "إنشاء متجر مستقل بقاعدة بياناته تلقائياً بعد التسجيل." },
  { icon: Globe, title: "ربط النطاق الخاص", text: "ربط نطاق التاجر بمتجره مباشرة من المنصة." },
];

/** Plans will be connected to the platform's approved subscription data. */
interface CommercePlan { name: string; summary: string; features: string[]; highlighted?: boolean }
const COMMERCE_PLANS: CommercePlan[] = [];

function CreateStoreButton({ className }: { className?: string }) {
  const action = getCreateStoreAction();
  if (action.kind === "signup") {
    return (
      <a href={action.href} className={cx("ab-button ab-button-primary", className)} rel="noopener">
        {action.label} <ExternalLink size={16} aria-hidden="true" />
      </a>
    );
  }
  return (
    <Link to="/contact" search={{ topic: COMMERCE_CONTACT_TOPIC }} className={cx("ab-button ab-button-primary", className)}>
      {action.label} <ArrowLeft size={16} aria-hidden="true" />
    </Link>
  );
}

function CommercePage() {
  const action = getCreateStoreAction();
  useSeo({
    title: "AlfaBeta Commerce | منصة التجارة الإلكترونية من ألفا بيتا",
    description: "تعرّف على منصة AlfaBeta Commerce لإطلاق المتاجر الإلكترونية وإدارتها، ومسار إعداد المتجر ومراحل تطوير المنصة.",
  });

  return (
    <main className="ab-page ab-commerce-page">
      <section className="ab-software-hero">
        <div className="ab-software-hero-grid" aria-hidden="true" />
        <Container className="ab-software-hero-content">
          <div className="ab-software-hero-copy">
            <p className="ab-page-eyebrow">ALFABETA COMMERCE</p>
            <h1 className="ab-software-hero-title">منصة <bdi className="whitespace-nowrap" dir="ltr">AlfaBeta Commerce</bdi> للتجارة الإلكترونية</h1>
            <p className="ab-page-lead">
              منصة تطورها ألفا بيتا لإطلاق متاجر إلكترونية مستقلة؛ لكل متجر نطاقه وقاعدة بياناته ولوحة إدارته وهويته الخاصة.
            </p>
            <div className="ab-software-hero-actions">
              <a href="#commerce-overview" className="ab-software-hero-link">
                اكتشف المنصة <ArrowLeft size={16} aria-hidden="true" />
              </a>
              <CreateStoreButton />
            </div>
            <p className="ab-software-preview-note">
              <span aria-hidden="true" />
              {action.note}
            </p>
          </div>
          <figure className="ab-software-hero-art">
            <div className="ab-software-hero-orbit" aria-hidden="true" />
            <img
              src="/design-assets/glass-technology/products/alfabeta-commerce.webp"
              alt="تصور زجاجي توضيحي لمنصة التجارة الإلكترونية"
              width="529"
              height="635"
              fetchPriority="high"
            />
            <figcaption>AlfaBeta Commerce · تصوّر بصري</figcaption>
          </figure>
        </Container>
      </section>

      <section id="commerce-overview" className="d06-section" aria-labelledby="commerce-overview-title">
        <Container className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
          <div>
            <p className="d06-kicker">منصة مستقلة</p>
            <h2 id="commerce-overview-title" className="d06-title">متجر مستقل لكل تاجر، من منصة واحدة</h2>
            <p className="d06-lead mt-5">
              يعرض هذا الموقع المنصة ويعرّف بها فقط. يتم تسجيل التجار وإنشاء المتاجر واختيار القوالب والاشتراكات داخل منصة <bdi>AlfaBeta Commerce</bdi> نفسها.
            </p>
            {COMMERCE_PUBLIC_URL && (
              <a href={COMMERCE_PUBLIC_URL} className="d06-text-link mt-7" rel="noopener">
                زيارة موقع المنصة <ExternalLink size={16} aria-hidden="true" />
              </a>
            )}
          </div>
          <div>
            <div className="ab-commerce-status">
              <span className="ab-commerce-badge is-available">متاح في الإصدار الحالي</span>
              <p>يجري إعداد المتاجر حالياً بمساعدة فريق ألفا بيتا.</p>
            </div>
            <ul className="ab-commerce-features">
              {AVAILABLE.map(({ icon: Icon, title, text }) => (
                <li key={title}>
                  <span className="ab-commerce-icon"><Icon size={20} aria-hidden="true" /></span>
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </Container>
      </section>

      <section className="d06-section border-y border-slate-200 bg-card" aria-labelledby="commerce-journey-title">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="d06-kicker">كيف تعمل المنصة؟</p>
              <h2 id="commerce-journey-title" className="d06-title">رحلة إطلاق المتجر كما نطوّرها</h2>
            </div>
            <span className="ab-commerce-badge is-planned">رؤية مستهدفة — قيد التطوير</span>
          </div>
          <p className="d06-lead mt-5">
            هذه هي تجربة الإعداد الذاتي التي نعمل على الوصول إليها. حتى اكتمالها، ينفذ فريق ألفا بيتا هذه الخطوات مع التاجر.
          </p>
          <ol className="ab-commerce-journey mt-10">
            {JOURNEY.map(({ icon: Icon, title, text }, index) => (
              <li key={title}>
                <span className="ab-commerce-step">{String(index + 1).padStart(2, "0")}</span>
                <Icon size={20} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="d06-section" aria-labelledby="commerce-templates-title">
        <Container>
          <p className="d06-kicker">قوالب حسب النشاط</p>
          <h2 id="commerce-templates-title" className="d06-title">قوالب مصممة لطبيعة كل نشاط تجاري</h2>
          <p className="d06-lead mt-5">
            تختلف طريقة عرض المنتجات من نشاط إلى آخر. القوالب التالية تمثل الأنشطة المستهدفة، وحالة كل قالب موضحة عليه؛ ولا يتوفر أي منها للاختيار الذاتي حالياً.
          </p>
          <div className="ab-commerce-templates mt-10">
            {TEMPLATES.map(({ icon: Icon, title, text, status }) => (
              <article key={title} className="ab-commerce-template">
                <div className="ab-commerce-template-art" aria-hidden="true">
                  <span><Icon size={30} /></span>
                  <i /><i /><i />
                </div>
                <div className="p-5">
                  <span className={cx("ab-commerce-badge", status === "reference" ? "is-progress" : "is-planned")}>{TEMPLATE_STATUS[status]}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="d06-section border-y border-slate-200 bg-card" aria-labelledby="commerce-plans-title">
        <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <p className="d06-kicker">الاشتراكات</p>
            <h2 id="commerce-plans-title" className="d06-title">باقات تناسب حجم المتجر</h2>
            <p className="d06-lead mt-5">ستُدار الباقات والاشتراكات من داخل منصة <bdi>AlfaBeta Commerce</bdi>.</p>
          </div>
          {COMMERCE_PLANS.length > 0 ? (
            <div className="ab-commerce-plans">
              {COMMERCE_PLANS.map((plan) => (
                <article key={plan.name} className={cx("ab-commerce-plan", plan.highlighted && "is-highlighted")}>
                  <h3>{plan.name}</h3><p>{plan.summary}</p>
                  <ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
                </article>
              ))}
            </div>
          ) : (
            <div className="ab-commerce-plan-pending">
              <span className="ab-commerce-badge is-planned">تُعلن عند الإطلاق</span>
              <h3>تفاصيل الباقات والأسعار قيد الإعداد</h3>
              <p>لا يتوفر شراء الاشتراكات عبر الإنترنت حالياً. للاستفسار عن إعداد متجر بمساعدة فريقنا، تواصل معنا.</p>
              <Link to="/contact" search={{ topic: COMMERCE_CONTACT_TOPIC }} className="d06-text-link mt-5">
                استفسر عن الإعداد والتكلفة <ArrowLeft size={16} aria-hidden="true" />
              </Link>
            </div>
          )}
        </Container>
      </section>

      <section className="d06-dark" aria-labelledby="commerce-mobile-title">
        <Container className="grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div>
            <p className="d06-kicker-light">WHITE-LABEL MOBILE APPS</p>
            <h2 id="commerce-mobile-title" className="mt-4 text-3xl font-bold leading-tight text-white sm:text-4xl">تطبيق موبايل باسم متجرك وشعاره</h2>
            <p className="mt-6 max-w-xl leading-8 text-slate-300">
              نخطط لتطبيق أساسي قابل للتخصيص يمنح كل متجر ضمن الباقة العليا تطبيقاً مستقلاً يحمل اسمه وهويته.
            </p>
            <span className="ab-commerce-badge is-dark mt-6">رؤية مستقبلية — غير متاحة حالياً</span>
          </div>
          <div className="ab-commerce-phone" aria-hidden="true">
            <div className="ab-commerce-phone-body">
              <span className="ab-commerce-phone-notch" />
              <span className="ab-commerce-phone-logo"><Smartphone size={26} /></span>
              <i /><i /><i />
            </div>
          </div>
        </Container>
      </section>

      <section className="d06-section" aria-labelledby="commerce-roadmap-title">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="d06-kicker">قريباً</p>
              <h2 id="commerce-roadmap-title" className="d06-title">ضمن خطتنا التطويرية</h2>
            </div>
            <span className="ab-commerce-badge is-planned">غير متاح حالياً</span>
          </div>
          <div className="ab-commerce-roadmap mt-10">
            {ROADMAP.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <Icon size={22} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="d06-final-cta">
        <Container className="relative py-16 text-center sm:py-20">
          <h2 className="mx-auto max-w-3xl text-3xl font-bold leading-tight text-white sm:text-4xl">جاهز لإطلاق متجرك الإلكتروني؟</h2>
          <p className="mx-auto mt-5 max-w-2xl leading-8 text-slate-300">{action.note}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <CreateStoreButton />
            {COMMERCE_PUBLIC_URL && (
              <a href={COMMERCE_PUBLIC_URL} className="ab-button ab-commerce-ghost" rel="noopener">
                زيارة موقع المنصة <ExternalLink size={16} aria-hidden="true" />
              </a>
            )}
          </div>
        </Container>
      </section>
    </main>
  );
}
