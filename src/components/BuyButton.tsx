"use client";
import { useEffect, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { useTranslations, useLocale } from "next-intl";
import { formatPrice } from "@/lib/price";
import {
  isShippingZone,
  parseShippingRates,
  SHIPPING_ZONES,
  ShippingRates,
  ShippingZone,
} from "@/lib/shipping";

// Initialize Stripe
const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!
);

/*
 * The shop page renders one button per artwork; they share a single request
 * for the rates rather than each fetching its own copy.
 */
let ratesPromise: Promise<ShippingRates> | null = null;
function loadShippingRates() {
  ratesPromise ??= fetch("/api/settings/shipping")
    .then((response) => response.json())
    .then((data) => parseShippingRates(data.rates))
    .catch((error) => {
      ratesPromise = null;
      throw error;
    });
  return ratesPromise;
}

export default function BuyButton({
  artworkId,
  inStock,
}: {
  artworkId: string;
  inStock: boolean;
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [rates, setRates] = useState<ShippingRates | null>(null);
  const t = useTranslations("BuyButton");
  const locale = useLocale();
  // Bulgarian visitors almost always ship within Bulgaria; everyone else
  // chooses, so nobody pays a rate for the wrong destination by default.
  const [zone, setZone] = useState<ShippingZone | "">(
    locale === "bg" ? "bg" : ""
  );

  useEffect(() => {
    if (!inStock) return;
    loadShippingRates()
      .then(setRates)
      .catch((error) => console.error("Error loading shipping rates:", error));
  }, [inStock]);

  const enabledZones = SHIPPING_ZONES.filter((z) => rates?.[z].enabled);

  // Drop a preselection the artist has since disabled.
  useEffect(() => {
    if (rates && zone && !rates[zone].enabled) {
      setZone("");
    }
  }, [rates, zone]);

  const handlePurchase = async () => {
    if (!zone) return;
    setIsLoading(true);

    try {
      // 1. Create checkout session on server
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artworkId, locale, shippingZone: zone }),
      });

      if (!response.ok) {
        throw new Error(`Checkout failed with status ${response.status}`);
      }

      const { sessionId } = await response.json();

      // 2. Use Stripe to redirect to checkout
      const stripe = await stripePromise;
      if (!stripe) throw new Error("Failed to load Stripe");

      // Redirect to Stripe checkout
      const { error } = await stripe.redirectToCheckout({ sessionId });

      if (error) {
        console.error("Stripe redirect error:", error);
        alert(t("error"));
      }
    } catch (error) {
      console.error("Error initiating checkout:", error);
      alert(t("error"));
    } finally {
      setIsLoading(false);
    }
  };

  if (!inStock) {
    return (
      <button
        disabled
        className="w-full py-3 px-6 bg-primary-300 cursor-not-allowed text-white"
      >
        {t("soldOut")}
      </button>
    );
  }

  const zoneLabel = (z: ShippingZone) => {
    const price = rates?.[z].price ?? 0;
    return `${t(`zones.${z}`)} — ${
      price > 0 ? formatPrice(price, locale) : t("free")
    }`;
  };

  return (
    <div className="w-full">
      <label className="block mb-3">
        <span className="block text-menu text-ink/60 mb-1">
          {t("shipTo")}
        </span>
        <select
          value={zone}
          onChange={(e) =>
            setZone(isShippingZone(e.target.value) ? e.target.value : "")
          }
          disabled={!rates || isLoading}
          className="w-full border border-line bg-white px-3 py-2"
        >
          <option value="" disabled>
            {t("chooseDestination")}
          </option>
          {enabledZones.map((z) => (
            <option key={z} value={z}>
              {zoneLabel(z)}
            </option>
          ))}
        </select>
      </label>
      <button
        onClick={handlePurchase}
        disabled={!zone || isLoading}
        className="w-full py-3 px-6 cursor-pointer bg-ink hover:opacity-80 transition-opacity text-white disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isLoading ? t("processing") : t("text")}
      </button>
    </div>
  );
}
