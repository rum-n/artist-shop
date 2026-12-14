import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import stripe from '@/lib/stripe';
import { isShippingZone, ZONE_COUNTRIES, ShippingZone } from '@/lib/shipping';
import { getShippingRates } from '@/lib/shipping.server';
import { getShopStatus } from '@/lib/shopStatus.server';

/**
 * `description` is stored as a JSON string of { en, bg }. Handing that to
 * Stripe put raw JSON on the payment page, so it is parsed and reduced to a
 * single line of plain text here.
 */
function checkoutDescription(
  artwork: { description: string; medium: string; year: number },
  locale: string
) {
  let text = '';
  try {
    const parsed = JSON.parse(artwork.description);
    text = parsed?.[locale] || parsed?.en || '';
  } catch {
    text = artwork.description || '';
  }

  const fallback = `${artwork.medium}, ${artwork.year}`;
  const description = (text || fallback).replace(/\s+/g, ' ').trim();

  // Stripe rejects descriptions over 1000 characters.
  return description.length > 500
    ? `${description.slice(0, 497)}...`
    : description;
}

/** Text shown on Stripe's hosted page, in the language the buyer browses in. */
const CHECKOUT_TEXT = {
  en: {
    courierOffice: 'Courier office (optional)',
    shipping: {
      bg: 'Shipping within Bulgaria',
      europe: 'Shipping to Europe',
      americas: 'Shipping to the Americas',
      world: 'International shipping',
    },
  },
  bg: {
    courierOffice: 'Офис на куриер (по желание)',
    shipping: {
      bg: 'Доставка в България',
      europe: 'Доставка до Европа',
      americas: 'Доставка до Америка',
      world: 'Международна доставка',
    },
  },
} satisfies Record<
  string,
  { courierOffice: string; shipping: Record<ShippingZone, string> }
>;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const artworkId = body.artworkId;
    const locale: 'en' | 'bg' = body.locale === 'bg' ? 'bg' : 'en';
    const text = CHECKOUT_TEXT[locale];

    const shippingZone: unknown = body.shippingZone;
    if (!isShippingZone(shippingZone)) {
      return NextResponse.json(
        { message: 'Choose where the artwork should be shipped' },
        { status: 400 }
      );
    }

    // Enforced server-side: the buy buttons are hidden when the shop is
    // closed, but a cached page or a direct request must not get through.
    const shopStatus = await getShopStatus();
    if (shopStatus.closed) {
      return NextResponse.json(
        { message: 'The shop is currently closed' },
        { status: 403 }
      );
    }

    // Get the host from the request headers for URL construction
    const { headers } = request;
    const host = headers.get('host') || 'localhost:3000';
    const protocol = process.env.NODE_ENV === 'production' ? 'https' : 'http';
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `${protocol}://${host}`;

    // Fetch artwork details
    const artwork = await db.artwork.findUnique({
      where: { id: artworkId },
    });

    if (!artwork) {
      return NextResponse.json({ message: 'Artwork not found' }, { status: 404 });
    }

    // A price of 0 means "not priced yet", not "free": without this a buyer
    // could take the painting for the cost of shipping alone.
    if (!artwork.inStock || !(artwork.price > 0)) {
      return NextResponse.json({ message: 'Artwork is not available for purchase' }, { status: 400 });
    }

    const rate = (await getShippingRates())[shippingZone];
    if (!rate.enabled) {
      return NextResponse.json(
        { message: 'Shipping to this destination is not available' },
        { status: 400 }
      );
    }

    // Create Stripe checkout session - omit images entirely for now
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: artwork.title,
              description: checkoutDescription(artwork, locale),
              // Omitting images to avoid URL issues
            },
            unit_amount: Math.round(artwork.price * 100),
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      // Stripe's own page follows the site language rather than the browser's.
      locale,

      /*
       * Without these, Stripe Checkout asks only for an email and a card — which
       * is why there was no step for a name, address or phone. Shipping an
       * original painting needs all of them.
       */
      billing_address_collection: 'required',
      // Only addresses inside the zone that was priced are accepted, so a
      // buyer cannot pay the Bulgarian rate and enter an address abroad.
      shipping_address_collection: {
        allowed_countries: ZONE_COUNTRIES[shippingZone],
      },
      shipping_options: [
        {
          shipping_rate_data: {
            type: 'fixed_amount',
            display_name: text.shipping[shippingZone],
            fixed_amount: {
              amount: Math.round(rate.price * 100),
              currency: 'eur',
            },
          },
        },
      ],
      phone_number_collection: {
        enabled: true,
      },
      // Bulgarian buyers commonly take delivery at a courier's office rather
      // than a street address, so there is somewhere to say which one.
      custom_fields: [
        {
          key: 'courier_office',
          label: { type: 'custom', custom: text.courierOffice },
          type: 'text',
          optional: true,
        },
      ],

      // Locale-prefixed, so the buyer comes back to the language they left.
      success_url: `${baseUrl}/${locale}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/${locale}/artwork/${artwork.slug}`,
      metadata: {
        artworkId: artwork.id,
        shippingZone,
      },
    });

    return NextResponse.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error('Checkout error:', error);
    return NextResponse.json(
      { message: 'Error creating checkout session', error: (error as Error).message },
      { status: 500 }
    );
  }
}