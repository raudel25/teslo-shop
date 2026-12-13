"use client";

import {
  cancelOrder,
  updateOrderStatus,
} from "@/actions/order/updateOrderStatus";
import { refundPayPalOrder } from "@/actions/payments/paypal";
import { Modal, Spinner } from "@/components";
import { ApiResponse, OrderStatus } from "@/interfaces";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface Props {
  orderId: string;
  status: OrderStatus;
  isAdmin: boolean;
}

interface Action {
  label: string;
  run: () => Promise<ApiResponse<{}>>;
  danger?: boolean;
  // Asked before running actions that can't be undone.
  confirm?: string;
}

export const OrderActions = ({ orderId, status, isAdmin }: Props) => {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const actions: Action[] = isAdmin
    ? [
        ...(status === "paid"
          ? [
              { label: "Mark as shipped", run: () => updateOrderStatus(orderId, "shipped") },
              {
                label: "Refund",
                run: () => refundPayPalOrder(orderId),
                danger: true,
                confirm: "Return the full payment to the customer and the units to stock?",
              },
            ]
          : []),
        ...(status === "shipped"
          ? [{ label: "Mark as delivered", run: () => updateOrderStatus(orderId, "delivered") }]
          : []),
        ...(status === "pending"
          ? [{ label: "Cancel order", run: () => updateOrderStatus(orderId, "cancelled"), danger: true }]
          : []),
      ]
    : status === "pending"
    ? [{ label: "Cancel order", run: () => cancelOrder(orderId), danger: true }]
    : [];

  if (actions.length === 0) return null;

  const onClick = async (action: Action) => {
    if (action.confirm && !window.confirm(action.confirm)) return;

    setLoading(true);
    const { ok, message } = await action.run();
    setLoading(false);

    if (!ok) setError(message);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap gap-3 mb-5">
      {loading && <Spinner />}
      {error && (
        <Modal
          isOpen={true}
          type="error"
          message={error}
          onClose={() => setError(undefined)}
        />
      )}
      {actions.map((action) => (
        <button
          key={action.label}
          disabled={loading}
          onClick={() => onClick(action)}
          className={action.danger ? "btn-secondary" : "btn-primary"}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
};
