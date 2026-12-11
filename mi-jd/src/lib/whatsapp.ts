import { Linking } from "react-native";
import { AGENCIA } from "./config";
import { track } from "./track";

export function canWhatsApp() {
  return Boolean(AGENCIA.whatsapp);
}

export function openWhatsApp(message: string) {
  const phone = AGENCIA.whatsapp.replace(/\D/g, "");
  track("whatsapp");
  return Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}
