import type { Core } from "@strapi/strapi";

export async function bootstrapApiTokens(strapi: Core.Strapi) {
  try {
    const TOKEN_NAME = "Frontend Read-Only";

    const existing = await strapi.db
      .query("admin::api-token")
      .findOne({ where: { name: TOKEN_NAME } });

    if (existing) {
      strapi.log.info("[bootstrap:api-tokens] ✓ Tokens ready (existing token kept)");
      return;
    }

    const svc = strapi.service("admin::api-token") as {
      create(
        attributes: Record<string, unknown>,
        callingUser?: unknown
      ): Promise<{ accessKey: string }>;
    };

    await svc.create({
      name: TOKEN_NAME,
      description: "Read-only Content API token; keep the secret server-side.",
      kind: "content-api",
      type: "read-only",
      lifespan: null,
    });

    strapi.log.info("[bootstrap:api-tokens] ✓ Read-only token created; secret intentionally not logged");
  } catch (err) {
    strapi.log.warn(`[bootstrap:api-tokens] ⚠ ${String(err)}`);
  }
}
