import { mediaUrl } from "./strapi";
import type { StrapiImage } from "./types";

export function responsiveMedia(image: StrapiImage, sizes: string) {
  const src = mediaUrl(image.url) ?? undefined;
  const candidates = new Map<number, string>();
  for (const format of Object.values(image.formats ?? {})) {
    const url = mediaUrl(format.url);
    if (url && format.width > 0) candidates.set(format.width, url);
  }
  if (!src || candidates.size === 0) return { src, width: image.width, height: image.height };
  if (image.width > 0 && !candidates.has(image.width)) candidates.set(image.width, src);
  const sorted = [...candidates].sort(([a], [b]) => a - b);
  return {
    src,
    width: image.width,
    height: image.height,
    sizes,
    srcSet: sorted.map(([width, url]) => `${url} ${width}w`).join(", "),
  };
}
