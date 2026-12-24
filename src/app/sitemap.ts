import type { MetadataRoute } from "next";
import { snapshotUpdatedAt } from "../data/chartData";
import { SITE_URL } from "../lib/metadata";
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL.endsWith("/") ? SITE_URL : `${SITE_URL}/`;
  return ["", "trajectoires/", "methode/", "about/"].map((path) => ({ url: new URL(path, base).href, lastModified: snapshotUpdatedAt }));
}
