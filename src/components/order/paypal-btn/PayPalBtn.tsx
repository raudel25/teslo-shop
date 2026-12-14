"use client";

import { PayPalButtons, usePayPalScriptReducer } from "@paypal/react-paypal-js";
import { OnApproveData } from "@paypal/paypal-js";
import {
  capturePayPalOrder,
  createPayPalOrder,
} from "@/actions/payments/paypal";
import { getOrderStatus } from "@/actions/order/getOrder";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

interface Props {
  orderId: string;
}

const POLL_INTERVAL_MS = 5_000;
// PayPal can take minutes to send the webhook, more so in the sandbox.
const POLL_TIMEOUT_MS = 5 * 60_000;

export const PayPalBtn = ({ orderId }: Props) => {
  const [{ isPending }] = usePayPalScriptReducer();
  const [error, setError] = useState<string>();
  const [phase, setPhase] = useState<"idle" | "confirming" | "unconfirmed">(
    "idle"
  );
  const router = useRouter();
  const t = useTranslations("orderStatus");

  // When the capture fails after the buyer approved, the payment may still
  // go through and arrive by the webhook: wait for the order to leave
  // pending instead of offering to pay again.
  useEffect(() => {
    if (phase !== "confirming") return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + POLL_TIMEOUT_MS;

    const poll = async () => {
      const { value: status } = await getOrderStatus(orderId);
      if (cancelled) return;
      if (status && status !== "pending") return router.refresh();
      if (Date.now() > deadline) return setPhase("unconfirmed");
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    };
    timer = setTimeout(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase, orderId, router]);

  if (phase === "confirming")
    return (
      <p className="flex items-center gap-2 text-sm" role="status">
        <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-accent" />
        {t("confirmingPayment")}
      </p>
    );

  if (phase === "unconfirmed")
    return (
      <p className="text-sm text-warning" role="status">
        {t("paymentNotConfirmed")}
      </p>
    );

  if (isPending)
    return (
      <div className="animate-pulse">
        <div className="h-10 mb-3 bg-muted rounded" />
        <div className="h-10 mb-3 bg-muted rounded" />
        <div className="h-10 bg-muted rounded" />
      </div>
    );

  // The amount is computed on the server, the client only sends the order id.
  const createOrder = async (): Promise<string> => {
    setError(undefined);
    const { ok, value, message } = await createPayPalOrder(orderId);
    if (!ok || !value) {
      setError(message);
      throw new Error(message ?? "Can not create the PayPal order");
    }

    return value;
  };

  // The server captures the payment: the browser only reports the approval.
  const onApprove = async (data: OnApproveData) => {
    setPhase("confirming");
    const { ok } = await capturePayPalOrder(data.orderID);
    if (ok) router.refresh();
  };

  return (
    <>
      {error && <p className="mb-3 text-sm text-danger">{error}</p>}
      <PayPalButtons createOrder={createOrder} onApprove={onApprove} />
    </>
  );
};
