import { Linking } from "react-native";
import { AGENCIA } from "./config";

export function canWhatsApp() {
  return Boolean(AGENCIA.whatsapp);
}

export function openWhatsApp(message: string) {
  const phone = AGENCIA.whatsapp.replace(/\D/g, "");
  return Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}
