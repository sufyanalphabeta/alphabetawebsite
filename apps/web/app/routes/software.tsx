import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MonitorCheck } from "lucide-react";
import { getCollection, mediaUrl } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { getSoftwareArtwork } from "~/lib/software-artwork";
import { Badge, Card, Container, cx, EmptyState, LinkButton } from "~/components/ui";
import type { SoftwareProduct } from "~/lib/types";

export const Route = createFileRoute("/software")({
  loader: async () => {
    try {
      const res = await getCollection<SoftwareProduct>("software-products", {
        "sort[0]":    "sort_order:asc",
        "populate[logo]": "true",
        "populate[category]": "true",
        "filters[publishedAt][$notNull]": "true",
        "pagination[pageSize]": "50",
      });
      return { products: res.data, failed: false };
    } catch {
      return { products: [], failed: true };
    }
  },
  component: SoftwarePage,
});

function ProductCard({ product }: { product: SoftwareProduct }) {
  const artwork = getSoftwareArtwork(product.slug);

  return (
    <Link to="/software/$slug" params={{ slug: product.slug }} className="ab-software-card-link group">
      <Card className={cx("ab-software-card", product.is_featured && "is-featured")}>
        {artwork && (
          <div className="ab-software-card-art">
            <div className="ab-software-card-grid" aria-hidden="true" />
            <img src={artwork.src} srcSet={artwork.srcSet}
              sizes="(min-width: 1024px) 13rem, (min-width: 640px) 28vw, 55vw"
              alt={artwork.alt} width={artwork.width} height={artwork.height}
              loading="lazy" decoding="async" />
            <span>تصوّر بصري</span>
          </div>
        )}

        <div className="ab-software-card-content">
          <div className="flex items-start gap-3">
            <span className="ab-software-logo">
              {product.logo ? (
                <img src={mediaUrl(product.logo.url) ?? ""} alt="" className="h-full w-full object-contain p-1" />
              ) : (
                <MonitorCheck size={21} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold leading-snug text-primary-900">{product.name_ar}</h2>
              {product.name_en && (
                <p dir="ltr" className="truncate text-start text-xs text-slate-500">{product.name_en}</p>
              )}
            </div>
            {product.is_featured && <Badge tone="accent" className="shrink-0">مميز</Badge>}
          </div>

          {product.short_description_ar && (
            <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-500">{product.short_description_ar}</p>
          )}

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            {product.category ? <Badge tone="primary">{product.category.name_ar}</Badge> : <span />}
            <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-royal-500 transition-transform group-hover:-translate-x-1">
              عرض التفاصيل <ArrowLeft size={15} />
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}

function SoftwarePage() {
  const { products, failed } = Route.useLoaderData();
  const [category, setCategory] = useState("");

  useSeo({
    title:       "منظومة البرمجيات | ألفا بيتا",
    description: "استعرض أنظمة ألفا بيتا المتكاملة: التأمين، الطبي، ERP، الموارد البشرية والمزيد",
  });

  const categories = useMemo(
    () => [...new Map(products.filter((p) => p.category).map((p) => [p.category!.slug, p.category!])).values()],
    [products],
  );
  const filtered = category ? products.filter((p) => p.category?.slug === category) : products;

  return (
    <main className="ab-page">
      <section className="ab-software-hero">
        <div className="ab-software-hero-grid" aria-hidden="true" />
        <Container className="ab-software-hero-content">
          <div className="ab-software-hero-copy">
            <p className="ab-page-eyebrow">SOFTWARE PORTFOLIO</p>
            <h1 className="ab-software-hero-title">منظومة البرمجيات</h1>
            <p className="ab-page-lead">
              أنظمة مؤسسية متكاملة، عربية أولاً، قابلة للتخصيص — صممت لتدير أعمالك من طرف إلى طرف.
            </p>
            <div className="ab-software-hero-actions">
              <Link to="/contact" className="ab-button ab-button-primary">تواصل مع فريقنا</Link>
              <a href="#software-products" className="ab-software-hero-link">
                استكشف الأنظمة <ArrowLeft size={16} aria-hidden="true" />
              </a>
            </div>
            <p className="ab-software-preview-note">
              <span aria-hidden="true" />
              الرسومات تصورات بصرية وليست لقطات فعلية للأنظمة.
            </p>
          </div>
          <figure className="ab-software-hero-art">
            <div className="ab-software-hero-orbit" aria-hidden="true" />
            <img
              src="/design-assets/glass-technology/products/software-development.webp"
              srcSet="/design-assets/glass-technology/products/software-development-320.webp 320w, /design-assets/glass-technology/products/software-development.webp 428w"
              sizes="(min-width: 1024px) 24rem, 90vw"
              alt="تصور زجاجي توضيحي لتطوير البرمجيات"
              width="428"
              height="604"
              fetchPriority="high"
            />
            <figcaption>تطوير البرمجيات · تصوّر بصري</figcaption>
          </figure>
        </Container>
      </section>

      <section id="software-products" className="scroll-mt-24">
        <Container className="py-12">
        <div className="ab-software-list-heading">
          <div>
            <p className="ab-section-eyebrow">PRODUCTS &amp; SOLUTIONS</p>
            <h2>حلول برمجية لمجالات عمل مختلفة</h2>
          </div>
          <p>استكشف الأنظمة، ثم افتح صفحة أي منتج لمعرفة تفاصيله ومكوّناته.</p>
        </div>
        {/* Category filter bar */}
        {categories.length > 0 && (
          <div className="ab-software-filters" role="group" aria-label="تصفية الأنظمة حسب الفئة">
            <button
              type="button"
              onClick={() => setCategory("")}
              aria-pressed={category === ""}
              className={cx(
                "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                category === ""
                  ? "border-primary-700 bg-primary-solid text-white"
                  : "border-slate-200 bg-card text-slate-600 hover:border-primary-300",
              )}
            >
              الكل
            </button>
            {categories.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => setCategory(c.slug)}
                aria-pressed={category === c.slug}
                className={cx(
                  "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  category === c.slug
                    ? "border-primary-700 bg-primary-solid text-white"
                    : "border-slate-200 bg-card text-slate-600 hover:border-primary-300",
                )}
              >
                {c.name_ar}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState message={failed ? "تعذّر تحميل دليل الأنظمة. أعد تحميل الصفحة للمحاولة مرة أخرى." : "لا توجد أنظمة مطابقة"} />
        ) : (
          <div className="ab-software-product-grid">
            {filtered.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        )}

        {/* CTA */}
        <div className="mt-14 rounded-2xl bg-cta px-8 py-10 text-center text-white">
          <h2 className="text-2xl font-bold">لم تجد ما يناسب احتياجك بالضبط؟</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-heroink-100/80">
            نطوّر حلولاً مخصصة بالكامل — أخبرنا عن متطلباتك وسنقترح المسار الأنسب.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <LinkButton to="/request-demo" variant="accent">اطلب عرضاً توضيحياً</LinkButton>
            <LinkButton to="/contact" variant="ghostDark">تواصل معنا</LinkButton>
          </div>
        </div>
        </Container>
      </section>
    </main>
  );
}
