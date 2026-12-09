import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image, type ImageStyle } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color } from "@/theme";

/** Foto con fondo y fundido mientras carga; sin URL muestra un auto de referencia. */
export function Photo({
  uri,
  style,
  contentFit = "cover",
  priority,
}: {
  uri?: string | null;
  style?: StyleProp<ImageStyle & ViewStyle>;
  contentFit?: "cover" | "contain";
  priority?: "low" | "normal" | "high";
}) {
  if (!uri) {
    return (
      <View style={[{ backgroundColor: color.elevated, alignItems: "center", justifyContent: "center" }, style as StyleProp<ViewStyle>]}>
        <Ionicons name="car-sport-outline" size={40} color={color.textFaint} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={[{ backgroundColor: color.elevated }, style]}
      contentFit={contentFit}
      transition={180}
      cachePolicy="memory-disk"
      priority={priority}
      recyclingKey={uri}
      accessibilityIgnoresInvertColors
    />
  );
}
