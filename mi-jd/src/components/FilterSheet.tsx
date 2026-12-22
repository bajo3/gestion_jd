import { useMemo } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { countFilters, KM_STEPS, matches, NO_FILTERS, PRICE_STEPS, YEAR_STEPS, type Currency, type Filters } from "@/lib/filters";
import { FUEL_LABELS, fuelKey, is4x4, type FuelKey } from "@/lib/units";
import { km, miles, money } from "@/lib/format";
import type { CatalogItem } from "@/lib/types";
import { space } from "@/theme";
import { Button, Chip, ChipRow, Row, Segmented, Sheet, T } from "./ui";

/** "Hasta $ 20 M" entra en un chip; en dólares va el número entero. */
export function priceStep(value: number, currency: Currency) {
  return currency === "ARS" ? `$ ${miles(value / 1_000_000)} M` : money(value, "USD");
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: "space-between" }}>
        <T variant="label">{title}</T>
        {hint ? <T variant="caption" tone="faint">{hint}</T> : null}
      </Row>
      {children}
    </View>
  );
}

/** Fila de opciones que se desplaza hasta el borde de la hoja. */
function Options({ children }: { children: React.ReactNode }) {
  return <View style={{ marginRight: -space.xl }}><ChipRow>{children}</ChipRow></View>;
}

/** Filtros del catálogo. Se aplican al tocar, y el botón dice cuántas unidades quedan. */
export function FilterSheet({
  visible,
  onClose,
  value,
  onChange,
  items,
}: {
  visible: boolean;
  onClose: () => void;
  value: Filters;
  onChange: (next: Filters) => void;
  /** Lo que queda después de la marca y la búsqueda. */
  items: CatalogItem[];
}) {
  const { height } = useWindowDimensions();
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  const pick = <K extends "precioMax" | "anioMin" | "kmMax">(key: K, v: number) => set({ [key]: value[key] === v ? null : v } as Partial<Filters>);
  const count = useMemo(() => items.filter((i) => matches(i, value)).length, [items, value]);
  const fuels = useMemo(() => {
    const present = new Set(items.map((i) => fuelKey(i.fuel)));
    return (Object.keys(FUEL_LABELS) as FuelKey[]).filter((k) => present.has(k) || value.combustibles.includes(k));
  }, [items, value.combustibles]);
  const has4x4 = value.cuatroPorCuatro || items.some(is4x4);
  const currency = value.moneda;

  return (
    <Sheet visible={visible} onClose={onClose} title="Filtros">
      <ScrollView style={{ maxHeight: height * 0.66 }} contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.xl, gap: space.xxl }}>
        <Segmented<Filters["estado"]>
          value={value.estado}
          onChange={(estado) => set({ estado })}
          options={[
            { value: "", label: "Todos" },
            { value: "0km", label: "0 km" },
            { value: "usado", label: "Usados" },
          ]}
        />
        <Group title="Precio">
          <Segmented<Filters["moneda"]>
            value={currency}
            onChange={(moneda) => set({ moneda, precioMax: null })}
            options={[
              { value: "", label: "Todos" },
              { value: "ARS", label: "En pesos" },
              { value: "USD", label: "En dólares" },
            ]}
          />
          {currency ? (
            <Options>
              {PRICE_STEPS[currency].map((v) => <Chip key={v} label={`Hasta ${priceStep(v, currency)}`} active={value.precioMax === v} onPress={() => pick("precioMax", v)} />)}
            </Options>
          ) : null}
        </Group>
        <Group title="Año" hint="Los 0 km entran siempre">
          <Options>
            {YEAR_STEPS.map((v) => <Chip key={v} label={`Desde ${v}`} active={value.anioMin === v} onPress={() => pick("anioMin", v)} />)}
          </Options>
        </Group>
        <Group title="Kilómetros">
          <Options>
            {KM_STEPS.map((v) => <Chip key={v} label={`Hasta ${km(v)}`} active={value.kmMax === v} onPress={() => pick("kmMax", v)} />)}
          </Options>
        </Group>
        {fuels.length > 1 ? (
          <Group title="Combustible">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {fuels.map((k) => {
                const on = value.combustibles.includes(k);
                return <Chip key={k} label={FUEL_LABELS[k]} active={on} onPress={() => set({ combustibles: on ? value.combustibles.filter((v) => v !== k) : [...value.combustibles, k] })} />;
              })}
            </View>
          </Group>
        ) : null}
        <Group title="Caja y tracción">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <Chip label="Automática" active={value.caja === "automatica"} onPress={() => set({ caja: value.caja === "automatica" ? "" : "automatica" })} />
            <Chip label="Manual" active={value.caja === "manual"} onPress={() => set({ caja: value.caja === "manual" ? "" : "manual" })} />
            {has4x4 ? <Chip label="4x4" active={value.cuatroPorCuatro} onPress={() => set({ cuatroPorCuatro: !value.cuatroPorCuatro })} /> : null}
          </View>
        </Group>
      </ScrollView>
      <Row gap={space.md} style={{ paddingHorizontal: space.xl, paddingTop: space.md }}>
        <Button variant="secondary" title="Limpiar" disabled={!countFilters(value)} onPress={() => onChange(NO_FILTERS)} />
        <Button style={{ flex: 1 }} title={count ? `Ver ${count} ${count === 1 ? "unidad" : "unidades"}` : "Sin resultados"} disabled={!count} onPress={onClose} />
      </Row>
    </Sheet>
  );
}
