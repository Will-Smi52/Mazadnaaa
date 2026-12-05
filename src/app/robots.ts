import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://mazadnaa.vercel.app";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/ar", "/en", "/ar/auctions/", "/en/auctions/", "/ar/search", "/en/search"],
        disallow: ["/ar/admin", "/en/admin", "/ar/account", "/en/account", "/api/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
