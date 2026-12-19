import { responsiveMedia } from "~/lib/responsive-media";
import { EditorialText } from "~/components/EditorialContent";
import { createFileRoute } from "@tanstack/react-router";
import { Compass, Target } from "lucide-react";
import { getSingle } from "~/lib/strapi";
import { useSeo } from "~/lib/seo";
import { Card, Container, EmptyState, PageHero, StatTile } from "~/components/ui";
import type { CompanyProfile } from "~/lib/types";

export const Route = createFileRoute("/about")({
  loader: async () => {
    const res = await getSingle<CompanyProfile>("company-profile", { "populate[hero_image]": "true" });
    return { profile: res.data };
  },
  component: AboutPage,
});

function AboutPage() {
  const { profile } = Route.useLoaderData();

  useSeo({
    title:       "من نحن | ألفا بيتا",
  });

  return (
    <main>
      <PageHero
        title="من نحن"
        titleEn="ABOUT ALPHABETA"

      />

      <Container className="max-w-4xl py-14">
        {profile?.hero_image?.url && <img {...responsiveMedia(profile.hero_image, "(max-width: 640px) 92vw, 640px")} alt={profile.hero_image.alternativeText ?? ""} className="mb-8 max-h-72 rounded-xl object-contain" />}
        <EditorialText body={profile?.about_ar} />
        <EditorialText body={profile?.values_ar} />
        {/* Stats */}
        {(profile?.founded_year || profile?.employee_count || profile?.headquarters_ar) && (
          <div className="mb-12 grid grid-cols-2 gap-6 sm:grid-cols-3">
            {profile.founded_year && <StatTile value={String(profile.founded_year)} label="سنة التأسيس" />}
            {profile.employee_count && <StatTile value={String(profile.employee_count)} label="موظف متخصص" />}
            {profile.headquarters_ar && <StatTile value={profile.headquarters_ar} label="المقر الرئيسي" />}
          </div>
        )}

        {/* Vision & Mission */}
        {profile ? (
          <div className="grid gap-6 md:grid-cols-2">
            {profile.vision_ar && (
              <Card className="p-7">
                <Compass size={24} className="text-royal-500" />
                <h2 className="mt-3 text-xl font-bold text-primary-900">رؤيتنا</h2>
                <p className="mt-2 leading-loose text-slate-600">{profile.vision_ar}</p>
              </Card>
            )}
            {profile.mission_ar && (
              <Card className="p-7">
                <Target size={24} className="text-primary-600" />
                <h2 className="mt-3 text-xl font-bold text-primary-900">رسالتنا</h2>
                <p className="mt-2 leading-loose text-slate-600">{profile.mission_ar}</p>
              </Card>
            )}
          </div>
        ) : (
          <EmptyState message="لا توجد بيانات متاحة حالياً" />
        )}
      </Container>
    </main>
  );
}
