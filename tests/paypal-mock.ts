import { vi } from "vitest";

export const PAYPAL_ID = "PAYPAL-ORDER-1";
export const CAPTURE_ID = "CAPTURE-1";

interface CaptureOptions {
  invoiceId: string;
  value: string;
  currency?: string;
  status?: string;
}

// A PayPal order as returned by the capture endpoint: the invoice id is on
// the capture, not on the purchase unit.
export const capturedOrder = ({
  invoiceId,
  value,
  currency = "USD",
  status = "COMPLETED",
}: CaptureOptions) => ({
  id: PAYPAL_ID,
  status,
  purchase_units: [
    {
      reference_id: "default",
      payments: {
        captures: [
          {
            id: CAPTURE_ID,
            status,
            invoice_id: invoiceId,
            amount: { currency_code: currency, value },
          },
        ],
      },
    },
  ],
});

type Handler = (init?: RequestInit) => unknown;

interface Responses {
  capture?: Handler;
  refund?: Handler;
  verify?: Handler;
  // HTTP status of every endpoint except the token one.
  status?: number;
}

// Fakes the PayPal endpoints the app calls. Each response can be a value or
// a function of the request, called when the endpoint is hit.
export const mockPayPal = ({
  capture,
  refund,
  verify,
  status = 200,
}: Responses = {}) => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const json = (body: unknown, code = status) =>
      new Response(JSON.stringify(body ?? {}), { status: code });

    if (url === process.env.PAYPAL_OAUTH_URL)
      return json({ access_token: "token" }, 200);
    if (url === process.env.PAYPAL_ORDERS_URL) return json({ id: PAYPAL_ID });
    if (url.endsWith("/capture")) return json(await capture?.(init));
    if (url.endsWith("/refund")) return json(await refund?.(init));
    if (url.endsWith("/verify-webhook-signature"))
      return json(await verify?.(init));
    throw new Error(`Unexpected PayPal call: ${url}`);
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

// Calls to an endpoint, e.g. calls(fetchMock, "/capture").
export const calls = (
  fetchMock: ReturnType<typeof mockPayPal>,
  endpoint: string
) => fetchMock.mock.calls.filter(([url]) => url.endsWith(endpoint));
