"use client";

import { PayPalButtons, usePayPalScriptReducer } from "@paypal/react-paypal-js";
import { OnApproveActions, OnApproveData } from "@paypal/paypal-js";
import {
  createPayPalOrder,
  paypalCheckPayment,
} from "@/actions/payments/paypal";

interface Props {
  orderId: string;
}

export const PayPalBtn = ({ orderId }: Props) => {
  const [{ isPending }] = usePayPalScriptReducer();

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
    const { ok, value, message } = await createPayPalOrder(orderId);
    if (!ok || !value) {
      throw new Error(message ?? "Can not create the PayPal order");
    }

    return value;
  };

  const onApprove = async (data: OnApproveData, actions: OnApproveActions) => {
    const details = await actions.order?.capture();
    if (!details?.id) return;

    await paypalCheckPayment(details.id);
  };

  return <PayPalButtons createOrder={createOrder} onApprove={onApprove} />;
};
