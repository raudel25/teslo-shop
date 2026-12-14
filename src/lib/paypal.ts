// Client of the PayPal REST API. Every call returns null on any error
// (network, non-2xx response), so callers handle a single failure case.
import type { PayPalOrderStatusResponse } from "@/interfaces/paypal-interface";

export const CURRENCY = "USD";

// A completed capture, from a captured order or from a webhook event.
export interface PayPalCapture {
  id: string;
  status: string;
  invoiceId?: string;
  amount: { currency_code: string; value: string };
}

const ordersUrl = () => process.env.PAYPAL_ORDERS_URL ?? "";

// The other endpoints live on the same host as the orders API.
const apiUrl = (path: string) => new URL(path, ordersUrl()).toString();

const getAccessToken = async (): Promise<string | null> => {
  const credentials = Buffer.from(
    `${process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`,
    "utf-8"
  ).toString("base64");

  try {
    const resp = await fetch(process.env.PAYPAL_OAUTH_URL ?? "", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${credentials}`,
      },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
      cache: "no-store",
    });
    if (!resp.ok) return null;

    const result = await resp.json();
    return result.access_token ?? null;
  } catch (error) {
    return null;
  }
};

const request = async <T>(
  url: string,
  method: "GET" | "POST",
  body?: object
): Promise<T | null> => {
  const token = await getAccessToken();
  if (!token) return null;

  try {
    const resp = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
    });
    if (!resp.ok) return null;

    return await resp.json();
  } catch (error) {
    return null;
  }
};

// Returns the id of the new PayPal order.
export const createCheckoutOrder = async (invoiceId: string, amount: string) =>
  (
    await request<{ id?: string }>(ordersUrl(), "POST", {
      intent: "CAPTURE",
      purchase_units: [
        {
          invoice_id: invoiceId,
          amount: { value: amount, currency_code: CURRENCY },
        },
      ],
    })
  )?.id ?? null;

// Captures an approved PayPal order and returns its completed capture.
export const captureCheckoutOrder = async (
  paypalOrderId: string
): Promise<PayPalCapture | null> => {
  const order = await request<PayPalOrderStatusResponse>(
    `${ordersUrl()}/${encodeURIComponent(paypalOrderId)}/capture`,
    "POST",
    {}
  );

  const unit = order?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.find(
    (c) => c.status === "COMPLETED"
  );
  if (order?.status !== "COMPLETED" || !capture) return null;

  // The capture response omits the invoice id from the purchase unit; each
  // capture carries it.
  return {
    id: capture.id,
    status: capture.status,
    invoiceId: capture.invoice_id,
    amount: capture.amount,
  };
};

// Refunds a capture in full. PayPal may leave the refund PENDING for a
// while; it is still accepted and will complete on its own.
export const refundCapture = async (captureId: string) => {
  const refund = await request<{ status?: string }>(
    apiUrl(`/v2/payments/captures/${encodeURIComponent(captureId)}/refund`),
    "POST",
    {}
  );
  return refund?.status === "COMPLETED" || refund?.status === "PENDING";
};

// Asks PayPal whether a webhook request was signed by PayPal for our
// webhook (PAYPAL_WEBHOOK_ID). Without the id, nothing is accepted.
export const verifyWebhookSignature = async (
  headers: Headers,
  event: unknown
) => {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) return false;

  const result = await request<{ verification_status?: string }>(
    apiUrl("/v1/notifications/verify-webhook-signature"),
    "POST",
    {
      auth_algo: headers.get("paypal-auth-algo"),
      cert_url: headers.get("paypal-cert-url"),
      transmission_id: headers.get("paypal-transmission-id"),
      transmission_sig: headers.get("paypal-transmission-sig"),
      transmission_time: headers.get("paypal-transmission-time"),
      webhook_id: webhookId,
      webhook_event: event,
    }
  );
  return result?.verification_status === "SUCCESS";
};
