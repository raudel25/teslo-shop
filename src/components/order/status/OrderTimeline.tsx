import { OrderEvent } from "@/interfaces";
import { EVENT_NOTES, type EventNote } from "@/lib/order-status";
import { useFormatter, useTranslations } from "next-intl";

interface Props {
  events: OrderEvent[];
}

// Notes are stored as codes; anything else is shown as it is.
const isKnownNote = (note: string): note is EventNote =>
  EVENT_NOTES.includes(note as EventNote);

export const OrderTimeline = ({ events }: Props) => {
  const t = useTranslations("orderStatus");
  const format = useFormatter();

  return (
    <div className="mb-5">
      <h2 className="text-xl mb-3">{t("history")}</h2>
      <ol className="border-l-2 border-border ml-2">
        {events.map((event, idx) => (
          <li key={idx} className="ml-4 mb-3">
            <p className="font-bold">{t(event.status)}</p>
            <p className="text-sm text-muted-foreground">
              {format.dateTime(event.createdAt, "long")}
              {event.note &&
                ` · ${isKnownNote(event.note) ? t(`notes.${event.note}`) : event.note}`}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
};
