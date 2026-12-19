import { useEditorial } from "~/lib/editorial";
import { EditorialHeroMedia } from "~/components/EditorialContent";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MonitorCheck } from "lucide-react";
import { getCollection } from "~/lib/strapi";
import { responsiveMedia } from "~/lib/responsive-media";
import { useSeo } from "~/lib/seo";
import { Badge, Card, Container, cx, EmptyState } from "~/components/ui";
import type { SoftwareProduct } from "~/lib/types";

export const Route = createFileRoute("/software")({
  loader: async () => {
    try {
      const res = await getCollection<SoftwareProduct>("software-products", {
        "sort[0]":    "sort_order:asc",
        "populate[logo]": "true",
        "populate[main_image]": "true",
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

function ProductCard({ product, priority }: { product: SoftwareProduct; priority: boolean }) {
  const image = product.main_image;

  return (
    <Link to="/software/$slug" params={{ slug: product.slug }} className="ab-software-card-link group">
      <Card className={cx("ab-software-card", product.is_featured && "is-featured")}>
        {image?.url && <div className="ab-software-card-art"><img {...responsiveMedia(image, "12.5rem")} alt={image.alternativeText ?? ""} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} /></div>}
        <div className="ab-software-card-content">
          <div className="flex items-start gap-3">
            <span className="ab-software-logo">
              {product.logo ? (
                <img {...responsiveMedia(product.logo, "48px")} alt="" className="h-full w-full object-contain p-1" loading="lazy" />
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
  const { page } = useEditorial();
  const { products, failed } = Route.useLoaderData();
  const [category, setCategory] = useState("");

  useSeo({
    title:       "منظومة البرمجيات | ألفا بيتا",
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
            <h1 className="ab-software-hero-title">{page?.hero?.heading_ar || page?.title || "البرمجيات"}</h1><EditorialHeroMedia hero={page?.hero} priority />
            {page?.hero?.subheading_ar && <p className="ab-page-lead">{page.hero.subheading_ar}</p>}
            <div className="ab-software-hero-actions">
              <Link to="/contact" className="ab-button ab-button-primary">تواصل مع فريقنا</Link>
              <a href="#software-products" className="ab-software-hero-link">
                استكشف الأنظمة <ArrowLeft size={16} aria-hidden="true" />
              </a>
            </div>
          </div>
          <figure className="ab-software-hero-art">
            <div className="ab-software-hero-orbit" aria-hidden="true" />
          </figure>
        </Container>
      </section>

      <section id="software-products" className="scroll-mt-24">
        <Container className="py-12">
        <div className="ab-software-list-heading">
          <div>
            <p className="ab-section-eyebrow">PRODUCTS &amp; SOLUTIONS</p>
            <h2>البرمجيات</h2>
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
          <EmptyState message={failed ? "تعذّر تحميل دليل الأنظمة. أعد تحميل الصفحة للمحاولة مرة أخرى." : products.length === 0 ? "لم تُنشر أنظمة بعد." : "لا توجد أنظمة مطابقة"} />
        ) : (
          <div className="ab-software-product-grid">
            {filtered.map((p, index) => <ProductCard key={p.id} product={p} priority={index === 0 && !page?.hero?.image?.url} />)}
          </div>
        )}

        </Container>
      </section>
    </main>
  );
}
