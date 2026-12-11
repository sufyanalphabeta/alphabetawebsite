import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Mail, MapPin, Phone } from "lucide-react";
import { createEntry, getCollection, getSingle } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { Button, Card, Container, CorporatePageHero, cx } from "~/components/ui";
import type { Page, SiteSetting } from "~/lib/types";

const FIELD = "ab-field";

export const Route = createFileRoute("/contact")({
  loader: async () => {
    const [page, setting] = await Promise.all([
      getCollection<Page>("pages", { "filters[slug][$eq]": "contact", "locale": "ar" })
        .then((r) => r.data[0] ?? null).catch(() => null),
      getSingle<SiteSetting>("site-setting", { locale: "ar" })
        .then((r) => r.data).catch(() => null),
    ]);
    return { page, setting };
  },
  validateSearch: (search: Record<string, unknown>): { topic?: ContactTopic } =>
    search.topic === "commerce" ? { topic: "commerce" } : {},
  component: ContactPage,
});

type ContactTopic = "commerce";
const TOPICS: Record<ContactTopic, { label: string; subject: string; placeholder: string }> = {
  commerce: {
    label: "منصة AlfaBeta Commerce",
    subject: "استفسار عن منصة AlfaBeta Commerce",
    placeholder: "أخبرنا عن نشاطك التجاري ونوع المتجر الذي تريد إطلاقه *",
  },
};

function ContactPage() {
  const { page, setting } = Route.useLoaderData();
  const { topic } = Route.useSearch();
  const topicInfo = topic ? TOPICS[topic] : undefined;
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  useSeo({
    title:       "تواصل معنا | ألفا بيتا",
    description: "تواصل مع فريق ألفا بيتا — مبيعات، دعم فني، وشراكات",
  });

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setStatus("sending");
    try {
      await createEntry("contact-submissions", {
        full_name:  String(fd.get("name") ?? ""),
        email:      String(fd.get("email") ?? ""),
        message:    String(fd.get("message") ?? ""),
        subject:    topicInfo?.subject ?? "رسالة من صفحة تواصل معنا",
        source_url: window.location.href,
        locale:     "ar",
      });
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <main className="ab-page">
      <CorporatePageHero
        eyebrow="CONTACT US"
        title={page?.title ?? "تواصل معنا"}
        description="فريقنا جاهز للإجابة عن استفساراتك — مبيعات، دعم فني، أو شراكات"
      />

      <Container className="ab-contact-layout grid max-w-5xl gap-8 py-10 sm:py-14 lg:grid-cols-5">
        {/* Contact info */}
        <div className="space-y-4 lg:col-span-2">
          {setting?.phone_primary && (
            <Card className="ab-card flex items-center gap-4 p-5">
              <span className="ab-contact-icon">
                <Phone size={19} className="text-primary-600" />
              </span>
              <div>
                <p className="text-xs text-slate-500">الهاتف</p>
                <p dir="ltr" className="font-bold text-primary-900">{setting.phone_primary}</p>
              </div>
            </Card>
          )}
          {setting?.primary_email && (
            <Card className="ab-card flex items-center gap-4 p-5">
              <span className="ab-contact-icon">
                <Mail size={19} className="text-primary-600" />
              </span>
              <div>
                <p className="text-xs text-slate-500">البريد الإلكتروني</p>
                <p dir="ltr" className="font-bold text-primary-900">{setting.primary_email}</p>
              </div>
            </Card>
          )}
          {setting?.address_ar && (
            <Card className="ab-card flex items-center gap-4 p-5">
              <span className="ab-contact-icon">
                <MapPin size={19} className="text-primary-600" />
              </span>
              <div>
                <p className="text-xs text-slate-500">المقر الرئيسي</p>
                <p className="font-bold text-primary-900">{setting.address_ar}</p>
              </div>
            </Card>
          )}
        </div>

        {/* Form */}
        <div className="lg:col-span-3">
          {status === "sent" ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-10 text-center">
              <CheckCircle2 size={40} className="mx-auto text-emerald-600" />
              <p className="mt-4 text-lg font-bold text-emerald-700">تم استلام رسالتك بنجاح</p>
              <p className="mt-1 text-sm text-slate-500">سيتواصل معك فريقنا في أقرب وقت.</p>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="ab-contact-form ab-card space-y-4 p-5 sm:p-7"
            >
              {topicInfo && (
                <p className="ab-contact-topic">موضوع الاستفسار: <b>{topicInfo.label}</b></p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="sr-only" htmlFor="contact-name">الاسم</label>
                <input id="contact-name" name="name" autoComplete="name" placeholder="الاسم *" required className={FIELD} />
                <label className="sr-only" htmlFor="contact-email">البريد الإلكتروني</label>
                <input id="contact-email" name="email" type="email" autoComplete="email" placeholder="البريد الإلكتروني *" required className={FIELD} />
              </div>
              <label className="sr-only" htmlFor="contact-message">الرسالة</label>
              <textarea id="contact-message" name="message" placeholder={topicInfo?.placeholder ?? "رسالتك *"} rows={6} required className={FIELD} />
              {status === "error" && (
                <p className="text-sm text-red-600">تعذر إرسال الرسالة، يرجى المحاولة مرة أخرى.</p>
              )}
              <Button
                type="submit"
                disabled={status === "sending"}
                variant="accent"
                size="lg"
                className={cx("ab-button ab-button-primary w-full", status === "sending" && "cursor-wait opacity-60")}
              >
                {status === "sending" ? "جارٍ الإرسال…" : "إرسال الرسالة"}
              </Button>
            </form>
          )}
        </div>
      </Container>
    </main>
  );
}
