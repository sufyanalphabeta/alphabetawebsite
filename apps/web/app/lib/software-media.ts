import type { StrapiImage } from "./types";

export function getAuthenticProductScreenshots(
  productSlug: string,
  screenshots: StrapiImage[] | null | undefined,
): StrapiImage[] {
  return (screenshots ?? []).filter((image) => {
    const name = image.name ?? "";
    return ![1, 2, 3].some((number) =>
      name === `${productSlug}-screen-${number}.svg` ||
      name === `${productSlug}-screenshot-${number}.svg`
    );
  });
}
