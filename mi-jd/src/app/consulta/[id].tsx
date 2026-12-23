import { useCallback, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { fullTitle, useCatalog } from "@/lib/catalog";
import { money, relative, REQUEST_LABELS, vehicleName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { threadOf } from "@/lib/thread";
import type { RequestMessage } from "@/lib/types";
import { toast } from "@/components/Toast";
import { OfflineNotice } from "@/components/OfflineNotice";
import { EmptyState, IconButton, Notice, Screen, Skeleton, T } from "@/components/ui";
import { color, font, radius, space } from "@/theme";

function Bubble({ message }: { message: RequestMessage }) {
  const mine = message.de === "cliente";
  return (
    <View style={{ alignItems: mine ? "flex-end" : "flex-start", gap: 4 }} accessible accessibilityLabel={`${mine ? "Vos" : "La agencia"}, ${relative(message.at)}: ${message.texto}`}>
      <View style={[styles.bubble, mine ? styles.mine : styles.agency]}>
        <T style={mine ? { color: color.onBrand } : undefined}>{message.texto}</T>
      </View>
      <T variant="caption" tone="faint">{`${mine ? "Vos" : "La agencia"} · ${relative(message.at)}`}</T>
    </View>
  );
}

/** Una consulta como conversación: lo que se dijeron y dónde contestar. */
export default function Consulta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { me, loading, refresh, markSeen, unread } = useSession();
  const { items } = useCatalog();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const request = me?.requests.find((r) => r.id === id);
  const isUnread = unread.some((r) => r.id === id);

  useFocusEffect(
    useCallback(() => {
      if (isUnread && request) markSeen(request);
    }, [isUnread, request, markSeen]),
  );

  if (!request) {
    return (
      <Screen edges={["bottom"]} refreshing={loading} onRefresh={() => void refresh()}>
        {loading || !me ? (
          <View style={{ gap: space.lg }}>
            <Skeleton style={{ height: 64, width: "70%", alignSelf: "flex-end", borderRadius: radius.lg }} />
            <Skeleton style={{ height: 90, width: "75%", borderRadius: radius.lg }} />
          </View>
        ) : (
          <EmptyState icon="chatbubbles-outline" title="No encontramos esta consulta" action="Ver mis consultas" onAction={() => router.replace("/(tabs)/consultas")} />
        )}
      </Screen>
    );
  }

  const messages = threadOf(request);
  const unit = request.price_list_id ? items.find((i) => i.id === request.price_list_id) : undefined;
  const car = me?.vehicles.find((v) => v.id === request.vehicle_id);
  const about =
    request.tipo === "consignacion" && request.datos
      ? `${[request.datos.marca, request.datos.modelo, request.datos.anio].filter(Boolean).join(" ")} · ${money(request.datos.precio, request.datos.moneda)}`
      : unit
        ? fullTitle(unit)
        : car
          ? vehicleName(car)
          : "";
  const waiting = request.estado !== "descartada" && !request.respuesta;

  async function send() {
    const texto = draft.trim();
    if (!texto || sending) return;
    setSending(true);
    setError("");
    try {
      await api.replyRequest(request!.id, texto);
      haptic.success();
      setDraft("");
      toast("Enviado. Te avisamos cuando respondan.");
      await refresh();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior="padding" keyboardVerticalOffset={insets.top + (Platform.OS === "ios" ? 44 : 56)}>
      <Stack.Screen options={{ title: REQUEST_LABELS[request.tipo] }} />
      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        <OfflineNotice />
        {about ? <T variant="label" tone="muted" center>{about}</T> : null}
        {messages.length ? null : <T tone="muted" center>{`La mandaste ${relative(request.created_at)}, sin mensaje.`}</T>}
        {messages.map((m, i) => <Bubble key={`${m.at}-${i}`} message={m} />)}
        {waiting ? <T variant="caption" tone="faint" center>{request.estado === "en_curso" ? "La agencia ya la está viendo." : "La agencia ya la recibió. Te avisamos cuando responda."}</T> : null}
      </ScrollView>
      <SafeAreaView edges={["bottom"]} style={styles.bar}>
        <Notice>{error}</Notice>
        <View style={styles.composer}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={request.respuesta ? "Escribí tu respuesta" : "Agregá algo más"}
            placeholderTextColor={color.textFaint}
            selectionColor={color.accent}
            multiline
            maxLength={2000}
            accessibilityLabel="Tu respuesta"
            style={styles.input}
          />
          <IconButton icon={sending ? "hourglass-outline" : "send"} label="Enviar" tone={draft.trim() ? "accent" : "faint"} onPress={() => void send()} />
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 1, justifyContent: "flex-end", padding: space.xl, gap: space.lg },
  bubble: { maxWidth: "86%", paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.lg },
  mine: { backgroundColor: color.brandPressed, borderBottomRightRadius: 4 },
  agency: { backgroundColor: color.elevated, borderBottomLeftRadius: 4 },
  bar: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line, backgroundColor: color.bg },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: space.sm },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 130,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
    paddingHorizontal: space.lg,
    paddingTop: 12,
    paddingBottom: 12,
    color: color.text,
    fontFamily: font.regular,
    fontSize: 16,
  },
});
