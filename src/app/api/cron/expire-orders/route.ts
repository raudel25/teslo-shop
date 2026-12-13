import { expireReservations } from "@/lib/reservations";

export const dynamic = "force-dynamic";

// Called by Vercel Cron (vercel.json), which sends CRON_SECRET as a bearer
// token. Placing an order and viewing one already expire reservations; this
// returns the stock of abandoned orders even when nobody is buying.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Unauthorized", { status: 401 });

  return Response.json({ expired: await expireReservations() });
}
