import {
  DeliveryAddressSummary,
  OrderActions,
  OrderStatusBadge,
  OrderSummary,
  OrderTimeline,
  PayPalBtn,
  ProductInOrder,
  ReservationCountdown,
  Title,
} from "@/components";
import { Country, Order } from "@/interfaces";

interface Props {
  id: string;
  order: Order;
  isAdmin: boolean;
  countries: Country[];
}

export const OrderPage = ({ order, countries, id, isAdmin }: Props) => {
  return (
    <div className="flex justify-center items-center mb-72">
      <div className="flex flex-col w-[1000px]">
        <Title title={`Order #${id.split("-").at(-1)}`} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-10">
          <div className="flex flex-col mt-5">
            <div className="mb-5">
              <OrderStatusBadge status={order.status} />
            </div>
            <OrderTimeline events={order.events} />
            <OrderActions
              orderId={order.id}
              status={order.status}
              isAdmin={isAdmin}
            />
            {order.orderProducts.map((p, idx) => (
              <ProductInOrder key={idx} p={p} />
            ))}
          </div>

          <div className="bg-white rounded-xl shadow-xl p-7 h-fit">
            <DeliveryAddressSummary
              address={order.deliveryAddress}
              countries={countries}
            />

            <div className="h-0.5 w-full rounded bg-gray-200 mb-10"></div>

            <OrderSummary products={order.orderProducts} taxPercent={order.tax} />

            {order.status === "pending" && !isAdmin && (
              <div className="mt-5">
                {order.reservedUntil && (
                  <ReservationCountdown reservedUntil={order.reservedUntil} />
                )}
                <PayPalBtn orderId={order.id} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
