"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

interface Props {
  reservedUntil: Date;
}

const format = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

// Time left to pay an order before its units go back to stock. When it ends
// the page is refreshed, and the server shows the order as cancelled.
export const ReservationCountdown = ({ reservedUntil }: Props) => {
  const router = useRouter();
  const t = useTranslations("orderStatus");
  const end = new Date(reservedUntil).getTime();
  const [left, setLeft] = useState(() => end - Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      const ms = end - Date.now();
      setLeft(ms);
      if (ms <= 0) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [end, router]);

  return (
    <p className="mb-3 text-sm">
      {t.rich("reservedFor", {
        time: format(left),
        b: (chunks) => <b>{chunks}</b>,
      })}
    </p>
  );
};
