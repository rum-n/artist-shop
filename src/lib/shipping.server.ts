import { db } from "@/lib/db";
import {
  parseShippingRates,
  SHIPPING_RATES_KEY,
  ShippingRates,
} from "@/lib/shipping";

/** Server-side read, for the settings endpoint and for checkout pricing. */
export async function getShippingRates(): Promise<ShippingRates> {
  const setting = await db.siteSettings.findUnique({
    where: { key: SHIPPING_RATES_KEY },
  });

  return parseShippingRates(setting?.value);
}
