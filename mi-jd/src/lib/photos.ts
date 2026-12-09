import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// 6 fotos tienen que entrar en un pedido (limite de Vercel: 4,5 MB).
const MAX_SIDE = 1400;

/** Saca o elige una foto y la devuelve achicada como data URL JPEG (lista para mandar al servidor). */
export async function pickPhoto(source: "camera" | "library"): Promise<string | null> {
  const permission =
    source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error(source === "camera" ? "Necesitamos permiso para usar la cámara." : "Necesitamos permiso para ver tus fotos.");

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0];
  const resize = asset.width >= asset.height ? { width: Math.min(asset.width, MAX_SIDE) } : { height: Math.min(asset.height, MAX_SIDE) };
  const image = await ImageManipulator.manipulate(asset.uri).resize(resize).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.65, base64: true });
  return saved.base64 ? `data:image/jpeg;base64,${saved.base64}` : null;
}
