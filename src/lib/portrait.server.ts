import { db } from "@/lib/db";
import { SITE } from "@/lib/site";

export const PORTRAIT_KEY = "portraitImage";

/**
 * The artist's portrait on the about page and the homepage welcome band. She
 * uploads it in the admin settings; until she does, the bundled photo is used.
 */
export async function getPortraitUrl(): Promise<string> {
  const setting = await db.siteSettings.findUnique({
    where: { key: PORTRAIT_KEY },
  });

  const url = (setting?.value as { url?: string } | null)?.url;
  return url || SITE.portrait;
}
