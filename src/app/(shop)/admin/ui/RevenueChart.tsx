"use client";

import type { DashboardDay } from "@/lib/dashboard";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

interface Props {
  days: DashboardDay[];
}

const WIDTH = 720;
const HEIGHT = 240;
const PAD = { top: 12, right: 8, bottom: 28, left: 56 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;
const TICKS = 4;
const MAX_BAR = 24;
const GAP = 2;
const RADIUS = 4;

// A round axis maximum (1, 2 or 5 times a power of ten) above the data.
const niceMax = (value: number) => {
  if (value <= 0) return TICKS;
  const step = value / TICKS;
  const power = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 5, 10].find((m) => m * power >= step)! * power;
  return nice * TICKS;
};

// A column with a rounded data-end and a square baseline.
const columnPath = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(RADIUS, w / 2, h);
  const bottom = y + h;
  return `M${x},${bottom}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${bottom}Z`;
};

// Dates are YYYY-MM-DD in the store's day: noon UTC keeps the same day.
const toDate = (date: string) => new Date(`${date}T12:00:00Z`);

export const RevenueChart = ({ days }: Props) => {
  const t = useTranslations("admin.dashboard");
  const format = useFormatter();
  const [active, setActive] = useState<number | null>(null);

  const money = (cents: number) => format.number(cents / 100, "currency");
  const compact = (cents: number) =>
    format.number(cents / 100, {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 1,
    });

  const max = niceMax(Math.max(...days.map((d) => d.revenueCents)));
  const slot = PLOT_W / days.length;
  const barW = Math.max(1, Math.min(MAX_BAR, slot - GAP));
  const y = (cents: number) => PAD.top + PLOT_H - (cents / max) * PLOT_H;
  // At most ~7 date labels, always including the last day.
  const labelEvery = Math.ceil(days.length / 7);
  const showLabel = (i: number) =>
    (days.length - 1 - i) % labelEvery === 0;

  const hovered = active != null ? days[active] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={t("revenueChart")}
        onPointerLeave={() => setActive(null)}
      >
        {Array.from({ length: TICKS + 1 }, (_, i) => {
          const value = (max / TICKS) * i;
          return (
            <g key={i}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(value)}
                y2={y(value)}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(value)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {compact(value)}
              </text>
            </g>
          );
        })}

        {days.map((d, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2;
          const h = PLOT_H - (y(d.revenueCents) - PAD.top);
          return (
            <g key={d.date}>
              {h > 0 && (
                <path
                  d={columnPath(x, y(d.revenueCents), barW, h)}
                  className="fill-accent transition-opacity"
                  opacity={active == null || active === i ? 1 : 0.45}
                />
              )}
              {showLabel(i) && (
                <text
                  x={x + barW / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[11px]"
                >
                  {format.dateTime(toDate(d.date), "day")}
                </text>
              )}
              {/* The hit target is the whole slot, taller than the bar */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={PLOT_H}
                fill="transparent"
                tabIndex={0}
                aria-label={`${format.dateTime(toDate(d.date), "day")}: ${money(d.revenueCents)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="cursor-default outline-none"
              />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute top-0 rounded-md bg-surface px-3 py-2 text-sm shadow-lg ring-1 ring-border"
          style={{
            left: `${((PAD.left + (active! + 0.5) * slot) / WIDTH) * 100}%`,
            transform: `translateX(${active! > days.length / 2 ? "-105%" : "5%"})`,
          }}
        >
          <p className="font-semibold tabular-nums">{money(hovered.revenueCents)}</p>
          <p className="text-muted-foreground">
            {format.dateTime(toDate(hovered.date), "day")} ·{" "}
            {t("ordersCount", { count: hovered.orders })}
          </p>
        </div>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          {t("showTable")}
        </summary>
        <table className="mt-2 w-full">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-1 font-medium">{t("date")}</th>
              <th className="py-1 text-right font-medium">{t("orders")}</th>
              <th className="py-1 text-right font-medium">{t("revenue")}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date} className="border-b">
                <td className="py-1">{format.dateTime(toDate(d.date), "day")}</td>
                <td className="py-1 text-right tabular-nums">{d.orders}</td>
                <td className="py-1 text-right tabular-nums">{money(d.revenueCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
};
