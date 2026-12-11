import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, ExternalLink, Mail, MapPin, Phone } from "lucide-react";
import { LogoWordmark } from "~/components/Logo";
import { useProductNavLinks } from "~/lib/navigation";
import { COMMERCE_PUBLIC_URL } from "~/lib/commerce";

const COLUMNS: Array<{ title: string; links: Array<{ label: string; to: string }> }> = [
  {
    title: "الأنظمة",
    links: [
      { label: "جميع الأنظمة", to: "/software" },
    ],
  },
  {
    title: "الشركة",
    links: [
      { label: "من نحن",       to: "/about" },
      { label: "خدماتنا",      to: "/services" },
      { label: "القطاعات",     to: "/industries" },
      { label: "عملاؤنا",      to: "/clients" },
      { label: "شركاؤنا",      to: "/partners" },
    ],
  },
  {
    title: "الموارد",
    links: [
      { label: "مركز الدعم",      to: "/support" },
      { label: "مركز التحميلات",  to: "/downloads" },
      { label: "الأسئلة الشائعة", to: "/faq" },
      { label: "قصص النجاح",      to: "/success-stories" },
      { label: "آراء العملاء",    to: "/testimonials" },
    ],
  },
];

export function SiteFooter() {
  const productLinks = useProductNavLinks();
  const columns = COLUMNS.map((column, index) => index === 0
    ? { ...column, links: [...productLinks.map(({ label, to }) => ({ label, to })), ...column.links] }
    : column);
  return (
    <footer className="d06-footer">
      <div className="d06-footer-cta">
        <div className="mx-auto flex w-full max-w-[1320px] flex-col items-start justify-between gap-5 px-5 py-8 sm:px-8 md:flex-row md:items-center">
          <div><p>لديك عملية تحتاج إلى تنظيم؟</p><h2>ابدأ بمحادثة مع فريق ألفا بيتا</h2></div>
          <Link to="/contact" className="d06-footer-action">تواصل معنا <ArrowUpLeft size={18} /></Link>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-[1320px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <LogoWordmark dark />
          <p className="mt-5 max-w-md text-sm leading-7 text-white/60">
            شركة ليبية تطوّر أنظمة برمجية للمؤسسات وتقدم خدمات التطوير والتخصيص والتدريب والدعم الفني.
          </p>
          <div className="mt-7 grid gap-3 text-sm text-white/55">
            <Link to="/contact" className="inline-flex items-center gap-2 hover:text-white"><MapPin size={15} /> بنغازي، ليبيا</Link>
            <Link to="/contact" className="inline-flex items-center gap-2 hover:text-white"><Phone size={15} /> معلومات الهاتف</Link>
            <Link to="/contact" className="inline-flex items-center gap-2 hover:text-white"><Mail size={15} /> البريد ووسائل التواصل</Link>
          </div>
        </div>

        {columns.map((col) => (
          <div key={col.title}>
            <h3 className="mb-4 text-sm font-bold tracking-wide text-white">{col.title}</h3>
            <ul className="space-y-2.5">
              {col.links.map((l) => (
                <li key={l.to + l.label}>
                  <Link to={l.to} className="text-sm text-white/50 transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mx-auto w-full max-w-[1320px] px-5 pb-10 sm:px-8">
        <div className="flex flex-col justify-between gap-4 border-y border-white/10 py-6 text-sm text-white/55 sm:flex-row sm:items-center">
          <div><b className="text-white">AlfaBeta Commerce</b><p className="mt-1">منصة مستقلة للتجارة الإلكترونية على نطاقها الخاص.</p></div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/commerce" className="font-semibold text-cyan-300 hover:text-white">تعرّف على المنصة ←</Link>
            {COMMERCE_PUBLIC_URL && (
              <a href={COMMERCE_PUBLIC_URL} rel="noopener" className="inline-flex items-center gap-2 font-semibold text-cyan-300 hover:text-white">زيارة موقع المنصة <ExternalLink size={15} aria-hidden="true" /></a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-white/60 sm:px-8">
          <p>© {new Date().getFullYear()} ألفا بيتا — جميع الحقوق محفوظة</p>
          <p className="flex gap-4">
            <Link to="/contact" className="transition-colors hover:text-white">تواصل معنا</Link>
            <Link to="/request-quote" className="transition-colors hover:text-white">اطلب عرض سعر</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
