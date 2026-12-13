import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { getCollection } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { Badge, Card, Container, CorporatePageHero, EmptyState, LinkButton } from "~/components/ui";
import type { Service } from "~/lib/types";

const SERVICE_NEEDS = [
  {
    id: "commerce",
    label: "المبيعات والمخزون",
    product: "الركيزة للتجارة والمخازن",
    summary: "المبيعات والمشتريات والمخزون",
    slug: "rakiza-erp-system",
    steps: [
      { title: "سجّل العمليات", description: "ابدأ بالمبيعات أو المشتريات التي تريد متابعتها." },
      { title: "راجع المخزون", description: "استعرض احتياج المخزون المرتبط بنشاطك." },
      { title: "ناقش طريقة البدء", description: "حدد مع الفريق نطاق الإعداد والتدريب." },
    ],
  },
  {
    id: "restaurant",
    label: "المطاعم والمقاهي",
    product: "POSFlow",
    summary: "إدارة المطاعم والمقاهي",
    slug: "posflow",
    steps: [
      { title: "حدد طبيعة النشاط", description: "اختر احتياج المطعم أو المقهى الذي تريد تنظيمه." },
      { title: "استعرض POSFlow", description: "راجع وظائف إدارة المطاعم والمقاهي في عرض مخصص." },
      { title: "ناقش التشغيل", description: "اتفق مع الفريق على طريقة البدء المناسبة لنشاطك." },
    ],
  },
  {
    id: "insurance",
    label: "التأمين",
    product: "إدارة التأمين",
    summary: "الوثائق والمطالبات",
    slug: "insurance-management-system",
    steps: [
      { title: "ابدأ بالوثائق", description: "حدد إجراءات الوثائق التي تريد تنظيمها." },
      { title: "راجع المطالبات", description: "استعرض المسار المناسب لمتابعة المطالبات." },
      { title: "ناقش التطبيق", description: "راجع نطاق الاستخدام والتدريب مع الفريق." },
    ],
  },
  {
    id: "healthcare",
    label: "الإدارة الطبية",
    product: "الإدارة الطبية",
    summary: "المواعيد والملفات والفوترة",
    slug: "medical-management-system",
    steps: [
      { title: "نظّم المواعيد والملفات", description: "ابدأ بما يحتاج فريقك إلى متابعته." },
      { title: "راجع الفوترة", description: "استعرض موضعها ضمن سير العمل المقترح." },
      { title: "خطط لبدء الاستخدام", description: "ناقش الإعداد والتدريب المناسب للمؤسسة." },
    ],
  },
] as const;

export const Route = createFileRoute("/services")({
  loader: async () => {
    try {
      const res = await getCollection<Service>("services", {
        "sort[0]": "sort_order:asc",
        "filters[publishedAt][$notNull]": "true",
      });
      return { services: res.data };
    } catch {
      return { services: [] };
    }
  },
  component: ServicesPage,
});

function ServiceNeedsGuide() {
  const [selected, setSelected] = useState<(typeof SERVICE_NEEDS)[number]>(SERVICE_NEEDS[0]);

  return (
    <section className="ab-needs-guide" aria-labelledby="needs-guide-title">
      <div className="ab-needs-heading">
        <div>
          <p className="ab-section-eyebrow">استكشف الحلول</p>
          <h2 id="needs-guide-title">ما الذي تريد تنظيمه في عملك؟</h2>
          <p>اختر أقرب احتياج، وشاهد النظام المرتبط به.</p>
        </div>
        <span className="ab-preview-label">معاينة تفاعلية</span>
      </div>

      <div className="ab-needs-layout">
        <div className="ab-need-options" role="group" aria-label="اختر احتياجك">
          {SERVICE_NEEDS.map((need, index) => (
            <button
              key={need.id}
              type="button"
              className="ab-need-option"
              aria-pressed={selected.id === need.id}
              onClick={() => setSelected(need)}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              <b>{need.label}</b>
            </button>
          ))}
        </div>

        <div className="ab-suggested-solution" aria-live="polite">
          <p className="ab-section-eyebrow">الحل المقترح</p>
          <h3>{selected.product}</h3>
          <p className="ab-solution-summary">{selected.summary}</p>

          <h4>مثال من ثلاث خطوات على استخدامه</h4>
          <ol className="ab-guide-steps">
            {selected.steps.map((step, index) => (
              <li key={step.title}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div><b>{step.title}</b><p>{step.description}</p></div>
              </li>
            ))}
          </ol>
          <p className="ab-guide-note">
            هذا مثال تصوري لمسار العمل؛ وتُراجع التفاصيل النهائية بحسب النظام ونطاقه.
          </p>
          <Link
            to="/request-demo"
            search={{ product: selected.slug }}
            className="ab-button ab-button-primary ab-guide-action"
          >
            اطلب عرضًا لهذا الحل <ArrowLeft size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function ServicesPage() {
  const { services } = Route.useLoaderData();

  useSeo({
    title:       "خدماتنا | ألفا بيتا",
    description: "تطوير برمجيات مخصصة، تحول رقمي، دعم فني، وتدريب — خدمات ألفا بيتا",
  });

  return (
    <main className="ab-page">
      <CorporatePageHero
        eyebrow="OUR SERVICES"
        title="خدماتنا"
        description="من التطوير المخصص إلى التدريب والدعم المستمر — نرافقك في كل مرحلة من رحلتك الرقمية"
      />

      <Container className="space-y-12 py-10 sm:py-14">
        <ServiceNeedsGuide />

        {services.length === 0 ? (
          <EmptyState message="لا توجد خدمات منشورة حالياً" />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {services.map((service) => (
              <Card key={service.id} className="ab-card p-6 sm:p-7">
                <div className="flex items-start justify-between gap-3">
                  <CheckCircle2 size={23} className="ab-service-check" />
                  {service.is_featured && <Badge tone="primary" className="ab-service-badge">خدمة رئيسية</Badge>}
                </div>
                <h2 className="mt-3 text-xl font-bold">{service.name_ar}</h2>
                {service.name_en && (
                  <p dir="ltr" className="mt-0.5 text-start text-xs text-slate-500">{service.name_en}</p>
                )}
                {service.description_ar && (
                  <p className="mt-3 leading-loose text-slate-600">{service.description_ar}</p>
                )}
              </Card>
            ))}
          </div>
        )}

        <div className="ab-service-cta">
          <h2 className="text-2xl font-bold">عندك مشروع في بالك؟</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm">
            احكِ لنا عن فكرتك وسنقترح عليك المسار التقني الأنسب وخطة تنفيذ واضحة.
          </p>
          <LinkButton to="/contact" variant="white" className="ab-button ab-button-light mt-6">تواصل معنا</LinkButton>
        </div>
      </Container>
    </main>
  );
}
