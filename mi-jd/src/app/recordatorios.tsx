import { useSession } from "@/lib/session";
import { remindersFor } from "@/lib/reminders";
import { vehicleName } from "@/lib/format";
import { ReminderCard } from "@/components/ReminderCard";
import { Empty, H2, P, Screen } from "@/components/ui";

export default function Recordatorios() {
  const { me } = useSession();
  const vehicles = me?.vehicles ?? [];
  return (
    <Screen edges={[]}>
      <P muted>Se calculan con lo que cargás en la libreta. Te avisamos también por WhatsApp.</P>
      {vehicles.map((v) => {
        const list = remindersFor(v);
        return [
          vehicles.length > 1 ? <H2 key={`${v.id}-h`}>{vehicleName(v)}</H2> : null,
          ...list.map((r) => <ReminderCard key={r.id} reminder={r} />),
          !list.length ? <Empty key={`${v.id}-e`}>Sin recordatorios por ahora.</Empty> : null,
        ];
      })}
    </Screen>
  );
}
