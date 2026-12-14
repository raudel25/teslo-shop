export const revalidate = 0;

import { getDashboardMetrics } from "@/actions/admin/getDashboard";
import { Title } from "@/components";
import { DASHBOARD_RANGES } from "@/lib/dashboard";
import clsx from "clsx";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Funnel } from "./ui/Funnel";
import { RevenueChart } from "./ui/RevenueChart";
import { StatTile } from "./ui/StatTile";

interface Props {
  searchParams: Promise<{ range?: string }>;
}

// Change against the previous period; null when there is nothing to compare.
const change = (current: number, previous: number) =>
  previous ? (current - previous) / previous : null;

export default async function DashboardPage(props: Props) {
  const searchParams = await props.searchParams;
  const range = Number(searchParams.range) || 30;
  const [response, t, format] = await Promise.all([
    getDashboardMetrics(range),
    getTranslations("admin.dashboard"),
    getFormatter(),
  ]);
  if (!response.ok) redirect("/");

  const { days, kpis, funnel, topProducts, lowStock } = response.value!;
  const money = (cents: number) => format.number(cents / 100, "currency");
  const percent = (value: number) =>
    format.number(value, { style: "percent", maximumFractionDigits: 1 });
  const deltaLabel = (delta: number | null) =>
    delta == null
      ? undefined
      : t("vsPrevious", {
          change: format.number(delta, {
            style: "percent",
            maximumFractionDigits: 1,
            signDisplay: "exceptZero",
          }),
        });

  const revenueDelta = change(kpis.revenueCents, kpis.previousRevenueCents);
  const ordersDelta = change(kpis.paidOrders, kpis.previousPaidOrders);

  return (
    <div className="mb-20">
      <Title title={t("title")} />

      {/* One row of filters above everything they scope */}
      <nav aria-label={t("range")} className="mb-6 flex gap-2">
        {DASHBOARD_RANGES.map((r) => (
          <Link
            key={r}
            href={`/admin?range=${r}`}
            aria-current={r === days.length ? "page" : undefined}
            className={clsx("rounded-md px-3 py-1 text-sm transition-all", {
              "bg-accent text-white": r === days.length,
              "bg-muted hover:bg-muted-hover": r !== days.length,
            })}
          >
            {t("lastDays", { days: r })}
          </Link>
        ))}
      </nav>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label={t("revenue")}
          value={money(kpis.revenueCents)}
          delta={revenueDelta}
          deltaLabel={deltaLabel(revenueDelta)}
        />
        <StatTile
          label={t("paidOrders")}
          value={format.number(kpis.paidOrders)}
          delta={ordersDelta}
          deltaLabel={deltaLabel(ordersDelta)}
        />
        <StatTile
          label={t("averageOrder")}
          value={kpis.averageOrderCents == null ? "-" : money(kpis.averageOrderCents)}
        />
        <StatTile
          label={t("abandonment")}
          value={kpis.abandonmentRate == null ? "-" : percent(kpis.abandonmentRate)}
        />
      </div>

      <div className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl bg-surface p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-4 font-semibold">{t("revenueByDay")}</h2>
          <RevenueChart days={days} />
        </section>
        <section className="rounded-xl bg-surface p-5 shadow-sm">
          <h2 className="mb-1 font-semibold">{t("funnel")}</h2>
          <p className="mb-4 text-sm text-muted-foreground">{t("funnelHelp")}</p>
          <Funnel funnel={funnel} />
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl bg-surface p-5 shadow-sm">
          <h2 className="mb-4 font-semibold">{t("topProducts")}</h2>
          {topProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noSales")}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 font-medium">{t("product")}</th>
                  <th className="py-2 text-right font-medium">{t("units")}</th>
                  <th className="py-2 text-right font-medium">{t("revenue")}</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((p) => (
                  <tr key={p.slug} className="border-b">
                    <td className="py-2">
                      <Link href={`/product/${p.slug}`} className="hover:underline">
                        {p.title}
                      </Link>
                    </td>
                    <td className="py-2 text-right tabular-nums">{p.units}</td>
                    <td className="py-2 text-right tabular-nums">{money(p.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-xl bg-surface p-5 shadow-sm">
          <h2 className="mb-4 font-semibold">{t("lowStock")}</h2>
          {lowStock.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noLowStock")}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 font-medium">{t("product")}</th>
                  <th className="py-2 font-medium">{t("size")}</th>
                  <th className="py-2 text-right font-medium">{t("stock")}</th>
                </tr>
              </thead>
              <tbody>
                {lowStock.map((v) => (
                  <tr key={`${v.slug}-${v.size}`} className="border-b">
                    <td className="py-2">
                      <Link href={`/admin/product/${v.slug}`} className="hover:underline">
                        {v.title}
                      </Link>
                    </td>
                    <td className="py-2">{v.size}</td>
                    <td
                      className={clsx("py-2 text-right tabular-nums", {
                        "font-semibold text-danger": v.stock === 0,
                      })}
                    >
                      {v.stock === 0 ? t("soldOut") : v.stock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
