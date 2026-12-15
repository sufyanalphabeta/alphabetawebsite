import { createRootRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader } from "~/components/SiteHeader";
import { SiteFooter } from "~/components/SiteFooter";
import { EditorialSections } from "~/components/EditorialContent";
import { EditorialContext, loadEditorial } from "~/lib/editorial";
import { mediaUrl } from "~/lib/strapi";

export const Route = createRootRoute({
  loader: loadEditorial,
  staleTime: 60_000,
  component: RootLayout,
  errorComponent: RootError,
});

function RootError() {
  return (
    <main dir="rtl" className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="text-2xl font-bold text-primary-800">تعذّر تحميل المحتوى مؤقتًا</h1>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-6 rounded-lg bg-accent-500 px-6 py-2.5 font-semibold text-white transition-colors hover:bg-accent-600"
      >
        إعادة تحميل الصفحة
      </button>
    </main>
  );
}

function RootLayout() {
  const editorial = Route.useLoaderData();
  const favicon = mediaUrl(editorial.setting?.favicon?.url);
  useEffect(() => {
    if (!favicon) return;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) return;
    const original = icon.href;
    icon.href = favicon;
    return () => { icon.href = original; };
  }, [favicon]);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname === "/design-lab" && import.meta.env.DEV) {
    return <Outlet />;
  }
  return (
    <EditorialContext.Provider value={editorial}>
      <div dir="rtl" lang="ar" className="flex min-h-screen flex-col">
        <a href="#main-content" className="d06-skip-link">تخطَّ إلى المحتوى</a>
        <SiteHeader />
        <div id={pathname === "/" ? undefined : "main-content"} className="flex-1">
          <Outlet />
          <EditorialSections />
        </div>
        <SiteFooter />
      </div>
    </EditorialContext.Provider>
  );
}
