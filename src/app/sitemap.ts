import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://mazadnaa.vercel.app";
  const routes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/ar`, lastModified: new Date(), changeFrequency: "hourly", priority: 1.0 },
    { url: `${baseUrl}/en`, lastModified: new Date(), changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/ar/search`, lastModified: new Date(), changeFrequency: "hourly", priority: 0.8 },
    { url: `${baseUrl}/ar/privacy`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/ar/terms`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    const supabase = await createClient();
    const { data: auctions } = await supabase
      .from("auctions")
      .select("id, created_at")
      .eq("status", "open")
      .limit(200);

    for (const a of auctions ?? []) {
      routes.push({
        url: `${baseUrl}/ar/auctions/${a.id}`,
        lastModified: new Date(a.created_at as string),
        changeFrequency: "always",
        priority: 0.9,
      });
    }
  } catch {
    // Fallback to static routes if DB unreachable at build time
  }

  return routes;
}
