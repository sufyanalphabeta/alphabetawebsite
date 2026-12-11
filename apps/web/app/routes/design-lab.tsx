import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  Activity, Building2, Cloud, Database, Grid3X3, Layers3, Monitor, Network,
  Orbit, ShieldCheck, Sparkles, Warehouse,
} from "lucide-react";
import {
  BrandSymbolSweep, DataConnections, DeviceFrame, GlassSurfacePreview, IconCollection,
  WorkflowTabs,
} from "~/components/design-lab/VisualLibrary";
import { IndustrySeedGallery } from "~/components/design-lab/IndustrySeedGallery";
import { GLASS_PRODUCT_ART_ASSETS } from "~/lib/software-artwork";

const CATEGORIES = [
  { id: "identity", label: "هوية العلامة", icon: Building2 },
  { id: "glass-objects", label: "عناصر زجاجية ثلاثية الأبعاد", icon: Orbit },
  { id: "metallic", label: "عناصر معدنية تقنية", icon: Sparkles },
  { id: "backgrounds", label: "خلفيات تقنية", icon: Grid3X3 },
  { id: "glass-architecture", label: "معمارية زجاجية", icon: Network },
  { id: "data-flow", label: "حركة تدفق البيانات", icon: Activity },
  { id: "symbol-motion", label: "حركة رمز العلامة", icon: Sparkles },
  { id: "product", label: "عرض المنتجات", icon: Warehouse },
  { id: "activities", label: "الأنشطة والمنتجات المنشورة", icon: Building2 },
  { id: "heroes", label: "مفاهيم الهيرو المؤسسي", icon: Monitor },
  { id: "icons", label: "مكتبة الأيقونات", icon: ShieldCheck },
  { id: "transitions", label: "انتقالات الأقسام", icon: Layers3 },
] as const;

export const Route = createFileRoute("/design-lab")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw redirect({ to: "/" });
    }
  },
  component: DesignLab,
});

type AssetStatus = "Candidate" | "Missing" | "Rejected" | "Approved";

function PreviewMeta({
  name, file, properties, status = "Candidate", source = "Locally implemented component",
  license = "Original project implementation", dimensions = "Responsive / scalable",
}: {
  name: string;
  file: string;
  properties: string;
  status?: AssetStatus;
  source?: string;
  license?: string;
  dimensions?: string;
}) {
  return (
    <div className="dl-preview-meta">
      <div><b>{name}</b><code>{file}</code><div className="dl-asset-facts"><span>Source: {source}</span><span>License: {license}</span><span>Dimensions: {dimensions}</span></div></div>
      <span className={`dl-asset-status dl-asset-status-${status.toLowerCase()}`}>{status}</span>
      <details><summary>خصائص المكون</summary><code>{properties}</code></details>
    </div>
  );
}

function PreviewFrame({ children, tone }: { children: ReactNode; tone: "light" | "dark" }) {
  return <div className={`dl-preview-frame dl-preview-${tone}`}>{children}</div>;
}

function BrandAssetCard({ full = false }: { full?: boolean }) {
  return (
    <div className="dl-approved-brand-card">
      <picture>
        <source srcSet={full ? "/brand/alfabeta-logo.webp" : "/brand/alfabeta-symbol.webp"} type="image/webp" />
        <img src={full ? "/brand/alfabeta-logo.png" : "/brand/alfabeta-symbol.png"} alt={full ? "شعار ألفا بيتا الكامل" : "رمز ألفا بيتا"} />
      </picture>
      <div className="dl-approved-tag">Approved</div>
    </div>
  );
}

function GlassObjectGrid() {
  const [tone, setTone] = useState<"light" | "dark">("light");

  return (
    <>
      <div className="dl-glass-tone-controls" role="group" aria-label="لون خلفية معاينة الأصول">
        <span>عاين شفافية الرسم على:</span>
        <button type="button" aria-pressed={tone === "light"} onClick={() => setTone("light")}>فاتح</button>
        <button type="button" aria-pressed={tone === "dark"} onClick={() => setTone("dark")}>داكن</button>
      </div>
      <div className="dl-glass-object-grid" data-tone={tone}>
        {GLASS_PRODUCT_ART_ASSETS.map((asset) => (
          <article className="dl-glass-object-card dl-glass-object-candidate" key={asset.key}>
            <div className="dl-glass-object-preview">
              <img src={asset.src} alt={asset.alt} loading="lazy" decoding="async" />
              <span>تصوّر بصري · مرشّح</span>
            </div>
            <div className="dl-glass-object-copy">
              <b>{asset.title}</b>
              <small>مرشّح للمراجعة — لا يُعرض كلقطة شاشة فعلية.</small>
              <code>{asset.sourceFile} → {asset.src}</code>
            </div>
          </article>
        ))}
        <article className="dl-glass-object-card dl-glass-object-missing">
          <div>
            <b>10 · إدارة العيادات</b>
            <small>الرسم المنفرد غير موجود في الحزمة؛ لا يوجد ملف 11.svg.</small>
            <code>موجود في لوحة المجموعة فقط — يلزم تصدير منفرد.</code>
          </div>
        </article>
      </div>
    </>
  );
}

function CorporateHeroConcept({ concept, tone = "light" }: { concept: "A" | "B" | "C"; tone?: "light" | "dark" }) {
  const titles = {
    A: ["CRYSTAL TECHNOLOGY", "تقنية مؤسسية بلورية"],
    B: ["ENTERPRISE TECHNOLOGY", "نظام مؤسسي متكامل"],
    C: ["CONNECTED ECOSYSTEM", "برمجيات مترابطة حول المؤسسة"],
  };
  return (
    <div className={`dl-corporate-concept dl-corporate-concept-${concept.toLowerCase()} dl-corporate-tone-${tone}`}>
      <div className="dl-corporate-grid" aria-hidden="true" />
      <div className="dl-corporate-copy"><span>{titles[concept][0]}</span><h2>{titles[concept][1]}</h2><button type="button">استعرض النظام</button></div>
      <div className="dl-corporate-symbol"><img src="/brand/alfabeta-symbol.webp" alt="رمز ألفا بيتا" /></div>
      {concept === "C" && (
        <div className="dl-corporate-modules" aria-hidden="true">
          <span>Cloud</span><span>Database</span><span>Software</span><span>Security</span>
        </div>
      )}
      {concept !== "A" && <div className="dl-corporate-data-paths" aria-hidden="true"><i /><i /><i /></div>}
    </div>
  );
}

function IdentityPreview({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <div className={`dl-brand-preview dl-brand-preview-${tone}`}>
      <div className="dl-brand-grid" />
      <div className="dl-brand-symbol"><img src="/brand/alfabeta-symbol.webp" alt="رمز ألفا بيتا المعتمد" /></div>
      <div className="dl-glass-ring dl-glass-ring-a" aria-hidden="true" />
      <div className="dl-glass-ring dl-glass-ring-b" aria-hidden="true" />
      <div className="dl-brand-copy"><span>ALFABETA TECHNOLOGY</span><h2>بنية مؤسسية<br />واضحة وموثوقة</h2></div>
    </div>
  );
}

function BackgroundPreview({ pattern = "grid", tone = "light" }: { pattern?: "grid" | "dot" | "beam"; tone?: "light" | "dark" }) {
  return <div className={`dl-background-preview dl-bg-${pattern} dl-brand-preview-${tone}`}><span /><span /><span /></div>;
}

function ArchitecturePreview({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <div className={`dl-architecture-preview dl-brand-preview-${tone}`}>
      <div className="dl-architecture-node"><Database size={24} /><b>الواجهة</b></div>
      <div className="dl-architecture-node"><Network size={24} /><b>الخدمات</b></div>
      <div className="dl-architecture-node"><Database size={24} /><b>البيانات</b></div>
      <svg viewBox="0 0 620 220" aria-hidden="true"><path d="M105 110 C180 110 180 110 255 110" /><path d="M365 110 C440 110 440 110 515 110" /></svg>
    </div>
  );
}

function FloatingPreview({ tone = "light" }: { tone?: "light" | "dark" }) {
  return (
    <div className={`dl-floating-preview dl-brand-preview-${tone}`}>
      <div className="dl-floating-core"><img src="/brand/alfabeta-symbol.webp" alt="رمز ألفا بيتا المعتمد" /></div>
      <div className="dl-floating-card dl-floating-card-a"><Database size={18} /><span>البيانات</span></div>
      <div className="dl-floating-card dl-floating-card-b"><ShieldCheck size={18} /><span>الصلاحيات</span></div>
      <div className="dl-floating-card dl-floating-card-c"><Cloud size={18} /><span>السحابة</span></div>
    </div>
  );
}

function DesignLab() {
  const [active, setActive] = useState<(typeof CATEGORIES)[number]["id"]>("identity");
  const ActiveIcon = CATEGORIES.find((item) => item.id === active)?.icon ?? Building2;

  return (
    <main className="dl-shell" dir="rtl">
      <aside className="dl-sidebar">
        <Link to="/" className="dl-brand" aria-label="العودة للموقع">ALFABETA <span>DESIGN LAB</span></Link>
        <nav aria-label="فئات مختبر التصميم">
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <button key={category.id} className={active === category.id ? "is-active" : ""} onClick={() => setActive(category.id)}>
                <Icon size={18} /><span>{category.label}</span>
              </button>
            );
          })}
        </nav>
        <p className="dl-local-only">بيئة استكشاف محلية فقط</p>
      </aside>

      <div className="dl-workspace">
        <header className="dl-toolbar">
          <div><p>ALFABETA / VISUAL SYSTEM</p><h1>{CATEGORIES.find((item) => item.id === active)?.label}</h1></div>
          <div className="dl-status"><ActiveIcon size={17} /><span>المعاينة نشطة</span></div>
        </header>

        <div className="dl-license-strip">
          الأصلان المعتمدان فقط: الشعار الكامل ورمز العلامة · مصدر الأصل: ملفات مزودة من العميل ·
          جميع الأصول الزجاجية الجديدة تحتاج موافقة قبل الاعتماد.
        </div>

        {active === "identity" && (
          <div className="dl-catalog">
            <article className="dl-component">
              <PreviewMeta name="AlfaBeta Brand Assets" file="/brand/alfabeta-logo.*, /brand/alfabeta-symbol.*" properties="original PNG, optimized PNG/WebP, preserve proportions and geometry" status="Approved" source="User-supplied AlfaBeta logo files" license="Supplied brand assets" dimensions="Logo 800x281 · Symbol 771x800" />
              <div className="dl-dual-preview">
                <PreviewFrame tone="light"><BrandAssetCard /></PreviewFrame>
                <PreviewFrame tone="dark"><BrandAssetCard /></PreviewFrame>
              </div>
            </article>
            <article className="dl-component">
              <PreviewMeta name="Full AlfaBeta Lockup" file="/brand/alfabeta-logo.webp" properties="optimized WebP and PNG; original PNG preserved" status="Approved" source="User-supplied brand file" license="Supplied brand asset" dimensions="800x281" />
              <div className="dl-dual-preview">
                <PreviewFrame tone="light"><BrandAssetCard full /></PreviewFrame>
                <PreviewFrame tone="dark"><BrandAssetCard full /></PreviewFrame>
              </div>
            </article>
            <article className="dl-component"><PreviewMeta name="Brand Symbol Motion" file="routes/design-lab.tsx + styles.css" properties="float, sweep, orbit, reveal, reducedMotion" source="Approved local brand symbol" license="Supplied brand asset + original CSS" dimensions="Responsive" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><IdentityPreview /></PreviewFrame><PreviewFrame tone="dark"><IdentityPreview tone="dark" /></PreviewFrame></div>
            </article>
          </div>
        )}

        {active === "glass-objects" && (
          <div className="dl-catalog">
            <article className="dl-component"><PreviewMeta name="Glass Technology Product Art" file="/design-assets/glass-technology/products/*.webp" properties="20 transparent product illustrations; light/dark preview; 1 missing individual asset" status="Candidate" source="User-supplied Adobe Firefly SVG exports" license="Adobe Firefly terms; verify account entitlement before production approval" dimensions="1080×1080 SVG sources; optimized transparent WebP" />
              <GlassObjectGrid />
            </article>
            <article className="dl-component"><PreviewMeta name="Glass Material Surface Study" file="components/design-lab/VisualLibrary.tsx — GlassSurfacePreview" properties="tone: light | dark; abstract CSS background only" source="Original CSS surface treatment" license="Original project implementation" dimensions="Responsive" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><GlassSurfacePreview /></PreviewFrame><PreviewFrame tone="dark"><GlassSurfacePreview tone="dark" /></PreviewFrame></div>
            </article>
          </div>
        )}

        {active === "metallic" && (
          <div className="dl-catalog">
            <article className="dl-component"><PreviewMeta name="Metallic Technology Objects" file="Missing — custom generation required" properties="polished blue, chrome, silver, controlled reflections" status="Missing" source="None" license="Not applicable" dimensions="Not available" />
              <div className="dl-missing-banner">الأجسام المعدنية ثلاثية الأبعاد غير متوفرة بعد؛ لن نستبدلها برسوم CSS أو أصول غير متحققة.</div>
            </article>
            <article className="dl-component"><PreviewMeta name="Brand Symbol Light Sweep" file="components/design-lab/VisualLibrary.tsx — BrandSymbolSweep" properties="tone: light | dark; uses original brand symbol; no geometry transform" source="Supplied AlfaBeta symbol + CSS" license="Supplied brand asset + original project implementation" dimensions="Responsive" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><BrandSymbolSweep /></PreviewFrame><PreviewFrame tone="dark"><BrandSymbolSweep tone="dark" /></PreviewFrame></div>
            </article>
          </div>
        )}

        {active === "backgrounds" && (
          <div className="dl-catalog">
            {(["grid", "dot", "beam"] as const).map((pattern) => (
              <article className="dl-component" key={pattern}>
                <PreviewMeta name={`Technology background — ${pattern}`} file="styles.css — .dl-bg-*" properties="pattern: grid | dot | beam, tone" source="Original CSS pattern" license="Original project implementation" dimensions="Scales to container" />
                <div className="dl-dual-preview">
                  <PreviewFrame tone="light"><BackgroundPreview pattern={pattern} /></PreviewFrame>
                  <PreviewFrame tone="dark"><BackgroundPreview pattern={pattern} tone="dark" /></PreviewFrame>
                </div>
              </article>
            ))}
          </div>
        )}

        {active === "icons" && (
          <div className="dl-catalog"><article className="dl-component"><PreviewMeta name="Corporate Technology Icons" file="components/design-lab/VisualLibrary.tsx — IconCollection" properties="Lucide outline SVG components; consistent stroke and size" source="Lucide" license="ISC (license copy in package)" dimensions="Vector SVG; resolution independent" />
            <div className="dl-dual-preview"><PreviewFrame tone="light"><IconCollection /></PreviewFrame><PreviewFrame tone="dark"><IconCollection tone="dark" /></PreviewFrame></div>
          </article></div>
        )}

        {active === "data-flow" && (
          <div className="dl-catalog">
            <article className="dl-component"><PreviewMeta name="Connected Data Paths" file="components/design-lab/VisualLibrary.tsx — DataConnections" properties="tone: light | dark" source="Original SVG/CSS component" license="Original project implementation" dimensions="Responsive viewBox" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><DataConnections /></PreviewFrame><PreviewFrame tone="dark"><DataConnections tone="dark" /></PreviewFrame></div>
            </article>
            <article className="dl-component"><PreviewMeta name="Animated Workflow Tabs" file="components/design-lab/VisualLibrary.tsx — WorkflowTabs" properties="steps, active" source="Original React component" license="Original project implementation" dimensions="Responsive" />
              <PreviewFrame tone="light"><WorkflowTabs /></PreviewFrame>
            </article>
          </div>
        )}
        {active === "symbol-motion" && (
          <div className="dl-catalog"><article className="dl-component"><PreviewMeta name="Brand Symbol Motion" file="public/brand/alfabeta-symbol.webp + styles.css" properties="float, glass orbit, data paths, reveal, reducedMotion" source="Approved local brand symbol" license="Supplied brand asset + original CSS" dimensions="Responsive" />
            <div className="dl-dual-preview"><PreviewFrame tone="light"><IdentityPreview /></PreviewFrame><PreviewFrame tone="dark"><IdentityPreview tone="dark" /></PreviewFrame></div>
          </article></div>
        )}
        {active === "glass-architecture" && (
          <div className="dl-catalog">
            <article className="dl-component"><PreviewMeta name="Glass Architecture" file="Missing — actual 3D asset required" properties="glass platforms, grid, lighting" status="Missing" source="None" license="Not applicable" dimensions="Not available" />
              <div className="dl-missing-banner">العناصر الزجاجية المعمارية ثلاثية الأبعاد تتطلب إنشاءً مخصصًا؛ المعاينة التالية مخطط بنية برمجية فقط.</div>
            </article>
            <article className="dl-component"><PreviewMeta name="Software Architecture Map" file="routes/design-lab.tsx — ArchitecturePreview" properties="tone: light | dark; editable service nodes" source="Original SVG/CSS diagram" license="Original project implementation" dimensions="Responsive" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><ArchitecturePreview /></PreviewFrame><PreviewFrame tone="dark"><ArchitecturePreview tone="dark" /></PreviewFrame></div>
            </article>
          </div>
        )}
        {active === "product" && (
          <div className="dl-catalog">
            <article className="dl-component"><PreviewMeta name="Product Screenshot Frames" file="components/design-lab/VisualLibrary.tsx — DeviceFrame" properties="screenshot, type: desktop | tablet | phone | pos | kds, tone, label" source="Original frame component" license="Original project implementation" dimensions="Responsive aspect ratios" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><DeviceFrame type="desktop" label="إطار سطح مكتب — يتطلب لقطة شاشة حقيقية" /></PreviewFrame><PreviewFrame tone="dark"><DeviceFrame type="phone" tone="dark" label="إطار هاتف — يتطلب لقطة شاشة حقيقية" /></PreviewFrame></div>
            </article>
            <article className="dl-component"><PreviewMeta name="Corporate Product Presentation" file="routes/design-lab.tsx — CorporateHeroConcept" properties="tone, symbol, requires a real product screenshot before system-specific presentation" source="Approved brand symbol; no product UI assets" license="Supplied brand asset + original CSS" dimensions="Responsive" />
              <div className="dl-dual-preview"><PreviewFrame tone="light"><CorporateHeroConcept concept="A" /></PreviewFrame><PreviewFrame tone="dark"><CorporateHeroConcept concept="B" /></PreviewFrame></div>
            </article>
          </div>
        )}
        {active === "activities" && (
          <div className="dl-catalog">
            <article className="dl-component">
              <PreviewMeta
                name="Activity-led Product Story Preview"
                file="components/design-lab/IndustrySeedGallery.tsx"
                properties="activity, tone, composition, selected product"
                status="Candidate"
                source="Local Pexels candidate photos + published product excerpts"
                license="Pexels License; approval required before production"
                dimensions="Responsive"
              />
              <IndustrySeedGallery />
            </article>
          </div>
        )}
        {active === "heroes" && (
          <div className="dl-catalog">
            {(["A", "B", "C"] as const).map((concept) => (
              <article className="dl-component" key={concept}><PreviewMeta name={`Corporate Hero Concept ${concept}`} file="routes/design-lab.tsx — CorporateHeroConcept" properties="tone: light | dark, concept: A | B | C, approved brand symbol" source="Approved brand symbol + original CSS/SVG" license="Supplied brand asset + original project code" dimensions="Responsive" />
                <div className="dl-dual-preview dl-hero-preview-pair">
                  <PreviewFrame tone="light"><CorporateHeroConcept concept={concept} /></PreviewFrame>
                  <PreviewFrame tone="dark"><CorporateHeroConcept concept={concept} tone="dark" /></PreviewFrame>
                </div>
              </article>
            ))}
          </div>
        )}
        {active === "transitions" && (
          <div className="dl-catalog"><article className="dl-component"><PreviewMeta name="Section Transition Graphics" file="styles.css — dl-corporate-grid / dl-corporate-data-paths" properties="grid, reveal, sweep, reducedMotion" source="Original CSS patterns" license="Original project implementation" dimensions="Scales to container" />
            <PreviewFrame tone="light"><CorporateHeroConcept concept="A" /></PreviewFrame>
          </article></div>
        )}
      </div>
    </main>
  );
}
if (import.meta.env.DEV) void import("../design-lab.css");
