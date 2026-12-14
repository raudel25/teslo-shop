import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { TIME_ZONE } from "@/i18n/config";

export const DASHBOARD_RANGES = [7, 30, 90] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

// Variants with this stock or less are listed as low stock.
export const LOW_STOCK = 3;

export interface DashboardDay {
  // YYYY-MM-DD in the store's time zone
  date: string;
  revenueCents: number;
  orders: number;
}

export interface Dashboard {
  days: DashboardDay[];
  kpis: {
    revenueCents: number;
    previousRevenueCents: number;
    paidOrders: number;
    previousPaidOrders: number;
    // null when there are no paid orders
    averageOrderCents: number | null;
    // Share of the decided orders created in the period that ended cancelled;
    // null when none was decided yet.
    abandonmentRate: number | null;
  };
  // Orders created in the period by the furthest status they reached.
  funnel: { created: number; paid: number; shipped: number; delivered: number };
  topProducts: { slug: string; title: string; units: number; revenueCents: number }[];
  lowStock: { slug: string; title: string; size: string; stock: number }[];
}

// The total of every order in cents, rounded exactly like getOrderTotals
// (src/utils/orderTotal.ts), so the dashboard always matches what was
// charged. Day columns are in the store's time zone.
const ORDER_TOTALS = Prisma.sql`
  order_totals AS (
    SELECT o.id, o.status, o.tax,
      ((o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::date AS created_day,
      ((o."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::date AS paid_day,
      SUM(ROUND(op.price * 100) * op.quantity) AS subtotal
    FROM "Order" o
    JOIN "OrderProduct" op ON op."orderId" = o.id
    GROUP BY o.id
  ),
  orders AS (
    SELECT *, subtotal + ROUND(subtotal * tax / 100) AS total
    FROM order_totals
  )`;

// Revenue counts orders that were paid and not refunded.
const PAID = Prisma.sql`status IN ('paid', 'shipped', 'delivered')`;

const toNumber = (value: unknown) => Number(value ?? 0);

// Metrics of the last `days` days, today included, and of the same number of
// days before them for the deltas. `now` is a parameter for the tests.
export async function getDashboard(
  days: DashboardRange,
  now = new Date()
): Promise<Dashboard> {
  const today = Prisma.sql`((${now}::timestamptz AT TIME ZONE ${TIME_ZONE})::date)`;
  const start = Prisma.sql`(${today} - ${days - 1}::int)`;
  const previousStart = Prisma.sql`(${start} - ${days}::int)`;

  const [daily, [kpis], [funnel], topProducts, lowStock] = await Promise.all([
    prisma.$queryRaw<{ date: string; revenue: bigint; orders: bigint }[]>`
      WITH ${ORDER_TOTALS}
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
        COALESCE(SUM(o.total), 0) AS revenue, COUNT(o.id) AS orders
      FROM generate_series(${start}, ${today}, interval '1 day') AS d(day)
      LEFT JOIN (SELECT * FROM orders WHERE ${PAID}) o ON o.paid_day = d.day::date
      GROUP BY d.day ORDER BY d.day`,

    prisma.$queryRaw<
      { revenue: bigint; paid: bigint; previous_revenue: bigint; previous_paid: bigint; cancelled: bigint; decided: bigint }[]
    >`
      WITH ${ORDER_TOTALS}
      SELECT
        COALESCE(SUM(total) FILTER (WHERE ${PAID} AND paid_day >= ${start}), 0) AS revenue,
        COUNT(*) FILTER (WHERE ${PAID} AND paid_day >= ${start}) AS paid,
        COALESCE(SUM(total) FILTER (WHERE ${PAID} AND paid_day >= ${previousStart} AND paid_day < ${start}), 0) AS previous_revenue,
        COUNT(*) FILTER (WHERE ${PAID} AND paid_day >= ${previousStart} AND paid_day < ${start}) AS previous_paid,
        COUNT(*) FILTER (WHERE created_day >= ${start} AND status = 'cancelled') AS cancelled,
        COUNT(*) FILTER (WHERE created_day >= ${start} AND status <> 'pending') AS decided
      FROM orders
      WHERE paid_day >= ${previousStart} OR created_day >= ${start}`,

    prisma.$queryRaw<{ created: bigint; paid: bigint; shipped: bigint; delivered: bigint }[]>`
      WITH ${ORDER_TOTALS}
      SELECT COUNT(*) AS created,
        COUNT(*) FILTER (WHERE status IN ('paid', 'shipped', 'delivered', 'refunded')) AS paid,
        COUNT(*) FILTER (WHERE status IN ('shipped', 'delivered')) AS shipped,
        COUNT(*) FILTER (WHERE status = 'delivered') AS delivered
      FROM orders
      WHERE created_day >= ${start}`,

    prisma.$queryRaw<{ slug: string; title: string; units: bigint; revenue: bigint }[]>`
      SELECT p.slug, p.title, SUM(op.quantity) AS units,
        SUM(ROUND(op.price * 100) * op.quantity) AS revenue
      FROM "OrderProduct" op
      JOIN "Order" o ON o.id = op."orderId"
      JOIN "Product" p ON p.id = op."productId"
      WHERE o.status IN ('paid', 'shipped', 'delivered')
        AND ((o."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TIME_ZONE})::date >= ${start}
      GROUP BY p.id
      ORDER BY units DESC, revenue DESC, p.title
      LIMIT 5`,

    prisma.$queryRaw<{ slug: string; title: string; size: string; stock: number }[]>`
      SELECT p.slug, p.title, v.size::text AS size, v.stock
      FROM "ProductVariant" v
      JOIN "Product" p ON p.id = v."productId"
      WHERE v.stock <= ${LOW_STOCK}
      ORDER BY v.stock, p.title, v.size
      LIMIT 10`,
  ]);

  const revenueCents = toNumber(kpis.revenue);
  const paidOrders = toNumber(kpis.paid);
  const decided = toNumber(kpis.decided);

  return {
    days: daily.map((d) => ({
      date: d.date,
      revenueCents: toNumber(d.revenue),
      orders: toNumber(d.orders),
    })),
    kpis: {
      revenueCents,
      previousRevenueCents: toNumber(kpis.previous_revenue),
      paidOrders,
      previousPaidOrders: toNumber(kpis.previous_paid),
      averageOrderCents: paidOrders ? Math.round(revenueCents / paidOrders) : null,
      abandonmentRate: decided ? toNumber(kpis.cancelled) / decided : null,
    },
    funnel: {
      created: toNumber(funnel.created),
      paid: toNumber(funnel.paid),
      shipped: toNumber(funnel.shipped),
      delivered: toNumber(funnel.delivered),
    },
    topProducts: topProducts.map((p) => ({
      slug: p.slug,
      title: p.title,
      units: toNumber(p.units),
      revenueCents: toNumber(p.revenue),
    })),
    lowStock: lowStock.map((v) => ({ ...v, stock: Number(v.stock) })),
  };
}
