import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// 6 fotos tienen que entrar en un pedido (limite de Vercel: 4,5 MB con el JSON).
// Cada foto queda en 600 KB de base64 como mucho: 6 x 600 KB = 3,6 MB.
const MAX_SIDE = 1200;
const MAX_BASE64 = 600_000;
const STEPS = [
  { side: MAX_SIDE, compress: 0.6 },
  { side: 1000, compress: 0.5 },
  { side: 800, compress: 0.45 },
];

/** Saca o elige una foto y la devuelve achicada como data URL JPEG (lista para mandar al servidor). */
export async function pickPhoto(source: "camera" | "library"): Promise<string | null> {
  const permission =
    source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error(source === "camera" ? "Necesitamos permiso para usar la cámara." : "Necesitamos permiso para ver tus fotos.");

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0];
  let last: string | null = null;
  // Si una foto con mucho detalle pasa el tope, se achica un poco mas.
  for (const step of STEPS) {
    const resize = asset.width >= asset.height ? { width: Math.min(asset.width, step.side) } : { height: Math.min(asset.height, step.side) };
    const image = await ImageManipulator.manipulate(asset.uri).resize(resize).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: step.compress, base64: true });
    if (!saved.base64) return null;
    last = saved.base64;
    if (saved.base64.length <= MAX_BASE64) break;
  }
  return last ? `data:image/jpeg;base64,${last}` : null;
}
