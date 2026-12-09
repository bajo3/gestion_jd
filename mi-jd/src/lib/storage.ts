import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

// SecureStore en el celular; en la vista web (solo para revisar el diseño) usa localStorage.
const web = Platform.OS === "web";

export const storage = {
  get: async (key: string): Promise<string | null> => {
    if (web) return globalThis.localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key).catch(() => null);
  },
  set: async (key: string, value: string) => {
    if (web) return globalThis.localStorage?.setItem(key, value);
    await SecureStore.setItemAsync(key, value);
  },
  remove: async (key: string) => {
    if (web) return globalThis.localStorage?.removeItem(key);
    await SecureStore.deleteItemAsync(key).catch(() => undefined);
  },
};
