import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/requireAdmin";
import { parseShippingRates, SHIPPING_RATES_KEY } from "@/lib/shipping";
import { getShippingRates } from "@/lib/shipping.server";

// Public: the artwork page shows the rate for each destination before checkout.
export async function GET() {
  try {
    return NextResponse.json({ rates: await getShippingRates() });
  } catch (error) {
    console.error("Error fetching shipping rates:", error);
    return NextResponse.json(
      { message: "Failed to fetch shipping rates" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = await requireAdmin();
    if (denied) {
      return denied;
    }

    const body = await request.json();
    const rates = parseShippingRates(body.rates);

    if (!Object.values(rates).some((rate) => rate.enabled)) {
      return NextResponse.json(
        { message: "At least one shipping destination must be enabled" },
        { status: 400 }
      );
    }

    await db.siteSettings.upsert({
      where: { key: SHIPPING_RATES_KEY },
      update: { value: rates, updatedAt: new Date() },
      create: { key: SHIPPING_RATES_KEY, value: rates },
    });

    return NextResponse.json({ rates });
  } catch (error) {
    console.error("Error updating shipping rates:", error);
    return NextResponse.json(
      { message: "Failed to update shipping rates" },
      { status: 500 }
    );
  }
}
