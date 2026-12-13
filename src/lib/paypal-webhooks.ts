// Handlers of the PayPal webhook events (src/app/api/webhooks/paypal). They
// are idempotent: an event handled twice changes nothing the second time.
import {
  captureMatchesOrder,
  markAsPaid,
  markAsRefunded,
  orderLinesInclude,
} from "@/lib/payments";
import { refundCapture, type PayPalCapture } from "@/lib/paypal";
import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export interface PayPalWebhookEvent {
  id: string;
  event_type: string;
  resource: Record<string, any>;
}

export async function handlePayPalEvent(event: PayPalWebhookEvent) {
  switch (event.event_type) {
    case "PAYMENT.CAPTURE.COMPLETED":
      return captureCompleted(event.resource);
    case "PAYMENT.CAPTURE.REFUNDED":
      return captureRefunded(event.resource);
  }
}

// The checkout marks orders as paid when it captures them. This covers a
// capture whose confirmation never reached us (the server failed after
// capturing, or the buyer closed the tab).
async function captureCompleted(resource: Record<string, any>) {
  const capture: PayPalCapture = {
    id: resource.id,
    status: resource.status,
    invoiceId: resource.invoice_id,
    amount: resource.amount,
  };
  const paypalOrderId = resource.supplementary_data?.related_ids?.order_id;

  const order = paypalOrderId
    ? await prisma.order.findFirst({
        where: { transactionId: paypalOrderId },
        include: orderLinesInclude,
      })
    : null;
  if (!order) return console.error("PayPal capture of an unknown order", capture.id);

  if (!captureMatchesOrder(capture, order))
    return console.error("PayPal capture doesn't match the order", order.id, capture);

  if (order.status === "pending") await markAsPaid(order.id, capture.id);

  // The reservation ended and its units went back to stock before the
  // payment was confirmed: the order can't be fulfilled, so the money is
  // returned. Throwing makes PayPal retry the event if the refund fails.
  if (order.status === "cancelled" && !order.paypalCaptureId) {
    if (!(await refundCapture(capture.id)))
      throw new Error(`Couldn't refund capture ${capture.id}`);

    await prisma.order.update({
      where: { id: order.id },
      data: {
        paypalCaptureId: capture.id,
        events: {
          create: {
            status: "cancelled",
            note: "Payment received after the cancellation, refunded",
          },
        },
      },
    });
  }

  revalidatePath(`/orders/${order.id}`);
}

// A refund made from the store or from the PayPal dashboard.
async function captureRefunded(resource: Record<string, any>) {
  // The refund links to its capture: .../v2/payments/captures/<id>
  const captureUrl: string | undefined = resource.links?.find(
    (link: { rel: string }) => link.rel === "up"
  )?.href;
  const captureId = captureUrl?.split("/").pop();

  const order = captureId
    ? await prisma.order.findFirst({ where: { paypalCaptureId: captureId } })
    : null;
  if (!order) return console.error("PayPal refund of an unknown capture", captureId);

  await markAsRefunded(order.id, "Refunded in PayPal");
  revalidatePath(`/orders/${order.id}`);
}
