import { useId, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft, Barcode, Building2, CalendarCheck, ChevronLeft, CircleDollarSign,
  ClipboardCheck, CloudCog, Coffee, Construction, CreditCard, Database,
  HeartPulse, Monitor, Printer, QrCode, ReceiptText, ShieldCheck, ShoppingBag,
  Tablet, Truck, Utensils, Warehouse, Wifi,
} from "lucide-react";

export type PreviewTone = "light" | "dark";

export function DeviceFrame({
  screenshot,
  type = "desktop",
  tone = "light",
  label,
}: {
  screenshot?: string;
  type?: "desktop" | "tablet" | "phone" | "pos" | "kds";
  tone?: PreviewTone;
  label?: string;
}) {
  return (
    <div className={`dl-device dl-device-${type} dl-tone-${tone}`} role="group" aria-label={label ?? "إطار لقطة شاشة"}>
      {screenshot ? (
        <img src={screenshot} alt={label ?? "لقطة نظام"} />
      ) : (
        <div className="dl-device-placeholder">
          <Monitor size={24} aria-hidden="true" />
          <b>لقطة شاشة أصلية مطلوبة</b>
          <span>لن نعرض واجهة نظام وهمية</span>
        </div>
      )}
    </div>
  );
}

export function GlassSurfacePreview({ tone = "light" }: { tone?: PreviewTone }) {
  return (
    <div
      className={`dl-glass-surface dl-tone-${tone}`}
      role="img"
      aria-label="دراسة سطح زجاجي تجريدية؛ ليست أصلًا ثلاثي الأبعاد"
    >
      <div className="dl-glass-surface-grid" aria-hidden="true" />
      <div className="dl-glass-surface-glow dl-glass-surface-glow-a" aria-hidden="true" />
      <div className="dl-glass-surface-glow dl-glass-surface-glow-b" aria-hidden="true" />
      <div className="dl-glass-surface-panel dl-glass-surface-panel-a" aria-hidden="true" />
      <div className="dl-glass-surface-panel dl-glass-surface-panel-b" aria-hidden="true" />
      <span className="dl-glass-surface-label">SURFACE STUDY · NOT A 3D ASSET</span>
    </div>
  );
}

export function BrandSymbolSweep({ tone = "light" }: { tone?: PreviewTone }) {
  return (
    <div className={`dl-brand-sweep dl-tone-${tone}`}>
      <div className="dl-brand-sweep-grid" aria-hidden="true" />
      <div className="dl-brand-sweep-mark">
        <img src="/brand/alfabeta-symbol.webp" alt="رمز ألفا بيتا المعتمد" />
        <span aria-hidden="true" />
      </div>
      <p>اختبار انعكاس ضوئي على الرمز المسطح — دون تغيير هندسته أو ادعاء أنه ثلاثي الأبعاد.</p>
    </div>
  );
}

export function DataConnections({
  tone = "light",
  labels = ["المبيعات", "البيانات", "المخزون", "التقارير"],
}: {
  tone?: PreviewTone;
  labels?: [string, string, string, string];
}) {
  const gradientId = `dl-line-${useId().replace(/:/g, "")}`;
  return (
    <div className={`dl-connections dl-tone-${tone}`} aria-label="مثال توضيحي لاتصالات البيانات">
      <svg viewBox="0 0 520 260" role="img" aria-label="مسارات متصلة بين وحدات العمل">
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1">
            <stop offset="0" stopColor="#2e62ff" /><stop offset="1" stopColor="#00c2d1" />
          </linearGradient>
        </defs>
        <g className="dl-grid-lines">
          {[0, 1, 2, 3, 4, 5].map((n) => <line key={`h-${n}`} x1="30" x2="490" y1={28 + n * 42} y2={28 + n * 42} />)}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <line key={`v-${n}`} x1={30 + n * 58} x2={30 + n * 58} y1="28" y2="238" />)}
        </g>
        <path className="dl-path dl-path-a" d="M100 130 C170 130 170 62 260 62 S350 130 420 130" style={{ stroke: `url(#${gradientId})` }} />
        <path className="dl-path dl-path-b" d="M100 130 C170 130 170 198 260 198 S350 130 420 130" style={{ stroke: `url(#${gradientId})` }} />
        {([
          [100, 130, labels[0]], [260, 62, labels[1]], [260, 198, labels[2]], [420, 130, labels[3]],
        ] as [number, number, string][]).map(([x, y, label], index) => (
          <g className={`dl-node dl-node-${index + 1}`} key={String(label)}>
            <circle cx={x} cy={y} r="25" />
            <circle cx={x} cy={y} r="5" />
            <text x={x} y={y + 43} textAnchor="middle">{label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function PosHardware({
  image,
  imageAlt = "صورة مرجعية لجهاز نقاط بيع؛ ليست من منتجات AlfaBeta",
  tone = "light",
}: {
  image?: string;
  imageAlt?: string;
  tone?: PreviewTone;
}) {
  return (
    <figure className={`dl-hardware-reference dl-tone-${tone}`}>
      {image ? (
        <img src={image} alt={imageAlt} />
      ) : (
        <div className="dl-device-empty">
          <Monitor size={28} aria-hidden="true" />
          <b>صورة جهاز فعلية مطلوبة</b>
          <span>لا يوجد نموذج جهاز مرسوم بديلًا عنها.</span>
        </div>
      )}
      <figcaption>مرجع تصوير مرشح — يلزم اعتماد الصورة قبل استخدامها في الموقع.</figcaption>
    </figure>
  );
}

export function RestaurantEcosystem({ tone = "light" }: { tone?: PreviewTone }) {
  const nodes = [
    { label: "نقاط البيع", icon: CreditCard, className: "a" },
    { label: "شاشة المطبخ", icon: Monitor, className: "b" },
    { label: "جهاز النادل", icon: Tablet, className: "c" },
    { label: "الطباعة", icon: Printer, className: "d" },
  ];
  return (
    <div className={`dl-restaurant dl-tone-${tone}`}>
      <div className="dl-restaurant-core"><Utensils size={28} /><span>تشغيل المطعم</span></div>
      {nodes.map(({ label, icon: Icon, className }) => (
        <div className={`dl-restaurant-node ${className}`} key={label}>
          <Icon size={20} /><span>{label}</span>
        </div>
      ))}
      <svg viewBox="0 0 600 280" aria-hidden="true">
        <path d="M300 140 C245 140 220 72 155 62" /><path d="M300 140 C355 140 380 72 445 62" />
        <path d="M300 140 C245 140 220 208 155 218" /><path d="M300 140 C355 140 380 208 445 218" />
      </svg>
    </div>
  );
}

export function CorporateHero({
  variant = 1,
  screenshot,
}: {
  variant?: 1 | 2 | 3;
  screenshot?: string;
}) {
  if (variant === 2) {
    return (
      <div className="dl-hero dl-hero-2">
        <div className="dl-hero-copy"><span>حلول مؤسسية</span><h3>نظام واحد.<br />عملية أوضح.</h3><button>استعرض التفاصيل <ArrowLeft size={14} /></button></div>
        <div className="dl-hero-screen"><DeviceFrame screenshot={screenshot} label="لقطة نظام مؤسسي" /></div>
      </div>
    );
  }
  if (variant === 3) {
    return (
      <div className="dl-hero dl-hero-3">
        <div className="dl-orbit" aria-hidden="true"><i /><i /><i /></div>
        <div className="dl-hero-copy"><span>بنية عمل مترابطة</span><h3>برمجيات تصل بين الأقسام</h3><button>طلب عرض توضيحي <ChevronLeft size={14} /></button></div>
      </div>
    );
  }
  return (
    <div className="dl-hero dl-hero-1">
      <div className="dl-hero-copy"><span>ALFABETA CORPORATE SYSTEMS</span><h3>تقنية مؤسسية<br />مصممة للعمل</h3><button>محفظة البرمجيات <ArrowLeft size={14} /></button></div>
      <div className="dl-hero-device"><DeviceFrame screenshot={screenshot} label="معاينة تطبيق أعمال" /></div>
    </div>
  );
}

export function CategoryVisual({
  category,
}: {
  category: string;
}) {
  if (category === "restaurant") return <RestaurantEcosystem />;
  if (category === "pos") return <PosHardware />;
  if (category === "connections") return <DataConnections />;
  if (category === "custom-icons") return <IconCollection />;

  const ICONS: Record<string, typeof Warehouse> = {
    warehouse: Warehouse, healthcare: HeartPulse, cybersecurity: ShieldCheck,
    construction: Construction, attendance: CalendarCheck, software: CloudCog,
  };
  const Icon = ICONS[category] ?? Database;
  const labels: Record<string, string[]> = {
    warehouse: ["استلام البضائع", "تحديث المخزون", "مراجعة الحركة"],
    healthcare: ["تنظيم المواعيد", "متابعة الملف", "إدارة الفوترة"],
    cybersecurity: ["إدارة الصلاحيات", "مراجعة السجلات", "حماية الوصول"],
    construction: ["متابعة العقود", "تنظيم الموارد", "مراجعة التقدم"],
    attendance: ["تسجيل الحضور", "تنظيم الورديات", "مراجعة الساعات"],
    software: ["فهم المتطلبات", "تطوير الحل", "دعم التشغيل"],
  };
  return (
    <div className={`dl-category-visual dl-category-${category}`}>
      <div className="dl-category-icon"><Icon size={30} /></div>
      <ol className="dl-category-flow">
        {(labels[category] ?? ["الوحدة 01", "الوحدة 02", "الوحدة 03"]).map((label, index) => (
          <li key={label}><span>{String(index + 1).padStart(2, "0")}</span><b>{label}</b></li>
        ))}
      </ol>
    </div>
  );
}

export function IconCollection({ tone = "light" }: { tone?: PreviewTone }) {
  const icons = [
    { icon: Warehouse, label: "المخازن" }, { icon: CreditCard, label: "نقاط البيع" },
    { icon: HeartPulse, label: "الرعاية الصحية" }, { icon: ReceiptText, label: "الفواتير" },
    { icon: ShieldCheck, label: "الصلاحيات" }, { icon: Construction, label: "المشاريع" },
    { icon: CalendarCheck, label: "الحضور" }, { icon: Database, label: "الأرشفة" },
    { icon: Truck, label: "التوريد" }, { icon: Wifi, label: "الشبكات" },
  ];
  return (
    <div className={`dl-icon-grid dl-tone-${tone}`}>
      {icons.map(({ icon: Icon, label }) => (
        <div key={label}><span><Icon size={22} /></span><b>{label}</b></div>
      ))}
    </div>
  );
}

type WorkflowStep = {
  title: string;
  text: string;
  icon: LucideIcon;
};

const DEFAULT_WORKFLOW_STEPS: WorkflowStep[] = [
    { title: "الطلب", text: "بدء العملية", icon: ClipboardCheck },
    { title: "المراجعة", text: "اعتماد البيانات", icon: ShieldCheck },
    { title: "التنفيذ", text: "متابعة العمل", icon: CircleDollarSign },
    { title: "التقارير", text: "عرض النتيجة", icon: Database },
];

export function WorkflowTabs({
  steps = DEFAULT_WORKFLOW_STEPS,
  initialActive = 0,
}: {
  steps?: WorkflowStep[];
  initialActive?: number;
}) {
  const [active, setActive] = useState(initialActive);
  if (steps.length === 0) return null;
  const activeIndex = Math.min(Math.max(active, 0), steps.length - 1);
  const ActiveIcon = steps[activeIndex].icon;
  return (
    <div className="dl-workflow">
      <div role="tablist" aria-label="خطوات سير العمل">
        {steps.map((step, index) => (
          <button key={step.title} type="button" role="tab" aria-selected={activeIndex === index} onClick={() => setActive(index)}>
            <span>{String(index + 1).padStart(2, "0")}</span>{step.title}
          </button>
        ))}
      </div>
      <div className="dl-workflow-detail" role="tabpanel">
        <ActiveIcon size={28} /><div><b>{steps[activeIndex].title}</b><p>{steps[activeIndex].text}</p></div>
      </div>
    </div>
  );
}
