import { useSession } from "@/lib/session";
import { vehicleName } from "@/lib/format";
import { Chip, ChipRow } from "./ui";

/** Selector de auto (solo aparece si el cliente tiene mas de uno). */
export function VehiclePicker() {
  const { me, vehicle, selectVehicle } = useSession();
  if (!me || me.vehicles.length < 2) return null;
  return (
    <ChipRow>
      {me.vehicles.map((v) => (
        <Chip
          key={v.id}
          icon="car-sport-outline"
          label={v.license_plate ? `${v.model ?? v.brand ?? ""} ${v.license_plate}`.trim() : vehicleName(v)}
          active={vehicle?.id === v.id}
          onPress={() => selectVehicle(v.id)}
        />
      ))}
    </ChipRow>
  );
}
