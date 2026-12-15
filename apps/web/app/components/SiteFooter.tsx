import { useEditorial } from "~/lib/editorial";
import { EditorialAnchor } from "~/components/EditorialContent";
import { mediaUrl } from "~/lib/strapi";
import { Link } from "@tanstack/react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import { LogoWordmark } from "~/components/Logo";
import { useProductNavLinks } from "~/lib/navigation";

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
  const { footer, setting } = useEditorial();
  const logo = mediaUrl(setting?.logo_light?.url ?? setting?.logo?.url);
  const productLinks = useProductNavLinks();
  const columns = COLUMNS.map((column, index) => index === 0
    ? { ...column, links: [...productLinks.map(({ label, to }) => ({ label, to })), ...column.links] }
    : column);
  return (
    <footer className="d06-footer">
      <div className="mx-auto grid w-full max-w-[1320px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          {logo ? <img className="max-w-44" src={logo} alt={setting?.site_name_ar || "ألفا بيتا"} /> : <LogoWordmark dark />}
          {setting?.tagline_ar && <p className="mt-5 max-w-md text-white/60">{setting.tagline_ar}</p>}
          <div className="mt-7 grid gap-3 text-sm text-white/55">
            {setting?.address_ar && <span className="inline-flex items-center gap-2"><MapPin size={15} />{setting.address_ar}</span>}
            {setting?.phone_primary && <span className="inline-flex items-center gap-2"><Phone size={15} />{setting.phone_primary}</span>}
            {setting?.primary_email && <span className="inline-flex items-center gap-2"><Mail size={15} />{setting.primary_email}</span>}
            {setting?.social_links?.map((item) => (
              <EditorialAnchor key={item.id} link={{ url: item.url, label_ar: item.label || item.platform, open_new_tab: true }} className="hover:text-white" />
            ))}
          </div>
        </div>

        {(footer?.columns?.length ? columns.slice(0, 1) : columns).map((col) => (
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
        {footer?.columns?.map((column) => <div key={column.id}>
          <h3 className="mb-4 text-sm font-bold text-white">{column.title_ar}</h3>
          {column.links?.map((link, index) => <div key={index} className="mb-2 text-white/60"><EditorialAnchor link={link} /></div>)}
        </div>)}
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-white/60 sm:px-8">
          {footer?.copyright_ar && <p>{footer.copyright_ar}</p>}
          <p className="flex gap-4">
            <Link to="/contact" className="transition-colors hover:text-white">تواصل معنا</Link>
            <Link to="/request-quote" className="transition-colors hover:text-white">اطلب عرض سعر</Link>
            {footer?.bottom_links?.map((link, index) => <EditorialAnchor key={index} link={link} />)}
          </p>
        </div>
      </div>
    </footer>
  );
}
