import { OrderEvent } from "@/interfaces";
import { ORDER_STATUS_LABELS } from "./OrderStatusBadge";

interface Props {
  events: OrderEvent[];
}

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);

export const OrderTimeline = ({ events }: Props) => (
  <div className="mb-5">
    <h2 className="text-xl mb-3">History</h2>
    <ol className="border-l-2 border-border ml-2">
      {events.map((event, idx) => (
        <li key={idx} className="ml-4 mb-3">
          <p className="font-bold">{ORDER_STATUS_LABELS[event.status]}</p>
          <p className="text-sm text-muted-foreground">
            {formatDate(event.createdAt)}
            {event.note && ` · ${event.note}`}
          </p>
        </li>
      ))}
    </ol>
  </div>
);
