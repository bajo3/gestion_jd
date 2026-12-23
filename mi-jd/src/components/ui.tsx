import { useEffect, useRef, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, font, HIT, motion, radius, space, type } from "@/theme";
import { haptic } from "@/lib/haptics";
import { milesInput, onlyDigits } from "@/lib/format";
import { BrandMark, BrandSplash, useReducedMotion } from "./motion";

export { color } from "@/theme";
export type IconName = ComponentProps<typeof Ionicons>["name"];

// --- Texto ---------------------------------------------------------------------------------

type Variant = keyof typeof type;
type Tone = "default" | "muted" | "faint" | "accent" | "success" | "warning" | "danger" | "onLight";

const TONES: Record<Tone, string> = {
  default: color.text,
  muted: color.textMuted,
  faint: color.textFaint,
  accent: color.accent,
  success: color.success,
  warning: color.warning,
  danger: color.danger,
  onLight: color.onLight,
};

export function T({
  variant = "body",
  tone = "default",
  style,
  children,
  numberOfLines,
  center,
}: {
  variant?: Variant;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  center?: boolean;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[type[variant], { color: TONES[tone] }, center && { textAlign: "center" }, style]}
      maxFontSizeMultiplier={1.4}
    >
      {children}
    </Text>
  );
}

// --- Pantallas -----------------------------------------------------------------------------

export function Screen({
  children,
  refreshing,
  onRefresh,
  edges = ["top"],
  contentStyle,
  footer,
  transparent,
}: {
  children: ReactNode;
  /** Sin fondo propio (para poner un degrade detras). */
  transparent?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ("top" | "bottom")[];
  contentStyle?: StyleProp<ViewStyle>;
  /** Barra fija abajo (acciones principales). */
  footer?: ReactNode;
}) {
  return (
    <SafeAreaView style={[s.safe, transparent && { backgroundColor: "transparent" }]} edges={edges}>
      <ScrollView
        contentContainerStyle={[s.scroll, contentStyle]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          onRefresh ? <RefreshControl tintColor={color.textMuted} refreshing={Boolean(refreshing)} onRefresh={onRefresh} /> : undefined
        }
      >
        {children}
      </ScrollView>
      {footer}
    </SafeAreaView>
  );
}

/** Titulo grande de pantalla con accion opcional a la derecha. */
export function LargeTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={s.largeTitle}>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="title">{title}</T>
        <BrandMark style={{ marginTop: 4, marginBottom: 6 }} />
        {subtitle ? <T tone="muted">{subtitle}</T> : null}
      </View>
      {right}
    </View>
  );
}

export function Section({
  title,
  action,
  onAction,
  children,
  style,
}: {
  title?: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: space.md }, style]}>
      {title ? (
        <View style={s.sectionHead}>
          <T variant="headline">{title}</T>
          {action && onAction ? (
            <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button">
              <T variant="label" tone="muted">{action}</T>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Barra fija inferior con las acciones principales de una pantalla. */
export function StickyBar({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView edges={["bottom"]} style={s.sticky}>
      <View style={s.stickyInner}>{children}</View>
    </SafeAreaView>
  );
}

// --- Superficies ---------------------------------------------------------------------------

export function Surface({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (!onPress) return <View style={[s.surface, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [s.surface, style, pressed && s.pressed]}
    >
      {children}
    </Pressable>
  );
}

/** Lista agrupada con divisores (filas tipo ajustes). */
export function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View style={[s.group, style]}>
      {items.map((child, index) => (
        <View key={index}>
          {index > 0 ? <View style={s.groupDivider} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

export function ListRow({
  icon,
  iconTone = "default",
  title,
  subtitle,
  value,
  onPress,
  chevron = Boolean(onPress),
  right,
}: {
  icon?: IconName;
  iconTone?: Tone;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  right?: ReactNode;
}) {
  const content = (
    <View style={s.row}>
      {icon ? (
        <View style={s.rowIcon}>
          <Ionicons name={icon} size={19} color={TONES[iconTone]} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="bodyStrong" numberOfLines={2}>{title}</T>
        {subtitle ? <T variant="caption" tone="muted">{subtitle}</T> : null}
      </View>
      {value ? <T tone="muted" style={{ maxWidth: "55%", textAlign: "right" }}>{value}</T> : null}
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={color.textFaint} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { backgroundColor: color.elevated }}>
      {content}
    </Pressable>
  );
}

// --- Controles -----------------------------------------------------------------------------

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  style,
  size = "lg",
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: "lg" | "md";
}) {
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: color.brand, fg: color.onBrand },
    secondary: { bg: color.elevated, fg: color.text, border: color.line },
    ghost: { bg: "transparent", fg: color.text },
    danger: { bg: color.dangerSoft, fg: color.danger },
  };
  const inactive = disabled || loading;
  // Deshabilitado: gris apagado en vez de transparencia (se lee mejor sobre fondo oscuro).
  const p = disabled && !loading ? { bg: color.elevated, fg: color.textFaint, border: palette[variant].border } : palette[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(inactive), busy: Boolean(loading) }}
      disabled={inactive}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [
        s.button,
        size === "md" && s.buttonMd,
        { backgroundColor: p.bg, borderColor: p.border ?? "transparent" },
        pressed && s.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={19} color={p.fg} /> : null}
          <Text style={[type.label, { fontSize: size === "md" ? 15 : 16, color: p.fg }]} maxFontSizeMultiplier={1.3}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  tone = "default",
  variant = "solid",
  size = HIT,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  tone?: Tone;
  variant?: "solid" | "glass" | "plain";
  size?: number;
}) {
  const bg = variant === "solid" ? color.elevated : variant === "glass" ? color.scrim : "transparent";
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: bg },
        pressed && s.pressed,
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.48)} color={TONES[tone]} />
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  prefix,
  ref,
  ...props
}: TextInputProps & { label: string; hint?: string; error?: string; prefix?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const secret = Boolean(props.secureTextEntry);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ gap: 6 }}>
      <T variant="label" tone="muted">{label}</T>
      <View style={[s.inputWrap, props.multiline && s.inputMultiline, error ? { borderColor: color.danger } : null]}>
        {prefix ? <T tone="muted" style={{ marginRight: 6 }}>{prefix}</T> : null}
        <TextInput
          ref={ref}
          placeholderTextColor={color.textFaint}
          selectionColor={color.accent}
          accessibilityLabel={label}
          {...props}
          secureTextEntry={secret && hidden}
          style={[s.input, props.multiline && { minHeight: 84, textAlignVertical: "top" }]}
        />
        {secret ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Mostrar contraseña" : "Ocultar contraseña"}
            style={{ paddingLeft: space.sm }}
          >
            <Ionicons name={hidden ? "eye-outline" : "eye-off-outline"} size={20} color={color.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <T variant="caption" tone="danger">{error}</T> : hint ? <T variant="caption" tone="faint">{hint}</T> : null}
    </View>
  );
}

/**
 * Campo de números (km, precios, costos, DNI): guarda solo los dígitos y los muestra con
 * puntos de miles mientras se escriben (45.000, 25.000.000). No usar para año, fechas ni códigos.
 */
export function NumberField({
  value,
  onChangeValue,
  ...props
}: Omit<Parameters<typeof Field>[0], "value" | "onChangeText"> & { value: string; onChangeValue: (digits: string) => void }) {
  return <Field keyboardType="number-pad" {...props} value={milesInput(value)} onChangeText={(t) => onChangeValue(onlyDigits(t))} />;
}

/** Buscador con lupa y boton para borrar. */
export function SearchField({ value, onChangeText, placeholder }: { value: string; onChangeText: (v: string) => void; placeholder: string }) {
  return (
    <View style={[s.inputWrap, { minHeight: 46 }]}>
      <Ionicons name="search" size={18} color={color.textFaint} style={{ marginRight: space.sm }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.textFaint}
        selectionColor={color.accent}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityLabel={placeholder}
        style={[s.input, { fontSize: 16 }]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Borrar búsqueda">
          <Ionicons name="close-circle" size={18} color={color.textFaint} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Hoja que sube desde abajo (opciones, ordenar, elegir foto). */
export function Sheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.sheetScrim} onPress={onClose} accessibilityLabel="Cerrar" />
      <SafeAreaView edges={["bottom"]} style={s.sheet}>
        <View style={s.sheetHandle} />
        {title ? <T variant="headline" style={{ paddingHorizontal: space.xl, paddingBottom: space.sm }}>{title}</T> : null}
        {children}
      </SafeAreaView>
    </Modal>
  );
}

/** Opcion de una hoja: icono, texto y tilde si esta elegida. */
export function SheetOption({ label, icon, selected, onPress }: { label: string; icon?: IconName; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      style={({ pressed }) => [s.sheetOption, pressed && { backgroundColor: color.elevated }]}
    >
      {icon ? <Ionicons name={icon} size={21} color={color.text} /> : null}
      <T variant="bodyStrong" style={{ flex: 1 }}>{label}</T>
      {selected ? <Ionicons name="checkmark" size={21} color={color.accent} /> : null}
    </Pressable>
  );
}

/** Circulo con iniciales. */
export function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.brand, alignItems: "center", justifyContent: "center" }}>
      <Text style={[type.headline, { color: color.onBrand, fontSize: size * 0.38, lineHeight: size * 0.46 }]}>{initials || "JD"}</Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(active) }}
      style={({ pressed }) => [s.chip, active && s.chipActive, pressed && s.pressed]}
    >
      {icon ? <Ionicons name={icon} size={16} color={active ? color.onBrand : color.textMuted} /> : null}
      <Text style={[type.label, { color: active ? color.onBrand : color.text }]} maxFontSizeMultiplier={1.3}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Fila de chips que se desplaza de costado. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingRight: space.lg }}>
      {children}
    </ScrollView>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <View style={s.segmented}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              haptic.select();
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[s.segment, active && s.segmentActive]}
          >
            <Text style={[type.label, { color: active ? color.onBrand : color.textMuted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// --- Indicadores ---------------------------------------------------------------------------

type PillTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";
const PILL: Record<PillTone, { bg: string; fg: string }> = {
  neutral: { bg: color.elevated, fg: color.textMuted },
  accent: { bg: color.accentSoft, fg: color.accent },
  success: { bg: color.successSoft, fg: color.success },
  warning: { bg: color.warningSoft, fg: color.warning },
  danger: { bg: color.dangerSoft, fg: color.danger },
  info: { bg: color.infoSoft, fg: color.info },
};

export function Pill({ label, tone = "neutral", icon }: { label: string; tone?: PillTone; icon?: IconName }) {
  const p = PILL[tone];
  return (
    <View style={[s.pill, { backgroundColor: p.bg }]}>
      {icon ? <Ionicons name={icon} size={13} color={p.fg} /> : null}
      <Text style={[type.micro, { color: p.fg }]}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, tone = "default" }: { value: number; tone?: "default" | "success" | "warning" | "danger" }) {
  const fill = tone === "danger" ? color.danger : tone === "warning" ? color.warning : tone === "success" ? color.success : color.text;
  const target = Math.max(0.03, Math.min(1, value));
  const reduce = useReducedMotion();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return anim.setValue(target);
    Animated.timing(anim, { toValue: target, duration: 700, delay: 150, useNativeDriver: false }).start();
  }, [anim, target, reduce]);
  return (
    <View style={s.progressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <Animated.View style={[s.progressFill, { width: anim.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }), backgroundColor: fill }]} />
    </View>
  );
}

export function Notice({ tone = "danger", children }: { tone?: "danger" | "success" | "info"; children?: ReactNode }) {
  if (!children) return null;
  const p = tone === "success" ? PILL.success : tone === "info" ? PILL.info : PILL.danger;
  const icon: IconName = tone === "success" ? "checkmark-circle" : tone === "info" ? "information-circle" : "alert-circle";
  return (
    <View style={[s.notice, { backgroundColor: p.bg }]} accessibilityLiveRegion="polite">
      <Ionicons name={icon} size={18} color={p.fg} />
      <Text style={[type.caption, { color: p.fg, flex: 1, fontSize: 14, lineHeight: 20 }]}>{children}</Text>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={26} color={color.textMuted} />
      </View>
      <T variant="bodyStrong" center>{title}</T>
      {text ? <T tone="muted" center>{text}</T> : null}
      {action && onAction ? <Button title={action} variant="secondary" size="md" onPress={onAction} style={{ marginTop: space.sm, alignSelf: "stretch" }} /> : null}
    </View>
  );
}

export function Loading() {
  return <BrandSplash />;
}

/** Bloque gris que late mientras carga (sin animacion si el sistema pide menos movimiento). */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: motion.slow * 2, useNativeDriver: Platform.OS !== "web" }),
          Animated.timing(opacity, { toValue: 0.5, duration: motion.slow * 2, useNativeDriver: Platform.OS !== "web" }),
        ]),
      );
      loop.start();
    });
    return () => loop?.stop();
  }, [opacity]);
  return <Animated.View style={[{ backgroundColor: color.elevated, borderRadius: radius.md, opacity }, style]} />;
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: color.line }} />;
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.bg },
  scroll: { paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.huge, gap: space.xxl },
  largeTitle: { flexDirection: "row", alignItems: "flex-end", gap: space.md, paddingTop: space.sm },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  surface: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  group: { backgroundColor: color.surface, borderRadius: radius.lg, overflow: "hidden" },
  groupDivider: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginLeft: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, minHeight: 56, paddingVertical: space.md },
  rowIcon: { width: 34, height: 34, borderRadius: radius.sm, backgroundColor: color.elevated, alignItems: "center", justifyContent: "center" },
  button: {
    minHeight: 54,
    borderRadius: radius.md,
    paddingHorizontal: space.xl,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    borderWidth: 1,
  },
  buttonMd: { minHeight: HIT },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: color.surface,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    minHeight: 52,
    borderWidth: 1,
    borderColor: color.line,
  },
  input: { flex: 1, color: color.text, fontSize: 17, fontFamily: font.medium, paddingVertical: 12, ...Platform.select({ web: { outlineStyle: "none" } as unknown as TextStyle, default: {} }) },
  inputMultiline: { alignItems: "flex-start" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
  },
  chipActive: { backgroundColor: color.brand, borderColor: color.brand },
  segmented: { flexDirection: "row", backgroundColor: color.elevated, borderRadius: radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  segmentActive: { backgroundColor: color.brand },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: color.elevated, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3 },
  notice: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", padding: space.md, borderRadius: radius.md },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xxxl, paddingHorizontal: space.xl, backgroundColor: color.surface, borderRadius: radius.lg },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.elevated, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  sheetScrim: { flex: 1, backgroundColor: "rgba(5,5,6,0.6)" },
  sheet: { backgroundColor: color.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: space.md },
  sheetHandle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: color.line, marginTop: space.sm, marginBottom: space.md },
  sheetOption: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 54, paddingHorizontal: space.xl },
  sticky: { backgroundColor: color.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  stickyInner: { flexDirection: "row", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm },
});
