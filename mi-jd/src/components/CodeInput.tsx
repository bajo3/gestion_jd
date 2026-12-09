import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { color, radius, space, type } from "@/theme";

/** Codigo de 6 numeros en casilleros (un solo input escondido detras, asi pegar funciona). */
export function CodeInput({ value, onChange, length = 6 }: { value: string; onChange: (v: string) => void; length?: number }) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const digits = value.split("");
  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityLabel="Código de la agencia" style={styles.row}>
      {Array.from({ length }).map((_, i) => {
        const active = focused && (i === digits.length || (i === length - 1 && digits.length === length));
        return (
          <View key={i} style={[styles.box, active && styles.boxActive, digits[i] ? styles.boxFilled : null]}>
            <Text style={[type.title, { color: color.text }]}>{digits[i] ?? ""}</Text>
          </View>
        );
      })}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, "").slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hidden}
        caretHidden
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm },
  box: {
    flex: 1,
    aspectRatio: 0.86,
    maxHeight: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  boxFilled: { borderColor: color.textFaint },
  boxActive: { borderColor: color.text, borderWidth: 2 },
  hidden: { position: "absolute", width: "100%", height: "100%", opacity: 0.01 },
});
