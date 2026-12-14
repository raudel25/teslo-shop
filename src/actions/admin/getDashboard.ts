"use server";

import { getTranslations } from "next-intl/server";
import { ApiResponse } from "@/interfaces";
import { getAdminUser } from "@/lib/auth-guard";
import { DASHBOARD_RANGES, getDashboard, type Dashboard } from "@/lib/dashboard";

export async function getDashboardMetrics(
  range: number
): Promise<ApiResponse<Dashboard>> {
  const t = await getTranslations("errors");
  if (!(await getAdminUser())) return { ok: false, message: t("unauthorized") };

  // Any other value falls back to 30 days.
  const days = DASHBOARD_RANGES.find((r) => r === range) ?? 30;

  return { ok: true, value: await getDashboard(days) };
}
