import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronDown, Menu, X } from "lucide-react";
import { cx, LinkButton } from "~/components/ui";
import { ThemeToggle } from "~/components/ThemeToggle";
import { useProductNavLinks, type ProductNavLink } from "~/lib/navigation";

interface NavLeaf { label: string; to: string; description?: string }
interface NavGroup { label: string; items: NavLeaf[]; featured?: NavLeaf }
type NavEntry = NavLeaf | NavGroup;

const NAV: NavEntry[] = [
  {
    label: "البرمجيات",
    featured: { label: "استعرض محفظة AlfaBeta", to: "/software", description: "جميع الأنظمة حسب النشاط" },
    items: [], // filled from Strapi via useProductNavLinks
  },
  { label: "الخدمات", to: "/services" },
  { label: "القطاعات", to: "/industries" },
  { label: "من نحن", to: "/about" },
  { label: "تواصل معنا", to: "/contact" },
];

function isGroup(entry: NavEntry): entry is NavGroup { return "items" in entry; }

function DesktopMegaMenu({ group, items, pathname, onWarm }: { group: NavGroup; items: ProductNavLink[]; pathname: string; onWarm: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const active = pathname.startsWith("/software");

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); buttonRef.current?.focus(); }
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [open]);

  return (
    <div ref={ref} className="static">
      <button ref={buttonRef} type="button" onClick={() => setOpen((value) => !value)} onPointerEnter={onWarm} onFocus={onWarm}
        className={cx("d06-nav-link", (active || open) && "is-active")} aria-expanded={open} aria-haspopup="true">
        {group.label}<ChevronDown size={15} className={cx("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="d06-mega-menu">
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <Link key={item.to} to={item.to} onClick={() => setOpen(false)} className="d06-mega-item">
                <span>{item.label}</span>{item.description && <small>{item.description}</small>}
              </Link>
            ))}
          </div>
          {group.featured && (
            <Link to={group.featured.to} onClick={() => setOpen(false)} className="d06-mega-footer">
              <span><b>{group.featured.label}</b><small>{group.featured.description}</small></span><span aria-hidden="true">←</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [warm, setWarm] = useState(false);
  const productLinks = useProductNavLinks(warm || mobileOpen);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKeyDown); document.body.style.overflow = ""; };
  }, [mobileOpen]);

  return (
    <>
      <div className="d06-topbar">
        <div className="mx-auto flex h-9 w-full max-w-[1320px] items-center justify-between gap-4 px-5 sm:px-8">
          <p>شركة برمجيات ليبية تخدم المؤسسات وفرق العمل</p>
          <div className="hidden items-center gap-5 sm:flex">
            <Link to="/support">مركز الدعم</Link>
            <Link to="/downloads">التحميلات</Link>
            <Link to="/commerce">AlfaBeta Commerce</Link>
          </div>
        </div>
      </div>
      <header className={cx("d06-header", scrolled && "is-scrolled") }>
        <div className="relative mx-auto flex h-[4.75rem] w-full max-w-[1320px] items-center gap-3 px-5 sm:px-8">
          <Link to="/" aria-label="ألفا بيتا — الرئيسية" className="shrink-0">
            <img
              className="d06-header-logo"
              src="/brand/alfabeta-logo-256.webp"
              srcSet="/brand/alfabeta-logo-256.webp 256w, /brand/alfabeta-logo-320.webp 320w, /brand/alfabeta-logo-480.webp 480w"
              sizes="(min-width: 640px) 10.5rem, 35vw"
              alt=""
              width="480"
              height="169"
              fetchPriority="high"
            />
          </Link>
          <nav className="ms-8 hidden items-center gap-1 lg:flex" aria-label="التنقل الرئيسي">
            {NAV.map((entry) => isGroup(entry) ? (
              <DesktopMegaMenu key={entry.label} group={entry} items={productLinks} pathname={pathname} onWarm={() => setWarm(true)} />
            ) : (
              <Link key={entry.to} to={entry.to} className="d06-nav-link" activeProps={{ className: "d06-nav-link is-active" }}>{entry.label}</Link>
            ))}
          </nav>
          <div className="ms-auto hidden items-center gap-3 lg:flex">
            <ThemeToggle />
            <LinkButton to="/request-demo" variant="primary" size="sm" className="d06-primary-action">اطلب عرضاً توضيحياً</LinkButton>
          </div>
          <div className="ms-auto flex items-center gap-2 lg:hidden">
            <ThemeToggle />
            <button type="button" onClick={() => setMobileOpen((value) => !value)} className="d06-menu-button"
              aria-label={mobileOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={mobileOpen} aria-controls="mobile-navigation">
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <nav id="mobile-navigation" className="d06-mobile-nav" aria-label="التنقل على الهاتف">
            <div className="mx-auto max-h-[calc(100vh-7rem)] max-w-[1320px] overflow-y-auto px-5 pb-8 sm:px-8">
              {NAV.map((entry) => isGroup(entry) ? (
                <details key={entry.label} className="border-b border-slate-200">
                  <summary>{entry.label}<ChevronDown size={17} /></summary>
                  <div className="grid gap-1 pb-4 ps-3">
                    {productLinks.map((item) => <Link key={item.to} to={item.to} className="py-2.5 text-sm font-medium text-slate-600">{item.label}</Link>)}
                    <Link to="/software" className="py-2.5 text-sm font-bold text-primary-700">كل الأنظمة ←</Link>
                  </div>
                </details>
              ) : <Link key={entry.to} to={entry.to} className="d06-mobile-link">{entry.label}</Link>)}
              <Link to="/commerce" className="d06-mobile-link">AlfaBeta Commerce</Link>
              <LinkButton to="/request-demo" variant="primary" size="md" className="mt-6 w-full">اطلب عرضاً توضيحياً</LinkButton>
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
