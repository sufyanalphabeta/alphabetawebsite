import { useEditorial } from "~/lib/editorial";
import { EditorialHeroMedia } from "~/components/EditorialContent";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Building2, Factory, HeartPulse, Landmark, Layers3, Store, Utensils } from "lucide-react";
import { getCollection, mediaUrl } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { getAuthenticProductScreenshots } from "~/lib/software-media";
import { Container, LinkButton, Reveal, cx } from "~/components/ui";
import type { FaqItem, Industry, Service, SoftwareProduct, StrapiImage } from "~/lib/types";

interface HomeProduct extends SoftwareProduct {
  main_image?: StrapiImage | null;
  screenshots?: StrapiImage[] | null;
}

const collectionData = async <T,>(promise: Promise<{ data: T[] }>): Promise<T[]> => {
  return (await promise).data;
};

const PRODUCT_PARAMS = {
  "sort[0]": "sort_order:asc", "populate[logo]": "true", "populate[main_image]": "true",
  "populate[screenshots]": "true", "populate[category]": "true",
  "filters[publishedAt][$notNull]": "true", "pagination[pageSize]": "100",
};

async function loadHomeSections() {
  const [products, services, industries, faqs] = await Promise.all([
    collectionData(getCollection<HomeProduct>("software-products", PRODUCT_PARAMS)),
    collectionData(getCollection<Service>("services", {
      "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true", "pagination[pageSize]": "20",
    })),
    collectionData(getCollection<Industry>("industries", {
      "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true", "pagination[pageSize]": "30",
    })),
    collectionData(getCollection<FaqItem>("faq-items", {
      "sort[0]": "sort_order:asc", "filters[publishedAt][$notNull]": "true",
      "filters[is_featured][$eq]": "true", "pagination[pageSize]": "6",
    })),
  ]);
  return { products, services, industries, faqs };
}

export const Route = createFileRoute("/")({
  loader: loadHomeSections,
  component: HomePage,
});

const INDUSTRY_ICONS = [Store, HeartPulse, Landmark, Building2, Factory, Utensils] as const;
function ProductVisual({ product, priority = false }: { product: HomeProduct; priority?: boolean }) {
  const [mediaFailed, setMediaFailed] = useState(false);
  const image = product.main_image ?? getAuthenticProductScreenshots(product.slug, product.screenshots)[0] ?? null;
  const imageSrc = image ? mediaUrl(image.url) : null;
  if (image && imageSrc && !mediaFailed) {
    return (
      <div className="d06-product-visual">
        <img src={imageSrc} alt={image.alternativeText || `واجهة ${product.name_ar}`}
          width={image.width} height={image.height} loading={priority ? "eager" : "lazy"}
          onError={() => setMediaFailed(true)} />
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
          <div><p className="d06-kicker">محفظة البرمجيات</p><h2 id="software-showcase-title" className="d06-title">البرمجيات</h2></div>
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
  const { products, services, industries, faqs } = Route.useLoaderData();
  const featuredProducts = products.filter((product) => product.is_featured).slice(0, 3);
  const { page: home, setting } = useEditorial();
  useSeo({
    title: home?.seo_meta?.meta_title_ar || setting?.site_name_ar || "ألفا بيتا",
    description: home?.seo_meta?.meta_description_ar || setting?.tagline_ar,
  });
  return (
    <main id="main-content" tabIndex={-1}>
      <section className="d06-hero">
        <div className="d06-hero-grid" aria-hidden="true" />
        <Container className="d06-home-hero-layout relative grid items-center gap-4 py-6 sm:gap-10 sm:py-12 lg:grid-cols-[1fr_0.78fr] lg:gap-16 lg:py-16">
          <div className="d06-home-hero-copy">
            <h1 className="d06-hero-title">{home?.hero?.heading_ar || setting?.tagline_ar || setting?.site_name_ar || "ألفا بيتا"}</h1>
            {home?.hero?.subheading_ar && <p className="d06-home-hero-lead">{home.hero.subheading_ar}</p>}
            <EditorialHeroMedia hero={home?.hero} />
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

      <ProductShowcase products={products} />

      {featuredProducts.length > 0 && (
        <section className="d06-section" aria-labelledby="featured-products-title">
          <Container>
            <p className="d06-kicker">أنظمة مختارة</p><h2 id="featured-products-title" className="d06-title">الأنظمة المميزة</h2>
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
            <div><p className="d06-kicker">الخدمات التقنية</p><h2 id="services-title" className="d06-title">الخدمات</h2><Link to="/services" className="d06-text-link mt-7">جميع الخدمات <ArrowLeft size={17} /></Link></div>
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {services.slice(0, 6).map((service, index) => <div key={service.id} className="d06-service-row"><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{service.name_ar}</h3>{service.description_ar && <p>{service.description_ar}</p>}</div><ArrowLeft size={18} aria-hidden="true" /></div>)}
            </div>
          </div></Container>
        </section>
      )}

      {industries.length > 0 && (
        <section className="d06-section" aria-labelledby="industries-title"><Container>
          <div className="flex flex-wrap items-end justify-between gap-6"><div><p className="d06-kicker">القطاعات والأنشطة</p><h2 id="industries-title" className="d06-title">القطاعات</h2></div><Link to="/industries" className="d06-text-link">استعرض القطاعات <ArrowLeft size={17} /></Link></div>
          <div className="d06-industry-grid mt-10">
            {industries.slice(0, 8).map((industry, index) => { const Icon = INDUSTRY_ICONS[index % INDUSTRY_ICONS.length]; return <Link key={industry.id} to="/industries" className="d06-industry-item"><span><Icon size={22} aria-hidden="true" /></span><div><h3>{industry.name_ar}</h3>{industry.description_ar && <p>{industry.description_ar}</p>}</div><ArrowLeft size={17} aria-hidden="true" /></Link>; })}
          </div>
        </Container></section>
      )}
      {faqs.some((faq) => faq.answer_ar) && (
          <section className="d06-section">
            <Container className="grid gap-10 lg:grid-cols-[0.72fr_1.28fr]">
              <div><h2 className="d06-title">الأسئلة الشائعة</h2><Link to="/faq">كل الأسئلة</Link></div>
              <div className="divide-y divide-slate-200">
                {faqs.filter((faq) => faq.answer_ar).slice(0, 5).map((faq) => (
                  <details key={faq.id} className="d06-faq"><summary>{faq.question_ar}</summary><p>{faq.answer_ar}</p></details>
                ))}
              </div>
            </Container>
          </section>
      )}
    </main>
  );
}
