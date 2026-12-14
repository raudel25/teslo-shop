import { Prisma } from "@prisma/client";
import { verifyWebhookSignature } from "@/lib/paypal";
import {
  handlePayPalEvent,
  type PayPalWebhookEvent,
} from "@/lib/paypal-webhooks";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

// PayPal webhook (PAYPAL_WEBHOOK_ID). PayPal retries an event until it gets
// a 2xx: handled events are recorded so retries are ignored, and an event
// whose handling fails is forgotten so its retry handles it again.
export async function POST(request: Request) {
  let event: PayPalWebhookEvent;
  try {
    event = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  if (!(await verifyWebhookSignature(request.headers, event)))
    return new Response("Invalid signature", { status: 401 });

  try {
    await prisma.webhookEvent.create({
      data: { id: event.id, type: event.event_type },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return Response.json({ duplicate: true });
    throw error;
  }

  try {
    await handlePayPalEvent(event);
  } catch (error) {
    console.error("PayPal webhook failed", event.id, error);
    await prisma.webhookEvent.delete({ where: { id: event.id } });
    return new Response("Handler failed", { status: 500 });
  }

  return Response.json({ received: true });
}
