import { editorialHref, useEditorial, type EditorialHero, type EditorialLink } from "~/lib/editorial";
import { responsiveMedia } from "~/lib/responsive-media";
import { mediaUrl } from "~/lib/strapi";
import type { ReactNode } from "react";

export function EditorialAnchor({ link, className }: { link: EditorialLink; className?: string }) {
  const href = editorialHref(link.url);
  if (!href || !link.label_ar?.trim()) return null;
  return <a href={href} className={className} target={link.open_new_tab ? "_blank" : undefined} rel={link.open_new_tab ? "noopener noreferrer" : undefined}>{link.label_ar}</a>;
}

export function EditorialHeroMedia({ hero, priority = false }: { hero?: EditorialHero | null; priority?: boolean }) {
  if (!hero) return null;
  const video = editorialHref(hero.video_url);
  return <>
    {hero.image?.url && <img className="my-5 max-h-72 max-w-full rounded-xl object-contain" {...responsiveMedia(hero.image, "(max-width: 640px) 92vw, 640px")} fetchPriority={priority ? "high" : undefined} alt={hero.image.alternativeText ?? ""} />}
    <div className="flex flex-wrap gap-4">
      <EditorialAnchor link={{ label_ar: hero.cta_primary_label_ar, url: hero.cta_primary_url }} className="ab-button ab-button-primary" />
      <EditorialAnchor link={{ label_ar: hero.cta_secondary_label_ar, url: hero.cta_secondary_url }} className="d06-text-link" />
      {video && <a href={video} className="d06-text-link">مشاهدة الفيديو</a>}
    </div>
  </>;
}

export function EditorialText({ body }: { body: unknown }) {
  if (typeof body === "string" && body.trim()) return <p className="whitespace-pre-line leading-loose">{body}</p>;
  if (!Array.isArray(body)) return null;
  return <div className="space-y-3 leading-loose">{body.map(renderBlock)}</div>;
}

function renderBlock(value: unknown, index: number): ReactNode {
  if (!value || typeof value !== "object") return null;
  const block = value as {
    type?: string; text?: string; bold?: boolean; italic?: boolean; url?: string;
    children?: unknown[]; image?: { url?: string; alternativeText?: string };
    format?: string;
  };
  if (block.type === "text" && typeof block.text === "string") {
    const text = block.bold ? <strong>{block.text}</strong> : block.text;
    return <span key={index}>{block.italic ? <em>{text}</em> : text}</span>;
  }
  const children = Array.isArray(block.children) ? block.children.map(renderBlock) : null;
  switch (block.type) {
    case "heading": return <h3 key={index} className="text-xl font-bold">{children}</h3>;
    case "paragraph": return <p key={index} className="whitespace-pre-line">{children}</p>;
    case "quote": return <blockquote key={index} className="border-s-2 ps-4">{children}</blockquote>;
    case "list": return block.format === "ordered"
      ? <ol key={index} className="list-decimal ps-6">{children}</ol>
      : <ul key={index} className="list-disc ps-6">{children}</ul>;
    case "list-item": return <li key={index}>{children}</li>;
    case "link": {
      const href = editorialHref(block.url);
      return href ? <a key={index} className="d06-text-link" href={href}>{children}</a> : <span key={index}>{children}</span>;
    }
    case "image": {
      const src = mediaUrl(block.image?.url);
      return src ? <img key={index} className="max-h-96 max-w-full rounded-xl object-contain" src={src} alt={block.image?.alternativeText ?? ""} loading="lazy" /> : null;
    }
    default: return null;
  }
}

export function EditorialSections() {
  const { page } = useEditorial();
  return page?.content_zones?.map((block, index) => {
    let content;
    if (block.__component === "sections.text-block" && block.body_ar) {
      content = <EditorialText body={block.body_ar} />;
    } else if (block.__component === "sections.cta-block" && (block.subheading_ar || editorialHref(block.button_url) || editorialHref(block.secondary_url))) {
      content = <>
        {block.subheading_ar && <p>{block.subheading_ar}</p>}
        <EditorialAnchor link={{ label_ar: block.button_label_ar, url: block.button_url }} className="ab-button ab-button-primary" />
        <EditorialAnchor link={{ label_ar: block.secondary_label_ar, url: block.secondary_url }} className="d06-text-link" />
      </>;
    } else if (block.__component === "sections.features-grid" && block.features?.some((item) => item.title_ar)) {
      content = <div className="grid gap-5 sm:grid-cols-2">
        {block.features.filter((item) => item.title_ar).map((item) => <article key={item.id} className="ab-card p-5">
          {item.image?.url && <img {...responsiveMedia(item.image, "(max-width: 640px) 92vw, 400px")} alt={item.image.alternativeText ?? ""} loading="lazy" />}
          <h3 className="font-bold">{item.title_ar}</h3><EditorialText body={item.body_ar} />
        </article>)}
      </div>;
    } else if (block.__component === "sections.stats-block" && block.stats?.some((item) => item.label_ar && item.value)) {
      content = <dl className="grid gap-5 sm:grid-cols-3">
        {block.stats.filter((item) => item.label_ar && item.value).map((item) => <div key={item.id} className="ab-card p-5"><dt>{item.label_ar}</dt><dd className="text-2xl font-bold">{item.value}</dd></div>)}
      </dl>;
    } else if (block.__component === "sections.partners-logos" && block.logos?.some((logo) => logo.url)) {
      content = <div className="flex flex-wrap gap-6">{block.logos.filter((logo) => logo.url).map((logo) => (
        <img key={logo.id} className="h-16 max-w-32 object-contain" {...responsiveMedia(logo, "128px")} alt={logo.alternativeText ?? ""} loading="lazy" />
      ))}</div>;
    } else if (block.__component === "sections.testimonials-block" && block.items?.some((item) => item.quote_ar && item.author_name)) {
      content = <div className="grid gap-5 sm:grid-cols-2">{block.items.filter((item) => item.quote_ar && item.author_name).map((item) => (
        <figure key={item.id} className="ab-card p-5">
          {item.author_photo?.url && <img className="h-12 w-12 rounded-full object-cover" {...responsiveMedia(item.author_photo, "48px")} alt="" loading="lazy" />}
          <blockquote>{item.quote_ar}</blockquote>
          <figcaption>{[item.author_name, item.author_title, item.author_company].filter(Boolean).join(" — ")}</figcaption>
        </figure>
      ))}</div>;
    } else if (block.__component === "sections.contact-form-block" && page.slug !== "contact" && block.heading_ar) {
      content = <a className="d06-text-link" href="/contact">تواصل معنا</a>;
    }
    if (!content) return null;
    const tone = block.__component === "sections.cta-block" && block.background !== "light"
      ? block.background === "dark" ? " bg-slate-900 text-white" : " bg-cta text-white"
      : "";
    return <section key={`${block.__component}-${block.id ?? index}`} className={`d06-section mx-auto max-w-6xl px-5${tone}`}>
      {block.heading_ar && <h2 className="d06-title mb-5">{block.heading_ar}</h2>}
      {content}
    </section>;
  });
}
