import { useState } from "react";
import { Image as RNImage, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Image, type ImageStyle } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, type } from "@/theme";

/** Fondo de marca cuando la unidad todavia no tiene fotos (o la foto no carga). */
function Placeholder({ style, brand }: { style?: StyleProp<ViewStyle>; brand: boolean }) {
  return (
    <LinearGradient
      colors={["#202024", "#141417"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]}
    >
      {brand ? (
        <View style={{ alignItems: "center", gap: 10 }}>
          <RNImage source={require("../../assets/logo-dark.png")} style={{ width: 132, height: 38, opacity: 0.9 }} resizeMode="contain" />
          <Text style={[type.micro, { color: color.textFaint }]}>FOTOS EN CAMINO</Text>
        </View>
      ) : (
        <Ionicons name="car-sport-outline" size={28} color={color.textFaint} />
      )}
    </LinearGradient>
  );
}

/** Foto con fundido mientras carga; sin URL (o si falla) muestra el fondo de marca. */
export function Photo({
  uri,
  cacheKey,
  style,
  contentFit = "cover",
  priority,
  brand = false,
}: {
  uri?: string | null;
  /** Para links que vencen: la foto queda guardada con esta clave y se ve igual sin señal. */
  cacheKey?: string | null;
  style?: StyleProp<ImageStyle & ViewStyle>;
  contentFit?: "cover" | "contain";
  priority?: "low" | "normal" | "high";
  /** Muestra el logo en el fondo vacio (fotos grandes del catalogo). */
  brand?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!uri || failed === uri) return <Placeholder style={style as StyleProp<ViewStyle>} brand={brand} />;
  return (
    <Image
      source={{ uri, ...(cacheKey ? { cacheKey } : {}) }}
      style={[{ backgroundColor: color.elevated }, style]}
      contentFit={contentFit}
      transition={220}
      cachePolicy="memory-disk"
      priority={priority}
      recyclingKey={cacheKey || uri}
      onError={() => setFailed(uri)}
      accessibilityIgnoresInvertColors
    />
  );
}
