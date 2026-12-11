import type Stripe from "stripe";

type Country =
  Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry;

/**
 * Hosted Stripe Checkout cannot reprice shipping once the buyer has typed an
 * address, so the buyer picks a destination zone before checkout. The session
 * then charges that zone's rate and accepts addresses only inside it, which
 * keeps the price paid and the place shipped to consistent.
 */
export const SHIPPING_ZONES = ["bg", "europe", "americas", "world"] as const;
export type ShippingZone = (typeof SHIPPING_ZONES)[number];

/**
 * Stripe has no "everywhere" option, so each zone's list is explicit — extend
 * it if the artist starts shipping somewhere not named here.
 */
export const ZONE_COUNTRIES: Record<ShippingZone, Country[]> = {
  bg: ["BG"],
  europe: [
    // EU / EEA
    "AT", "BE", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
    "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI",
    "ES", "SE", "IS", "LI", "NO",
    // Rest of Europe
    "AL", "BA", "CH", "GB", "MD", "ME", "MK", "RS", "TR", "UA",
  ],
  americas: ["US", "CA", "MX", "BR"],
  world: ["AU", "IL", "JP", "KR", "NZ", "SG", "ZA"],
};

export type ShippingRate = {
  /** In euro, like every other price on the site. */
  price: number;
  /** A disabled zone is not offered at checkout at all. */
  enabled: boolean;
};

export type ShippingRates = Record<ShippingZone, ShippingRate>;

export const SHIPPING_RATES_KEY = "shippingRates";

/** Until the artist sets prices, every zone ships free, as before. */
export const DEFAULT_SHIPPING_RATES: ShippingRates = {
  bg: { price: 0, enabled: true },
  europe: { price: 0, enabled: true },
  americas: { price: 0, enabled: true },
  world: { price: 0, enabled: true },
};

export function isShippingZone(value: unknown): value is ShippingZone {
  return (
    typeof value === "string" &&
    (SHIPPING_ZONES as readonly string[]).includes(value)
  );
}

/** Tolerates a missing or partial settings row; bad values fall back. */
export function parseShippingRates(value: unknown): ShippingRates {
  const raw = (value ?? {}) as Partial<Record<string, Partial<ShippingRate>>>;
  const rates = {} as ShippingRates;

  for (const zone of SHIPPING_ZONES) {
    const entry = raw[zone];
    const price = Number(entry?.price);
    rates[zone] = {
      price:
        Number.isFinite(price) && price >= 0
          ? Math.round(price * 100) / 100
          : DEFAULT_SHIPPING_RATES[zone].price,
      enabled:
        typeof entry?.enabled === "boolean"
          ? entry.enabled
          : DEFAULT_SHIPPING_RATES[zone].enabled,
    };
  }

  return rates;
}
