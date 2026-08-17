// FitPattrn — PayMongo Checkout Session creator
// This runs on Vercel's server (NOT in the browser), so the secret key stays private.
// File location in your project:  fitpattrn/app/api/create-payment/route.js
//
// Your PayMongo SECRET key is read from an environment variable you set in the
// Vercel dashboard (Settings → Environment Variables → PAYMONGO_SECRET_KEY).
// Never paste the secret key directly into this file.

import { PRICE_CENTAVOS } from "@/lib/pricing";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));

    const amount = PRICE_CENTAVOS;
    const productName = body.productName || "FitPattrn — Made-to-measure skirt pattern";

    const secret = process.env.PAYMONGO_SECRET_KEY;
    if (!secret) {
      return Response.json(
        { error: "Payment is not configured yet (missing secret key)." },
        { status: 500 }
      );
    }

    // The page the customer returns to after paying / cancelling.
    // Uses the site's own origin so it works on fitpattrn.com automatically.
    const origin =
      request.headers.get("origin") ||
      "https://fitpattrn.com";

    const payload = {
      data: {
        attributes: {
          line_items: [
            {
              name: productName,
              quantity: 1,
              amount: amount,
              currency: "PHP",
            },
          ],
          // Payment methods offered on PayMongo's hosted page.
          // "card" covers all major card types (Visa, Mastercard, Amex, JCB).
          payment_method_types: [
            "card",
            "gcash",
            "paymaya",
            "grab_pay",
            "qrph",
            "dob",
          ],
          success_url: `${origin}/create?paid=1`,
          cancel_url: `${origin}/create?paid=0`,
          send_email_receipt: true,
          show_line_items: true,
          description: "FitPattrn skirt pattern (digital download)",
        },
      },
    };

    const res = await fetch("https://api.paymongo.com/v1/checkout_sessions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // PayMongo uses HTTP Basic auth: the secret key as username, no password.
        Authorization: "Basic " + Buffer.from(secret + ":").toString("base64"),
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      const msg =
        data?.errors?.[0]?.detail || "Could not start the payment. Please try again.";
      return Response.json({ error: msg }, { status: res.status });
    }

    // The hosted checkout page URL to send the customer to, plus the session
    // id — the client hangs onto this and sends it back on return so
    // /api/generate-pattern can verify the payment actually went through
    // before releasing the clean (unwatermarked) PDF.
    const checkoutUrl = data?.data?.attributes?.checkout_url;
    const sessionId = data?.data?.id;
    return Response.json({ checkoutUrl, sessionId });
  } catch (e) {
    return Response.json(
      { error: "Unexpected error starting payment." },
      { status: 500 }
    );
  }
}
