import type { MetadataRoute } from "next";

/**
 * Internal CRM: nothing here should be crawled or indexed. In particular,
 * crawlers must not follow /inbound (chat entry) or /c/<token> (private chats).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: "/",
    },
  };
}
