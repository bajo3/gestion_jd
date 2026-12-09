import { useSession } from "@/lib/session";
import { vehicleName } from "@/lib/format";
import { Chip, Row } from "./ui";

/** Selector de auto: solo aparece si el cliente tiene mas de uno. */
export function VehiclePicker() {
  const { me, vehicle, selectVehicle } = useSession();
  if (!me || me.vehicles.length < 2) return null;
  return (
    <Row>
      {me.vehicles.map((v) => (
        <Chip key={v.id} label={v.license_plate || vehicleName(v)} active={v.id === vehicle?.id} onPress={() => selectVehicle(v.id)} />
      ))}
    </Row>
  );
}
