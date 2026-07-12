import type { MetadataRoute } from "next";

import { SITE_IS_INDEXABLE, SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: SITE_IS_INDEXABLE
      ? { userAgent: "*", allow: "/" }
      : { userAgent: "*", disallow: "/" },
    sitemap: SITE_IS_INDEXABLE
      ? new URL("/sitemap.xml", SITE_URL).toString()
      : undefined,
  };
}
