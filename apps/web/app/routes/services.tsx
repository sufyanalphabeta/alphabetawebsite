import { responsiveMedia } from "~/lib/responsive-media";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { getCollection } from "~/lib/strapi";
import { EditorialText } from "~/components/EditorialContent";
import { useSeo } from "~/lib/seo";
import { Badge, Card, Container, CorporatePageHero, EmptyState } from "~/components/ui";
import type { Industry, Service, SoftwareProduct } from "~/lib/types";

type IndustrySolutions = Industry & { software_products?: SoftwareProduct[] };

export const Route = createFileRoute("/services")({
  loader: async () => {
    const [services, industries] = await Promise.all([
      getCollection<Service>("services", {
        "sort[0]": "sort_order:asc",
        status: "published",
        "populate[icon_image]": "true",
      }),
      getCollection<IndustrySolutions>("industries", {
        "sort[0]": "sort_order:asc", status: "published",
        "populate[software_products][filters][publishedAt][$notNull]": "true",
        "populate[software_products][fields][0]": "name_ar",
        "populate[software_products][fields][1]": "slug",
        "populate[software_products][fields][2]": "short_description_ar",
      }),
    ]);
    return { services: services.data, industries: industries.data.filter((industry) => industry.software_products?.length) };
  },
  component: ServicesPage,
});

function ServiceNeedsGuide({ industries }: { industries: IndustrySolutions[] }) {
  const [slug, setSlug] = useState(industries[0]?.slug);
  const selected = industries.find((industry) => industry.slug === slug) ?? industries[0];
  if (!selected) return null;

  return <section className="ab-needs-guide" aria-labelledby="needs-guide-title">
    <div className="ab-needs-heading"><h2 id="needs-guide-title">البرمجيات حسب القطاع</h2></div>
    <div className="ab-needs-layout">
      <div className="ab-need-options" role="group" aria-label="القطاع">
        {industries.map((industry) => <button key={industry.slug} type="button" className="ab-need-option" aria-pressed={selected.slug === industry.slug} onClick={() => setSlug(industry.slug)}>
          <b>{industry.name_ar}</b>
        </button>)}
      </div>
      <div className="ab-suggested-solution" aria-live="polite">
        {selected.software_products?.map((product) => <article key={product.id}>
          <h3><Link to="/software/$slug" params={{ slug: product.slug }}>{product.name_ar}</Link></h3>
          {product.short_description_ar && <p className="ab-solution-summary">{product.short_description_ar}</p>}
        </article>)}
      </div>
    </div>
  </section>;
}

function ServicesPage() {
  const { services, industries } = Route.useLoaderData();

  useSeo({
    title:       "خدماتنا | ألفا بيتا",
  });

  return (
    <main className="ab-page">
      <CorporatePageHero
        eyebrow="OUR SERVICES"
        title="خدماتنا"

      />

      <Container className="space-y-12 py-10 sm:py-14">
        {industries.length > 0 && <ServiceNeedsGuide industries={industries} />}

        {services.length === 0 ? (
          <EmptyState message="لا توجد خدمات منشورة حالياً" />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {services.map((service) => (
              <Card key={service.id} className="ab-card p-6 sm:p-7">
                <div className="flex items-start justify-between gap-3">
                  {service.icon_image?.url
                    ? <img className="h-8 w-8 object-contain" alt="" {...responsiveMedia(service.icon_image, "32px")} loading="lazy" />
                    : <CheckCircle2 size={23} className="ab-service-check" />}
                  {service.is_featured && <Badge tone="primary" className="ab-service-badge">خدمة رئيسية</Badge>}
                </div>
                <h2 className="mt-3 text-xl font-bold">{service.name_ar}</h2>
                {service.name_en && (
                  <p dir="ltr" className="mt-0.5 text-start text-xs text-slate-500">{service.name_en}</p>
                )}
                {service.description_ar && (
                  <p className="mt-3 leading-loose text-slate-600">{service.description_ar}</p>
                )}
                <EditorialText body={service.long_description_ar} />
              </Card>
            ))}
          </div>
        )}

      </Container>
    </main>
  );
}
