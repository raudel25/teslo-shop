import type { Dashboard } from "@/lib/dashboard";
import { useTranslations } from "next-intl";

interface Props {
  funnel: Dashboard["funnel"];
}

// How far the orders created in the period got. Bars grow from the left,
// with the value at their tip.
export const Funnel = ({ funnel }: Props) => {
  const t = useTranslations("admin.dashboard");
  const steps = [
    { label: t("funnelCreated"), value: funnel.created },
    { label: t("funnelPaid"), value: funnel.paid },
    { label: t("funnelShipped"), value: funnel.shipped },
    { label: t("funnelDelivered"), value: funnel.delivered },
  ];

  return (
    <ul className="space-y-3">
      {steps.map((step) => (
        <li key={step.label} className="grid grid-cols-[6rem_1fr] items-center gap-3 text-sm">
          <span className="text-muted-foreground">{step.label}</span>
          <div className="flex items-center gap-2">
            <div
              className="h-5 rounded-r bg-accent"
              style={{
                width: funnel.created ? `${(step.value / funnel.created) * 85}%` : 0,
                minWidth: step.value ? 2 : 0,
              }}
            />
            <span className="tabular-nums">{step.value}</span>
          </div>
        </li>
      ))}
    </ul>
  );
};
