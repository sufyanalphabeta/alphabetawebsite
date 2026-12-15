import { createFileRoute } from "@tanstack/react-router";
import { getCollection } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { Container } from "~/components/ui";
import { RequestForm } from "~/components/RequestForm";
import type { SoftwareProduct } from "~/lib/types";

export const Route = createFileRoute("/request-demo")({
  validateSearch: (search: Record<string, unknown>): { product?: string } => ({
    product: typeof search.product === "string" ? search.product : undefined,
  }),
  loader: async () => {
    try {
      const res = await getCollection<SoftwareProduct>("software-products", {
        "sort[0]": "sort_order:asc",
        "filters[publishedAt][$notNull]": "true",
      });
      return { products: res.data, unavailable: false };
    } catch {
      return { products: [], unavailable: true };
    }
  },
  component: RequestDemoPage,
});

function RequestDemoPage() {
  const { products, unavailable } = Route.useLoaderData();
  const { product }  = Route.useSearch();

  useSeo({
    title:       "اطلب عرضاً توضيحياً | ألفا بيتا",
  });

  return (
    <main className="ab-page">
      <Container className="max-w-3xl py-10 sm:py-14">
        <RequestForm kind="demo" products={products} productsUnavailable={unavailable} preselectedSlug={product} />
      </Container>
    </main>
  );
}
