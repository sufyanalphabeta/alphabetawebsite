import { useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, Image as ImageIcon } from "lucide-react";
import {
  PRODUCT_ACTIVITY_FILTERS,
  PUBLISHED_PRODUCT_SEED,
  PUBLISHED_SOFTWARE_SOURCE,
} from "./publishedProductSeed";

const ACTIVITY_GLASS_ASSET: Partial<
  Record<(typeof PUBLISHED_PRODUCT_SEED)[number]["activity"], string>
> = {
  trade: "/design-assets/glass-technology/glass-database.svg",
  enterprise: "/design-assets/glass-technology/glass-sphere.svg",
  health: "/design-assets/glass-technology/glass-cybersecurity-shield.svg",
  construction: "/design-assets/glass-technology/layered-glass-platforms.svg",
  archive: "/design-assets/glass-technology/glass-database.svg",
  workforce: "/design-assets/glass-technology/layered-glass-platforms.svg",
  restaurants: "/design-assets/glass-technology/glass-sphere.svg",
};

type PreviewTone = "light" | "dark";
type Composition = "image-led" | "editorial" | "full-bleed";

const COMPOSITIONS: { id: Composition; label: string }[] = [
  { id: "image-led", label: "صورة قيادية" },
  { id: "editorial", label: "تحرير مؤسسي" },
  { id: "full-bleed", label: "صورة ممتدة" },
];

export function IndustrySeedGallery() {
  const [activity, setActivity] = useState<(typeof PRODUCT_ACTIVITY_FILTERS)[number]["id"]>(
    "all",
  );
  const [tone, setTone] = useState<PreviewTone>("light");
  const [composition, setComposition] = useState<Composition>("image-led");
  const [selectedSlug, setSelectedSlug] = useState(PUBLISHED_PRODUCT_SEED[0]?.slug ?? "");

  const visibleProducts = useMemo(
    () =>
      activity === "all"
        ? PUBLISHED_PRODUCT_SEED
        : PUBLISHED_PRODUCT_SEED.filter((product) => product.activity === activity),
    [activity],
  );
  const selectedProduct =
    visibleProducts.find((product) => product.slug === selectedSlug) ?? visibleProducts[0];

  const selectActivity = (nextActivity: typeof activity) => {
    setActivity(nextActivity);
    const firstProduct =
      nextActivity === "all"
        ? PUBLISHED_PRODUCT_SEED[0]
        : PUBLISHED_PRODUCT_SEED.find((product) => product.activity === nextActivity);
    if (firstProduct) setSelectedSlug(firstProduct.slug);
  };

  const cycleComposition = () => {
    const currentIndex = COMPOSITIONS.findIndex((item) => item.id === composition);
    setComposition(COMPOSITIONS[(currentIndex + 1) % COMPOSITIONS.length].id);
  };

  return (
    <section
      className="dl-seed-gallery"
      data-tone={tone}
      aria-label="معرض مشاهد الأنشطة والمنتجات"
    >
      <div className="dl-seed-notice">
        <div>
          <strong>مشاهد تسويقية مبنية على محفظة ألفا بيتا</strong>
          <p>
            اختر نشاطًا وصورة مرجعية لتجربة تكوينات مختلفة. الصور من Pexels ومرشحة للمعاينة
            فقط؛ ليست لقطات من أنظمة AlfaBeta ولا أصولًا معتمدة للموقع.
          </p>
        </div>
        <a href={PUBLISHED_SOFTWARE_SOURCE} target="_blank" rel="noreferrer">
          فتح المحفظة المنشورة
        </a>
      </div>

      <div className="dl-seed-controls">
        <div className="dl-seed-filters" role="group" aria-label="تصفية الأنشطة">
          {PRODUCT_ACTIVITY_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={activity === filter.id ? "is-active" : ""}
              aria-pressed={activity === filter.id}
              onClick={() => selectActivity(filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <div className="dl-seed-tone-controls" role="group" aria-label="خلفية المعاينة">
          <button
            type="button"
            className={tone === "light" ? "is-active" : ""}
            aria-pressed={tone === "light"}
            onClick={() => setTone("light")}
          >
            فاتح
          </button>
          <button
            type="button"
            className={tone === "dark" ? "is-active" : ""}
            aria-pressed={tone === "dark"}
            onClick={() => setTone("dark")}
          >
            داكن
          </button>
        </div>
      </div>

      <div className="dl-campaign-layout-controls" role="group" aria-label="تكوين الصورة">
        {COMPOSITIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={composition === item.id}
            className={composition === item.id ? "is-active" : ""}
            onClick={() => setComposition(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="dl-seed-result-count" aria-live="polite">
        {visibleProducts.length} منتجًا في هذه المعاينة
      </p>

      {selectedProduct && (
        <>
          <div
            key={selectedProduct.slug}
            className={`dl-campaign-stage dl-campaign-${composition}`}
            data-tone={tone}
            data-activity={selectedProduct.activity}
            aria-label={`معاينة ${selectedProduct.title}`}
          >
            <div className="dl-campaign-photo">
              <img src={selectedProduct.image} alt={selectedProduct.imageAlt} />
              {ACTIVITY_GLASS_ASSET[selectedProduct.activity] && (
                <img
                  className="dl-campaign-glass-object"
                  src={ACTIVITY_GLASS_ASSET[selectedProduct.activity]}
                  alt=""
                  aria-hidden="true"
                />
              )}
              <span className="dl-campaign-candidate">Candidate · صورة مرجعية</span>
              <span className="dl-campaign-activity">{selectedProduct.activityLabel}</span>
              <div className="dl-campaign-light-sweep" aria-hidden="true" />
            </div>
            <div className="dl-campaign-copy">
              <p className="dl-campaign-eyebrow">ALFABETA / PRODUCT STORY</p>
              <span className="dl-campaign-category">{selectedProduct.activityLabel}</span>
              <h2>{selectedProduct.title}</h2>
              <p className="dl-campaign-summary">{selectedProduct.summary}</p>
              <div className="dl-campaign-image-disclaimer">
                <ImageIcon size={16} aria-hidden="true" />
                <span>صورة نشاط مرشحة — لا تمثل واجهة أو جهازًا أو عميلًا للنظام.</span>
              </div>
              <button type="button" className="dl-campaign-cycle" onClick={cycleComposition}>
                جرّب تكوينًا آخر <ArrowLeft size={15} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="dl-campaign-photo-facts">
            <span>المصور: {selectedProduct.creator}</span>
            <span>الأبعاد الأصلية: {selectedProduct.dimensions}px</span>
            <span>الترخيص: Pexels License · مجاني للاستخدام التجاري</span>
            <code>{selectedProduct.image}</code>
            <a href={selectedProduct.photoSource} target="_blank" rel="noreferrer">
              مصدر الصورة <ChevronLeft size={13} aria-hidden="true" />
            </a>
          </div>

          <div className="dl-campaign-picker" role="group" aria-label="اختيار المنتج للمعاينة">
            {visibleProducts.map((product) => (
              <button
                key={product.slug}
                type="button"
                className={selectedProduct.slug === product.slug ? "is-active" : ""}
                aria-pressed={selectedProduct.slug === product.slug}
                onClick={() => setSelectedSlug(product.slug)}
              >
                <img src={product.image} alt="" loading="lazy" decoding="async" />
                <span>{product.title}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <details className="dl-seed-asset-library">
        <summary>استعراض كل الصور المرشحة ومصادرها</summary>
        <div className="dl-seed-grid">
          {visibleProducts.map((product) => (
            <article className="dl-seed-card" key={product.slug}>
              <div className="dl-seed-image">
                <img
                  src={product.image}
                  alt={product.imageAlt}
                  loading="lazy"
                  decoding="async"
                />
                <span className="dl-seed-candidate">Candidate</span>
                <span className="dl-seed-image-note">مرجع بصري — ليس لقطة نظام</span>
              </div>
              <div className="dl-seed-card-body">
                <div className="dl-seed-product-heading">
                  <span>{product.activityLabel}</span>
                  <h3>{product.title}</h3>
                  <p lang="en" dir="ltr">{product.englishTitle}</p>
                </div>
                <p className="dl-seed-summary">{product.summary}</p>
                {product.note && <p className="dl-seed-note">{product.note}</p>}
                <div className="dl-seed-meta">
                  <span>المصور: {product.creator}</span>
                  <span>الأبعاد: {product.dimensions}px</span>
                  <span>الترخيص: Pexels License · مجاني للاستخدام التجاري</span>
                  <code>{product.image}</code>
                </div>
                <div className="dl-seed-links">
                  <button type="button" onClick={() => setSelectedSlug(product.slug)}>
                    معاينة التركيبة
                  </button>
                  <a href={product.photoSource} target="_blank" rel="noreferrer">
                    مصدر الصورة
                  </a>
                  <a href="https://www.pexels.com/license/" target="_blank" rel="noreferrer">
                    شروط الترخيص
                  </a>
                  <a
                    href={`https://alphabeta.com.ly/software/${product.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    صفحة المنتج المنشورة
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </details>

      <p className="dl-seed-license">
        تم تنزيل الصور محليًا من Pexels. شروط الاستخدام ومراجع المصورين محفوظة في{" "}
        <code>public/design-assets/industry-photography/ASSET-LICENSES.txt</code>.
      </p>
    </section>
  );
}
