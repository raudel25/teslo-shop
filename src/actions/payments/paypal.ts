"use server";

import { ApiResponse } from "@/interfaces";
import { PayPalOrderStatusResponse } from "@/interfaces/paypal-interface";
import { getSessionUser } from "@/lib/auth-guard";
import { transitionOrder } from "@/lib/order-status";
import prisma from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { centsToAmount, getOrderTotalCents } from "@/utils";
import { revalidatePath } from "next/cache";

const CURRENCY = "USD";

interface OrderWithLines {
  tax: Prisma.Decimal;
  orderProducts: { price: Prisma.Decimal; quantity: number }[];
}

const getTotalCents = (order: OrderWithLines) =>
  getOrderTotalCents(
    order.orderProducts.map((p) => ({ ...p, price: p.price.toNumber() })),
    order.tax.toNumber()
  );

// The PayPal order is created on the server so the client can't choose the
// amount: it's always computed from the prices stored in the order.
export async function createPayPalOrder(
  orderId: string
): Promise<ApiResponse<string>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: user.id },
    include: { orderProducts: { select: { price: true, quantity: true } } },
  });

  if (!order) return { ok: false, message: "Not found order" };
  if (order.paidAt) return { ok: false, message: "The order is already paid" };

  const authToken = await getPayPalBearerToken();
  if (!authToken)
    return { ok: false, message: "Cant not get authentication token" };

  const totalCents = getTotalCents(order);

  const paypalOrderId = await createPayPalCheckoutOrder(
    order.id,
    centsToAmount(totalCents),
    authToken
  );
  if (!paypalOrderId)
    return { ok: false, message: "Cant not create the PayPal order" };

  await prisma.order.update({
    where: { id: order.id },
    data: { transactionId: paypalOrderId },
  });

  return { ok: true, value: paypalOrderId };
}

export async function paypalCheckPayment(
  paypalTransactionId: string
): Promise<ApiResponse<{}>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Unauthorized" };

  // Look the order up by the PayPal id we stored, never by the invoice_id
  // reported back by PayPal (it's set when the PayPal order is created).
  const order = await prisma.order.findFirst({
    where: { transactionId: paypalTransactionId, userId: user.id },
    include: { orderProducts: { select: { price: true, quantity: true } } },
  });

  if (!order) return { ok: false, message: "Not found order" };
  if (order.paidAt) return { ok: true };

  const authToken = await getPayPalBearerToken();

  if (!authToken) {
    return {
      ok: false,
      message: "Cant not get authentication token",
    };
  }

  const resp = await verifyPayPalPayment(paypalTransactionId, authToken);

  if (!resp) {
    return {
      ok: false,
      message: "Cant not verified the payment",
    };
  }

  const purchaseUnit = resp.purchase_units?.[0];
  const capture = purchaseUnit?.payments?.captures?.find(
    (c) => c.status === "COMPLETED"
  );

  if (resp.status !== "COMPLETED" || !capture) {
    return {
      ok: false,
      message: "Not yet paid on PayPal",
    };
  }

  const expectedCents = getTotalCents(order);
  const paidCents = Math.round(Number(capture.amount.value) * 100);

  if (
    purchaseUnit.invoice_id !== order.id ||
    capture.amount.currency_code !== CURRENCY ||
    paidCents !== expectedCents
  ) {
    return {
      ok: false,
      message: "The payment does not match the order",
    };
  }

  await prisma.$transaction((tx) =>
    transitionOrder(tx, order.id, "paid", { data: { paidAt: new Date() } })
  );

  revalidatePath(`/orders/${order.id}`);

  return { ok: true };
}

const getPayPalBearerToken = async (): Promise<string | null> => {
  const PAYPAL_CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
  const PAYPAL_SECRET = process.env.PAYPAL_SECRET;
  const oauth2Url = process.env.PAYPAL_OAUTH_URL ?? "";

  const base64Token = Buffer.from(
    `${PAYPAL_CLIENT_ID}:${PAYPAL_SECRET}`,
    "utf-8"
  ).toString("base64");

  const myHeaders = new Headers();
  myHeaders.append("Content-Type", "application/x-www-form-urlencoded");
  myHeaders.append("Authorization", `Basic ${base64Token}`);

  const urlencoded = new URLSearchParams();
  urlencoded.append("grant_type", "client_credentials");

  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: urlencoded,
  };

  try {
    const resp = await fetch(oauth2Url, {
      ...requestOptions,
      cache: "no-store",
    });
    if (!resp.ok) return null;

    const result = await resp.json();
    return result.access_token ?? null;
  } catch (error) {
    return null;
  }
};

const createPayPalCheckoutOrder = async (
  orderId: string,
  amount: string,
  bearerToken: string
): Promise<string | null> => {
  const myHeaders = new Headers();
  myHeaders.append("Content-Type", "application/json");
  myHeaders.append("Authorization", `Bearer ${bearerToken}`);

  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          invoice_id: orderId,
          amount: { value: amount, currency_code: CURRENCY },
        },
      ],
    }),
  };

  try {
    const resp = await fetch(process.env.PAYPAL_ORDERS_URL ?? "", {
      ...requestOptions,
      cache: "no-store",
    });
    if (!resp.ok) return null;

    const result = await resp.json();
    return result.id ?? null;
  } catch (error) {
    return null;
  }
};

const verifyPayPalPayment = async (
  paypalTransactionId: string,
  bearerToken: string
): Promise<PayPalOrderStatusResponse | null> => {
  const paypalOrderUrl = `${process.env.PAYPAL_ORDERS_URL}/${paypalTransactionId}`;

  const myHeaders = new Headers();
  myHeaders.append("Authorization", `Bearer ${bearerToken}`);

  const requestOptions = {
    method: "GET",
    headers: myHeaders,
  };

  try {
    const resp = await fetch(paypalOrderUrl, {
      ...requestOptions,
      cache: "no-store",
    });
    if (!resp.ok) return null;

    return await resp.json();
  } catch (error) {
    return null;
  }
};
