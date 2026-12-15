import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { createEntry } from "~/lib/strapi";
import { useEditorial } from "~/lib/editorial";
import { EditorialHeroMedia } from "~/components/EditorialContent";
import { Button, cx } from "~/components/ui";
import type { SoftwareProduct } from "~/lib/types";

const FIELD = "ab-field";

export interface RequestFormProps {
  /** "demo" | "quote" — controls labels and the submission subject */
  kind: "demo" | "quote";
  products: SoftwareProduct[];
  productsUnavailable: boolean;
  /** Preselected product slug (from ?product= search param) */
  preselectedSlug?: string;
}

const COPY = {
  demo: {
    title_ar: "اطلب عرضاً توضيحياً",
    title_en: "REQUEST A DEMO",
    subject:  "طلب عرض توضيحي",
    button:   "إرسال طلب العرض التوضيحي",
  },
  quote: {
    title_ar: "اطلب عرض سعر",
    title_en: "REQUEST A QUOTE",
    subject:  "طلب عرض سعر",
    button:   "إرسال طلب عرض السعر",
  },
} as const;

export function RequestForm({ kind, products, productsUnavailable, preselectedSlug }: RequestFormProps) {
  const copy = COPY[kind];
  const { page } = useEditorial();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const productSlug = String(fd.get("product") ?? "");
    const product = products.find((p) => p.slug === productSlug);

    setStatus("sending");
    try {
      await createEntry("contact-submissions", {
        full_name:  String(fd.get("name") ?? ""),
        email:      String(fd.get("email") ?? ""),
        phone:      String(fd.get("phone") ?? "") || null,
        company:    String(fd.get("company") ?? "") || null,
        subject:    product ? `${copy.subject} — ${product.name_ar}` : copy.subject,
        message:    String(fd.get("message") ?? ""),
        source_url: window.location.href,
        locale:     "ar",
      });
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  if (status === "sent") {
    return (
      <div className="ab-form-success">
        <CheckCircle2 size={40} className="mx-auto text-emerald-600" />
        <p className="mt-4 text-lg font-bold text-emerald-700">تم استلام طلبك بنجاح</p>
        <p className="mt-1 text-sm text-slate-500">سيتواصل معك فريقنا في أقرب وقت.</p>
      </div>
    );
  }

  return (
    <>
      <header className="ab-request-form-heading">
        <p className="ab-page-eyebrow">{copy.title_en}</p>
        <h1 className="ab-page-title">{page?.hero?.heading_ar || page?.title || copy.title_ar}</h1>
        {page?.hero?.subheading_ar && <p className="ab-page-lead">{page.hero.subheading_ar}</p>}
        <EditorialHeroMedia hero={page?.hero} />
      </header>

      <form
        onSubmit={handleSubmit}
        className="ab-request-form ab-card space-y-4 p-5 sm:p-7"
      >
        {productsUnavailable && <p role="status">تعذّر تحميل قائمة البرامج. يمكنك إرسال الطلب دون تحديد برنامج.</p>}
        <label className="sr-only" htmlFor={`request-${kind}-product`}>النظام (اختياري)</label>
        <select id={`request-${kind}-product`} name="product" defaultValue={preselectedSlug ?? ""} className={FIELD}>
          <option value="">— اختر النظام (اختياري) —</option>
          {products.map((p) => (
            <option key={p.id} value={p.slug}>{p.name_ar}</option>
          ))}
        </select>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="sr-only" htmlFor={`request-${kind}-name`}>الاسم الكامل</label>
          <input id={`request-${kind}-name`} name="name" autoComplete="name" placeholder="الاسم الكامل *" required className={FIELD} />
          <label className="sr-only" htmlFor={`request-${kind}-company`}>اسم المؤسسة</label>
          <input id={`request-${kind}-company`} name="company" autoComplete="organization" placeholder="اسم المؤسسة" className={FIELD} />
          <label className="sr-only" htmlFor={`request-${kind}-email`}>البريد الإلكتروني</label>
          <input id={`request-${kind}-email`} name="email" type="email" autoComplete="email" placeholder="البريد الإلكتروني *" required className={FIELD} />
          <label className="sr-only" htmlFor={`request-${kind}-phone`}>رقم الهاتف</label>
          <input id={`request-${kind}-phone`} name="phone" type="tel" autoComplete="tel" placeholder="رقم الهاتف" className={FIELD} />
        </div>
        <label className="sr-only" htmlFor={`request-${kind}-message`}>تفاصيل الاحتياج</label>
        <textarea id={`request-${kind}-message`} name="message" placeholder="أخبرنا عن احتياجك *" rows={5} required className={FIELD} />

        {status === "error" && (
          <p className="text-sm text-red-600">
            تعذر إرسال الطلب، يرجى المحاولة مرة أخرى أو التواصل معنا مباشرة.
          </p>
        )}

        <Button
          type="submit"
          disabled={status === "sending"}
          variant="primary"
          size="lg"
          className={cx("w-full", status === "sending" && "cursor-wait opacity-60")}
        >
          {status === "sending" ? "جارٍ الإرسال…" : copy.button}
        </Button>
      </form>
    </>
  );
}
