import { View } from "react-native";
import { useSession } from "@/lib/session";
import { remindersFor } from "@/lib/reminders";
import { vehicleName } from "@/lib/format";
import { ReminderCard } from "@/components/ReminderCard";
import { ServiceProgress } from "@/components/ServiceProgress";
import { EmptyState, Screen, Section, Surface, T } from "@/components/ui";
import { space } from "@/theme";

export default function Recordatorios() {
  const { me, loading, refresh } = useSession();
  const vehicles = me?.vehicles ?? [];
  return (
    <Screen edges={[]} refreshing={loading} onRefresh={() => void refresh()}>
      <T tone="muted">Se calculan con lo que cargás en la libreta. También te avisamos con una notificación.</T>
      {vehicles.length ? (
        vehicles.map((v) => {
          const list = remindersFor(v).filter((r) => r.action !== "service");
          return (
            <Section key={v.id} title={vehicles.length > 1 ? vehicleName(v) : undefined}>
              <Surface style={{ padding: space.xl }}>
                <ServiceProgress vehicle={v} />
              </Surface>
              {list.map((r) => <ReminderCard key={r.id} reminder={r} />)}
            </Section>
          );
        })
      ) : (
        <View>
          <EmptyState icon="notifications-off-outline" title="Sin recordatorios" text="Cuando la agencia asocie tu auto vas a ver acá el service, la VTV y las cuotas." />
        </View>
      )}
    </Screen>
  );
}
