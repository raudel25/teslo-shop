"use client";

import { PayPalButtons, usePayPalScriptReducer } from "@paypal/react-paypal-js";
import { OnApproveData } from "@paypal/paypal-js";
import {
  capturePayPalOrder,
  createPayPalOrder,
} from "@/actions/payments/paypal";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  orderId: string;
}

export const PayPalBtn = ({ orderId }: Props) => {
  const [{ isPending }] = usePayPalScriptReducer();
  const [error, setError] = useState<string>();
  const router = useRouter();

  if (isPending)
    return (
      <div className="animate-pulse">
        <div className="h-10 mb-3 bg-gray-300 rounded" />
        <div className="h-10 mb-3 bg-gray-300 rounded" />
        <div className="h-10 bg-gray-300 rounded" />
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
    const { ok, message } = await capturePayPalOrder(data.orderID);
    if (!ok) setError(message);
    router.refresh();
  };

  return (
    <>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      <PayPalButtons createOrder={createOrder} onApprove={onApprove} />
    </>
  );
};
