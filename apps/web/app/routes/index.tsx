import { Suspense, useState } from "react";
import { Await, createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft, Building2, ClipboardCheck, Factory, Headphones,
  HeartPulse, Landmark, Layers3,
  Settings2, Store, Utensils, UsersRound,
} from "lucide-react";
import { getCollection, getSingle, mediaUrl } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { getSoftwareArtwork } from "~/lib/software-artwork";
import { getAuthenticProductScreenshots } from "~/lib/software-media";
import { Container, LinkButton, Reveal, cx } from "~/components/ui";
import type { FaqItem, Industry, Service, SiteSetting, SoftwareProduct, StrapiImage } from "~/lib/types";

interface HomePageContent {
  hero?: { heading_ar?: string; subheading_ar?: string } | null;
  seo_meta?: { meta_title_ar?: string; meta_description_ar?: string } | null;
}

interface HomeProduct extends SoftwareProduct {
  main_image?: StrapiImage | null;
  screenshots?: StrapiImage[] | null;
}

const safeCollection = async <T,>(promise: Promise<{ data: T[] }>): Promise<T[]> => {
  try { return (await promise).data; } catch { return []; }
};

const PRODUCT_PARAMS = {
  "sort[0]": "sort_order:asc", "populate[logo]": "true", "populate[main_image]": "true",
  "populate[screenshots]": "true", "populate[category]": "true",
  "filters[publishedAt][$notNull]": "true", "pagination[pageSize]": "100",
};

async function loadHomeSections() {
  const [products, services, industries, faqs] = await Promise.all([
    safeCollection(getCollection<HomeProduct>("software-products", PRODUCT_PARAMS)),
    safeCollection(getCollection<Service>("services", {
      "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true", "pagination[pageSize]": "20",
    })),
    safeCollection(getCollection<Industry>("industries", {
      "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true", "pagination[pageSize]": "30",
    })),
    safeCollection(getCollection<FaqItem>("faq-items", {
      "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true",
      "filters[is_featured][$eq]": "true", "pagination[pageSize]": "6",
    })),
  ]);
  return { products, services, industries, faqs };
}

export const Route = createFileRoute("/")({
  // Only the two small requests that feed the hero block the first render.
  // Product, service, industry and FAQ sections stream in below the fold.
  loader: async () => {
    const sections = loadHomeSections();
    const [setting, homePages] = await Promise.all([
      getSingle<SiteSetting>("site-setting", { locale: "ar" }).then((response) => response.data).catch(() => null),
      safeCollection(getCollection<HomePageContent>("pages", {
        locale: "ar", "filters[page_type][$eq]": "home", "populate[hero]": "true",
        "populate[seo_meta]": "true", "pagination[pageSize]": "1", "sort[0]": "updatedAt:desc",
      })),
    ]);
    return { setting, home: homePages[0], sections };
  },
  component: HomePage,
});

const INDUSTRY_ICONS = [Store, HeartPulse, Landmark, Building2, Factory, Utensils] as const;
const PROCESS = [
  { title: "التحليل", text: "نستمع إلى طريقة العمل ونحدد العملية التي تحتاج إلى تنظيم." },
  { title: "تحديد النطاق", text: "نربط الاحتياج بالوحدات المناسبة ونوضح نطاق التنفيذ." },
  { title: "التنفيذ والتكامل", text: "نهيئ النظام ونتحقق من انتقال البيانات والعمل بين الأقسام." },
  { title: "التدريب والدعم", text: "نجهز فرق العمل للاستخدام ونستمر في متابعة الاحتياج الفني." },
] as const;

const WHY_POINTS = [
  "تطوير أنظمة أعمال داخل محفظة AlfaBeta",
  "واجهات عربية تناسب فرق العمل المحلية",
  "تخصيص بحسب إجراءات المؤسسة",
  "تدريب ودعم فني ضمن رحلة التنفيذ",
] as const;

function ProductVisual({ product, priority = false }: { product: HomeProduct; priority?: boolean }) {
  const [mediaFailed, setMediaFailed] = useState(false);
  const [artworkFailed, setArtworkFailed] = useState(false);
  const image = product.main_image ?? getAuthenticProductScreenshots(product.slug, product.screenshots)[0] ?? null;
  const imageSrc = image ? mediaUrl(image.url) : null;
  const artwork = getSoftwareArtwork(product.slug);
  if (image && imageSrc && !mediaFailed) {
    return (
      <div className="d06-product-visual">
        <img src={imageSrc} alt={image.alternativeText || `واجهة ${product.name_ar}`}
          width={image.width} height={image.height} loading={priority ? "eager" : "lazy"}
          onError={() => setMediaFailed(true)} />
      </div>
    );
  }
  if (artwork && !artworkFailed) {
    return (
      <div className="d06-product-visual is-concept-art">
        <img src={artwork.src} srcSet={artwork.srcSet} sizes="(min-width: 640px) 24rem, 60vw"
          alt={artwork.alt} width={artwork.width} height={artwork.height}
          loading={priority ? "eager" : "lazy"} decoding="async"
          onError={() => setArtworkFailed(true)} />
        <span className="d06-product-art-label">تصوّر بصري توضيحي</span>
      </div>
    );
  }
  return (
    <div className="d06-product-placeholder" role="img" aria-label={`صورة النظام غير متوفرة لـ ${product.name_ar}`}>
      <Layers3 size={34} aria-hidden="true" />
      <span>الصورة التوضيحية غير متاحة حالياً</span>
    </div>
  );
}

function ProductShowcase({ products }: { products: HomeProduct[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  if (products.length === 0) return null;
  const visible = products.slice(0, 6);
  const active = visible[Math.min(activeIndex, visible.length - 1)];
  const move = (nextIndex: number) => setActiveIndex((nextIndex + visible.length) % visible.length);
  return (
    <section className="d06-section bg-surface" aria-labelledby="software-showcase-title">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr] lg:items-end">
          <div><p className="d06-kicker">محفظة البرمجيات</p><h2 id="software-showcase-title" className="d06-title">اختر العملية التي تريد تنظيمها</h2></div>
          <p className="d06-lead lg:justify-self-end">يعرض كل نظام مسار عمل مختلفاً. اختر المنتج للاطلاع على تعريفه ثم انتقل إلى صفحته التفصيلية.</p>
        </div>
        <div className="mt-10 grid overflow-hidden rounded-[var(--radius-lg)] border border-slate-200 bg-card shadow-[var(--shadow-soft)] lg:grid-cols-[19rem_1fr]">
          <div role="tablist" aria-label="أنظمة ألفا بيتا" className="border-b border-slate-200 bg-card p-3 lg:border-b-0 lg:border-e"
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowLeft") move(activeIndex + 1);
              if (event.key === "ArrowUp" || event.key === "ArrowRight") move(activeIndex - 1);
              if (event.key === "Home") setActiveIndex(0);
              if (event.key === "End") setActiveIndex(visible.length - 1);
            }}>
            {visible.map((product, index) => (
              <button key={product.id} type="button" role="tab" id={`product-tab-${product.id}`}
                aria-selected={index === activeIndex} aria-controls="product-showcase-panel"
                tabIndex={index === activeIndex ? 0 : -1} onClick={() => setActiveIndex(index)}
                className={cx("d06-product-tab", index === activeIndex && "is-active")}>
                <span>{String(index + 1).padStart(2, "0")}</span><b>{product.name_ar}</b>
              </button>
            ))}
          </div>
          <div id="product-showcase-panel" role="tabpanel" aria-labelledby={`product-tab-${active.id}`}
            className="grid min-w-0 lg:grid-cols-[1fr_1.08fr]">
            <div className="flex flex-col justify-center p-7 sm:p-10">
              <p className="d06-kicker">{active.category?.name_ar ?? "نظام برمجي"}</p>
              <h3 className="mt-3 text-2xl font-bold leading-tight text-slate-900">{active.name_ar}</h3>
              {active.short_description_ar && <p className="mt-4 leading-8 text-slate-600">{active.short_description_ar}</p>}
              <Link to="/software/$slug" params={{ slug: active.slug }} className="d06-text-link mt-7">استعرض النظام <ArrowLeft size={17} aria-hidden="true" /></Link>
            </div>
            <ProductVisual key={active.id} product={active} />
          </div>
        </div>
      </Container>
    </section>
  );
}

function HomePage() {
  const { setting, home, sections } = Route.useLoaderData();
  useSeo({
    title: home?.seo_meta?.meta_title_ar || `${setting?.site_name_ar ?? "ألفا بيتا"} | أنظمة برمجية للمؤسسات`,
    description: home?.seo_meta?.meta_description_ar || setting?.tagline_ar || "شركة ليبية متخصصة في تطوير الأنظمة البرمجية للمؤسسات",
  });
  return (
    <main id="main-content" tabIndex={-1}>
      <section className="d06-hero">
        <div className="d06-hero-grid" aria-hidden="true" />
        <Container className="d06-home-hero-layout relative grid items-center gap-4 py-6 sm:gap-10 sm:py-12 lg:grid-cols-[1fr_0.78fr] lg:gap-16 lg:py-16">
          <div className="d06-home-hero-copy">
            <p className="d06-kicker"><span /> حلول برمجية للمؤسسات الليبية</p>
            <h1 className="d06-hero-title">{home?.hero?.heading_ar || setting?.tagline_ar || "أنظمة برمجية تنظّم عمل مؤسستك"}</h1>
            <p className="d06-home-hero-lead">{home?.hero?.subheading_ar || "أنظمة للتجارة والمخازن والمطاعم والتأمين والإدارة الطبية، مع خدمات التطوير والتخصيص والتدريب والدعم الفني."}</p>
            <div className="d06-home-hero-actions">
              <LinkButton to="/contact" variant="primary" size="lg" className="d06-primary-action d06-home-contact">تواصل مع فريقنا <ArrowLeft size={17} aria-hidden="true" /></LinkButton>
              <Link to="/software" className="d06-home-software">استعرض الأنظمة <ArrowLeft size={16} aria-hidden="true" /></Link>
            </div>
          </div>
          <div className="d06-home-hero-symbol" aria-hidden="true">
            <span className="d06-home-hero-ring d06-home-hero-ring-outer" />
            <span className="d06-home-hero-ring d06-home-hero-ring-inner" />
            <img
              src="/brand/alfabeta-symbol-192.webp"
              srcSet="/brand/alfabeta-symbol-192.webp 192w, /brand/alfabeta-symbol-320.webp 320w, /brand/alfabeta-symbol-600.webp 600w"
              sizes="(min-width: 640px) 18rem, 5.25rem"
              alt=""
              width="600"
              height="623"
              fetchPriority="high"
            />
          </div>
        </Container>
      </section>

      <section className="border-y border-slate-200 bg-card py-5">
        <Container className="flex flex-wrap items-center justify-between gap-4 text-sm text-slate-500">
          <p className="font-semibold text-slate-800">أنظمة أعمال مترابطة حول احتياج مؤسستك</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2" aria-label="مجالات الحلول"><span>التجارة والمخازن</span><span>المطاعم والمقاهي</span><span>التأمين</span><span>الإدارة الطبية</span></div>
        </Container>
      </section>

      <section className="d06-section" aria-labelledby="company-intro-title">
        <Container className="grid gap-12 lg:grid-cols-[0.86fr_1.14fr] lg:items-center">
          <Reveal className="d06-editorial-mark"><span>ALFABETA</span><div className="d06-editorial-lines" aria-hidden="true"><i /><i /><i /><i /></div></Reveal>
          <div>
            <p className="d06-kicker">عن ألفا بيتا</p><h2 id="company-intro-title" className="d06-title">برمجيات تبدأ من طريقة عمل المؤسسة</h2>
            <p className="d06-lead mt-6">تطوّر ألفا بيتا أنظمة للمؤسسات في ليبيا، وتقدم خدمات التطوير والتخصيص والتدريب والدعم الفني. يبدأ الحوار من العملية التي ينفذها فريقك والنتيجة التي يحتاج إليها.</p>
            <div className="mt-8 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {WHY_POINTS.map((point, index) => <div key={point} className="d06-feature-line"><span>{String(index + 1).padStart(2, "0")}</span><p>{point}</p></div>)}
            </div>
            <Link to="/about" className="d06-text-link mt-8">تعرف على الشركة <ArrowLeft size={17} /></Link>
          </div>
        </Container>
      </section>

      <Suspense fallback={<div className="d06-section-placeholder" aria-hidden="true" />}>
      <Await promise={sections}>{({ products, services, industries }) => {
        const featured = products.filter((product) => product.is_featured).slice(0, 3);
        const featuredProducts = featured.length > 0 ? featured : products.slice(0, 3);
        return (<>
      <ProductShowcase products={products} />

      {featuredProducts.length > 0 && (
        <section className="d06-section" aria-labelledby="featured-products-title">
          <Container>
            <p className="d06-kicker">أنظمة مختارة</p><h2 id="featured-products-title" className="d06-title">كل منتج له مسار عمله وصفحته المستقلة</h2>
            <div className="mt-12 space-y-8">
              {featuredProducts.map((product, index) => (
                <Reveal key={product.id} className={cx("d06-featured-product", index % 2 === 1 && "is-reversed")}>
                  <div className="p-7 sm:p-10">
                    <span className="d06-index">{String(index + 1).padStart(2, "0")}</span>
                    <p className="mt-8 text-sm font-semibold text-primary-600">{product.category?.name_ar ?? "منظومة أعمال"}</p>
                    <h3 className="mt-3 text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">{product.name_ar}</h3>
                    {product.short_description_ar && <p className="mt-5 max-w-xl leading-8 text-slate-600">{product.short_description_ar}</p>}
                    <Link to="/software/$slug" params={{ slug: product.slug }} className="d06-text-link mt-7">صفحة المنتج <ArrowLeft size={17} /></Link>
                  </div>
                  <ProductVisual product={product} />
                </Reveal>
              ))}
            </div>
          </Container>
        </section>
      )}

      {services.length > 0 && (
        <section className="d06-section border-y border-slate-200 bg-card" aria-labelledby="services-title">
          <Container><div className="grid gap-8 lg:grid-cols-[0.7fr_1.3fr]">
            <div><p className="d06-kicker">الخدمات التقنية</p><h2 id="services-title" className="d06-title">من تحديد الاحتياج إلى التشغيل</h2><Link to="/services" className="d06-text-link mt-7">جميع الخدمات <ArrowLeft size={17} /></Link></div>
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {services.slice(0, 6).map((service, index) => <div key={service.id} className="d06-service-row"><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{service.name_ar}</h3>{service.description_ar && <p>{service.description_ar}</p>}</div><ArrowLeft size={18} aria-hidden="true" /></div>)}
            </div>
          </div></Container>
        </section>
      )}

      {industries.length > 0 && (
        <section className="d06-section" aria-labelledby="industries-title"><Container>
          <div className="flex flex-wrap items-end justify-between gap-6"><div><p className="d06-kicker">القطاعات والأنشطة</p><h2 id="industries-title" className="d06-title">ابدأ من طبيعة عملك</h2></div><Link to="/industries" className="d06-text-link">استعرض القطاعات <ArrowLeft size={17} /></Link></div>
          <div className="d06-industry-grid mt-10">
            {industries.slice(0, 8).map((industry, index) => { const Icon = INDUSTRY_ICONS[index % INDUSTRY_ICONS.length]; return <Link key={industry.id} to="/industries" className="d06-industry-item"><span><Icon size={22} aria-hidden="true" /></span><div><h3>{industry.name_ar}</h3>{industry.description_ar && <p>{industry.description_ar}</p>}</div><ArrowLeft size={17} aria-hidden="true" /></Link>; })}
          </div>
        </Container></section>
      )}
      </>);
      }}</Await></Suspense>

      <section className="d06-dark" aria-labelledby="why-title"><Container className="grid gap-12 py-16 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:py-24">
        <div><p className="d06-kicker-light">لماذا ألفا بيتا</p><h2 id="why-title" className="mt-4 text-3xl font-bold leading-tight text-white sm:text-4xl">تقنية تفهم ما يحدث داخل المؤسسة</h2><p className="mt-6 max-w-xl leading-8 text-slate-300">نربط بين النظام وطريقة استخدامه داخل الأقسام، من تحليل الاحتياج إلى تدريب الفريق ومتابعة التشغيل.</p></div>
        <div className="d06-dark-list">
          {[[Layers3, "محفظة متعددة المنتجات", "أنظمة مستقلة للتجارة والمطاعم والتأمين والإدارة."], [Settings2, "مرونة في التخصيص", "مراجعة الحقول والتقارير ومسار العمل بحسب النظام المستخدم."], [UsersRound, "تدريب فرق العمل", "تركيز التدريب على المهام التي ينفذها الموظفون فعلياً."], [Headphones, "دعم فني مستمر", "متابعة البلاغ بحسب اسم النظام والخطوة التي توقف عندها العمل."]].map(([Icon, title, text]) => { const ItemIcon = Icon as typeof Layers3; return <div key={String(title)}><ItemIcon size={22} /><div><h3>{String(title)}</h3><p>{String(text)}</p></div></div>; })}
        </div>
      </Container></section>

      <section className="d06-section" aria-labelledby="process-title"><Container>
        <p className="d06-kicker">منهجية التنفيذ والدعم</p><h2 id="process-title" className="d06-title">مسار واضح من الفكرة إلى الاستخدام</h2>
        <ol className="d06-process mt-12">{PROCESS.map((step, index) => <li key={step.title}><span>{String(index + 1).padStart(2, "0")}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
      </Container></section>

      <section className="d06-commerce" aria-labelledby="commerce-title"><Container className="grid items-center gap-10 py-14 sm:py-16 lg:grid-cols-[1fr_0.82fr]">
        <div><p className="d06-kicker-light">ALFABETA COMMERCE</p><h2 id="commerce-title" className="mt-4 text-3xl font-bold leading-tight text-white sm:text-4xl">منصة التجارة الإلكترونية ضمن منظومة AlfaBeta</h2><p className="mt-5 max-w-2xl leading-8 text-slate-300">منصة مستقلة تطورها ألفا بيتا لإطلاق المتاجر الإلكترونية وإدارتها على نطاقها الخاص. تعرّف على فكرتها ومسار إطلاق المتجر ومراحل تطويرها.</p>
          <Link to="/commerce" className="d06-commerce-link mt-7">تعرّف على منصة AlfaBeta Commerce <ArrowLeft size={17} aria-hidden="true" /></Link>
        </div>
        <div className="d06-commerce-art"><img src="/design-assets/glass-technology/products/alfabeta-commerce.webp" alt="" width="529" height="635" loading="lazy" decoding="async" /><span className="d06-product-art-label">تصوّر بصري توضيحي</span></div>
      </Container></section>

      <section className="d06-section" aria-labelledby="faq-title"><Container className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr]">
        <div><p className="d06-kicker">الأسئلة الشائعة</p><h2 id="faq-title" className="d06-title">قبل اختيار النظام</h2><p className="d06-lead mt-5">ابدأ بالسؤال عن العملية التي تريد متابعتها، ثم شاهدها في عرض يناسب نشاط مؤسستك.</p><Link to="/faq" className="d06-text-link mt-7">كل الأسئلة <ArrowLeft size={17} /></Link></div>
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          <Suspense fallback={null}><Await promise={sections}>{({ faqs }) => (<>
          {(faqs.length > 0 ? faqs.slice(0, 5) : [
            { id: -1, question_ar: "كيف أختار النظام المناسب؟", answer_ar: "صف لفريق ألفا بيتا عملية واحدة من عملك، وحدد الموظفين المشاركين والنتيجة التي تحتاج إلى متابعتها." },
            { id: -2, question_ar: "هل يمكن تخصيص النظام؟", answer_ar: "يمكن مناقشة الحقول والتقارير والتعديلات المطلوبة، وتُحدد إمكانية التنفيذ بحسب النظام ونطاق العمل." },
            { id: -3, question_ar: "كيف أطلب عرضاً توضيحياً؟", answer_ar: "اختر النظام وحدد العملية التي تريد مشاهدتها، وسيُبنى العرض حول نشاط مؤسستك." },
          ]).map((faq) => <details key={faq.id} className="d06-faq"><summary>{faq.question_ar}<span aria-hidden="true">+</span></summary>{faq.answer_ar && <p>{faq.answer_ar}</p>}</details>)}
          </>)}</Await></Suspense>
        </div>
      </Container></section>

      <section className="d06-final-cta"><Container className="relative py-16 text-center sm:py-20">
        <ClipboardCheck className="mx-auto text-cyan-300" size={34} aria-hidden="true" /><h2 className="mx-auto mt-5 max-w-3xl text-3xl font-bold leading-tight text-white sm:text-4xl">شاهد كيف يعمل النظام في سيناريو من مؤسستك</h2><p className="mx-auto mt-5 max-w-2xl leading-8 text-slate-300">اختر البرنامج، واذكر العملية التي تريد متابعتها، وسيتواصل معك فريق ألفا بيتا لترتيب العرض.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3"><LinkButton to="/request-demo" variant="white" size="lg">اطلب عرضاً توضيحياً</LinkButton><LinkButton to="/contact" variant="ghostDark" size="lg">تواصل معنا</LinkButton></div>
      </Container></section>
    </main>
  );
}
