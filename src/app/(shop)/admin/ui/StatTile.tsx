import clsx from "clsx";
import { IoArrowDown, IoArrowUp } from "react-icons/io5";

interface Props {
  label: string;
  value: string;
  // Change against the previous period, as a fraction (0.25 = +25%).
  delta?: number | null;
  deltaLabel?: string;
  // Whether going up is good (revenue) or bad (abandonment).
  upIsGood?: boolean;
}

// A headline number. The delta carries an arrow and a signed value, so its
// meaning never depends on color alone.
export const StatTile = ({ label, value, delta, deltaLabel, upIsGood = true }: Props) => {
  const good = delta != null && (delta >= 0) === upIsGood;

  return (
    <div className="rounded-xl bg-surface p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
      {delta != null && deltaLabel && (
        <p
          className={clsx("mt-2 flex items-center gap-1 text-sm", {
            "text-success": good && delta !== 0,
            "text-danger": !good && delta !== 0,
            "text-muted-foreground": delta === 0,
          })}
        >
          {delta > 0 && <IoArrowUp aria-hidden />}
          {delta < 0 && <IoArrowDown aria-hidden />}
          {deltaLabel}
        </p>
      )}
    </div>
  );
};
