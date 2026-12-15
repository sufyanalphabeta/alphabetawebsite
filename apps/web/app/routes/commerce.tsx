import { createFileRoute, Link } from "@tanstack/react-router";
import { Container, CorporatePageHero } from "~/components/ui";
import { useSeo } from "~/lib/seo";
import { COMMERCE_PUBLIC_URL, COMMERCE_SIGNUP_URL } from "~/lib/commerce";

export const Route = createFileRoute("/commerce")({ component: CommercePage });

function CommercePage() {
  useSeo({ title: "AlfaBeta Commerce | ألفا بيتا" });
  return <main className="ab-page">
    <CorporatePageHero eyebrow="ALFABETA COMMERCE" title="AlfaBeta Commerce" />
    <Container className="flex flex-wrap gap-5 py-10">
      {COMMERCE_PUBLIC_URL && <a href={COMMERCE_PUBLIC_URL} className="d06-text-link">زيارة المنصة</a>}
      {COMMERCE_SIGNUP_URL
        ? <a href={COMMERCE_SIGNUP_URL} className="ab-button ab-button-primary">التسجيل</a>
        : <Link to="/contact" search={{ topic: "commerce" }} className="d06-text-link">تواصل معنا</Link>}
    </Container>
  </main>;
}
