import { describe, expect, it } from "vitest";
import prisma from "@/lib/prisma";
import { getDashboard } from "@/lib/dashboard";
import { getDashboardMetrics } from "@/actions/admin/getDashboard";
import { getOrderTotals } from "@/utils";
import { createProduct, createUser, insertOrder, loginAs } from "./helpers";

// Noon in Mexico City on 2026-12-10 (UTC-6).
const NOW = new Date("2026-12-10T18:00:00Z");
const at = (iso: string) => new Date(iso);

const setup = async () => ({
  user: await createUser(),
  product: await createProduct({ price: 10, stock: { M: 2, L: 9 } }),
});

const order = async (
  { user, product }: Awaited<ReturnType<typeof setup>>,
  lines: { price: number; quantity: number }[],
  data: Parameters<typeof insertOrder>[2]
) =>
  insertOrder(
    user.id,
    lines.map((l) => ({ ...l, productId: product.id })),
    data
  );

const day = (dashboard: Awaited<ReturnType<typeof getDashboard>>, date: string) =>
  dashboard.days.find((d) => d.date === date);

describe("dashboard", () => {
  it("has one entry per day of the range, empty days included", async () => {
    const dashboard = await getDashboard(7, NOW);

    expect(dashboard.days.map((d) => d.date)).toEqual([
      "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07",
      "2026-12-08", "2026-12-09", "2026-12-10",
    ]);
    expect(dashboard.days.every((d) => d.revenueCents === 0)).toBe(true);
  });

  it("totals revenue exactly like the checkout charges it", async () => {
    const s = await setup();
    const lines = [
      { price: 19.99, quantity: 3 },
      { price: 0.1, quantity: 1 },
    ];
    await order(s, lines, { paidAt: at("2026-12-10T15:00:00Z") });

    const dashboard = await getDashboard(7, NOW);

    const charged = getOrderTotals(lines, 15).totalCents;
    expect(day(dashboard, "2026-12-10")?.revenueCents).toBe(charged);
    expect(dashboard.kpis.revenueCents).toBe(charged);
  });

  it("groups by the store's day, not by the UTC day", async () => {
    const s = await setup();
    // 23:00 on Dec 8 in Mexico City is already Dec 9 in UTC.
    await order(s, [{ price: 10, quantity: 1 }], {
      paidAt: at("2026-12-09T05:00:00Z"),
    });

    const dashboard = await getDashboard(7, NOW);

    expect(day(dashboard, "2026-12-08")?.orders).toBe(1);
    expect(day(dashboard, "2026-12-09")?.orders).toBe(0);
  });

  it("leaves refunded and unpaid orders out of revenue", async () => {
    const s = await setup();
    await order(s, [{ price: 10, quantity: 1 }], {
      paidAt: at("2026-12-10T15:00:00Z"),
      status: "refunded",
    });
    await order(s, [{ price: 10, quantity: 1 }], {});

    const { kpis, days } = await getDashboard(7, NOW);

    expect(days.every((d) => d.revenueCents === 0)).toBe(true);
    expect(kpis.revenueCents).toBe(0);
    expect(kpis.paidOrders).toBe(0);
    expect(kpis.averageOrderCents).toBeNull();
  });

  it("compares with the previous period of the same length", async () => {
    const s = await setup();
    await order(s, [{ price: 10, quantity: 2 }], { paidAt: at("2026-12-09T15:00:00Z") });
    await order(s, [{ price: 10, quantity: 1 }], { paidAt: at("2026-12-01T15:00:00Z") });
    // Before the previous period: ignored.
    await order(s, [{ price: 99, quantity: 1 }], { paidAt: at("2026-11-20T15:00:00Z") });

    const { kpis } = await getDashboard(7, NOW);

    expect(kpis).toMatchObject({
      revenueCents: 2300,
      paidOrders: 1,
      previousRevenueCents: 1150,
      previousPaidOrders: 1,
      averageOrderCents: 2300,
    });
  });

  it("measures abandonment over decided orders and builds the funnel", async () => {
    const s = await setup();
    const created = at("2026-12-09T15:00:00Z");
    const paidAt = at("2026-12-09T16:00:00Z");
    for (const status of ["paid", "shipped", "delivered", "refunded"] as const)
      await order(s, [{ price: 10, quantity: 1 }], { status, paidAt, createdAt: created });
    await order(s, [{ price: 10, quantity: 1 }], { status: "cancelled", createdAt: created });
    // Still pending: not decided yet.
    await order(s, [{ price: 10, quantity: 1 }], { createdAt: created });

    const { kpis, funnel } = await getDashboard(7, NOW);

    expect(kpis.abandonmentRate).toBeCloseTo(1 / 5);
    expect(funnel).toEqual({ created: 6, paid: 4, shipped: 2, delivered: 1 });
  });

  it("ranks the best sellers of the period and lists low stock", async () => {
    const s = await setup();
    await order(s, [{ price: 10, quantity: 4 }], { paidAt: at("2026-12-10T15:00:00Z") });

    const { topProducts, lowStock } = await getDashboard(7, NOW);

    expect(topProducts).toEqual([
      { slug: s.product.slug, title: s.product.title, units: 4, revenueCents: 4000 },
    ]);
    expect(lowStock).toEqual([
      { slug: s.product.slug, title: s.product.title, size: "M", stock: 2 },
    ]);
  });
});

describe("getDashboardMetrics", () => {
  it("is only for admins", async () => {
    loginAs(await createUser());

    expect(await getDashboardMetrics(30)).toEqual({
      ok: false,
      message: "Unauthorized",
    });
  });

  it("falls back to 30 days for an unknown range", async () => {
    loginAs(await createUser("admin"));

    const res = await getDashboardMetrics(12345);

    expect(res.value?.days).toHaveLength(30);
    expect(await prisma.order.count()).toBe(0);
  });
});
