import { StyleSheet, Text, View } from "react-native";
import { font } from "@/theme";

/** Patente estilo Mercosur (banda azul arriba). Las viejas (ABC123) se muestran igual. */
export function Plate({ value, size = "md" }: { value: string; size?: "sm" | "md" }) {
  const big = size === "md";
  const pretty = value.toUpperCase().replace(/\s+/g, "").replace(/^([A-Z]{2})(\d{3})([A-Z]{2})$/, "$1 $2 $3").replace(/^([A-Z]{3})(\d{3})$/, "$1 $2");
  return (
    <View style={[styles.plate, big ? { width: 124 } : { width: 92 }]} accessibilityLabel={`Patente ${value}`}>
      <View style={[styles.band, { height: big ? 9 : 7 }]}>
        <Text style={[styles.bandText, { fontSize: big ? 6 : 5 }]}>REPÚBLICA ARGENTINA</Text>
      </View>
      <Text style={[styles.text, { fontSize: big ? 21 : 15, lineHeight: big ? 26 : 19 }]} numberOfLines={1}>
        {pretty}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: { backgroundColor: "#F4F4F1", borderRadius: 5, borderWidth: 1.5, borderColor: "#1B1B1F", overflow: "hidden", alignItems: "center" },
  band: { alignSelf: "stretch", backgroundColor: "#1F3F8F", alignItems: "center", justifyContent: "center" },
  bandText: { color: "#F4F4F1", fontFamily: font.semibold, letterSpacing: 0.6 },
  text: { color: "#141417", fontFamily: font.display, letterSpacing: 1.2, paddingHorizontal: 6, paddingBottom: 1 },
});
