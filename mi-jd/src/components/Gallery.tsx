import { useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { color, radius, space, type } from "@/theme";
import { IconButton } from "./ui";
import { Photo } from "./Photo";

function indexFrom(event: NativeSyntheticEvent<NativeScrollEvent>, width: number) {
  return Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width));
}

function Counter({ index, total, bottom }: { index: number; total: number; bottom: number }) {
  if (total < 2) return null;
  return (
    <View style={[styles.counter, { bottom }]} pointerEvents="none">
      <Text style={[type.micro, { color: color.text }]}>{index + 1} / {total}</Text>
    </View>
  );
}

/** Galeria deslizable de ancho completo. Tocar una foto abre el visor a pantalla completa. */
/** overlap: cuanto tapa el contenido de abajo (para subir los puntitos). */
export function Gallery({ photos, height, rounded = false, overlap = 0 }: { photos: string[]; height?: number; rounded?: boolean; overlap?: number }) {
  const { width: screen } = useWindowDimensions();
  const width = rounded ? screen - space.xl * 2 : screen;
  const h = height ?? Math.round(width * 0.75);
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);

  if (!photos.length) return <Photo brand style={{ width, height: h, borderRadius: rounded ? radius.lg : 0 }} />;

  return (
    <View style={{ width, height: h, borderRadius: rounded ? radius.lg : 0, overflow: "hidden" }}>
      <FlatList
        data={photos}
        keyExtractor={(uri, i) => `${uri}-${i}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(indexFrom(e, width))}
        renderItem={({ item, index: i }) => (
          <Pressable onPress={() => setViewer(i)} accessibilityRole="imagebutton" accessibilityLabel={`Foto ${i + 1} de ${photos.length}. Tocá para agrandar`}>
            <Photo uri={item} style={{ width, height: h }} priority={i === 0 ? "high" : "normal"} />
          </Pressable>
        )}
      />
      {photos.length > 1 ? (
        <View style={[styles.dots, { bottom: space.md + overlap }]} pointerEvents="none">
          {photos.slice(0, 12).map((_, i) => (
            <View key={i} style={[styles.dot, i === Math.min(index, 11) && styles.dotActive]} />
          ))}
        </View>
      ) : null}
      <Counter index={index} total={photos.length} bottom={space.md + overlap} />
      <PhotoViewer photos={photos} start={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}

/** Visor a pantalla completa con fondo negro, contador y miniaturas. */
export function PhotoViewer({ photos, start, onClose }: { photos: string[]; start: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(start ?? 0);
  const [list, setList] = useState<FlatList<string> | null>(null);

  function go(i: number) {
    setIndex(i);
    list?.scrollToIndex({ index: i, animated: true });
  }

  return (
    <Modal visible={start !== null} animationType="fade" onRequestClose={onClose} onShow={() => setIndex(start ?? 0)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "#050506" }}>
        <FlatList
          ref={setList}
          data={photos}
          keyExtractor={(uri, i) => `${uri}-${i}`}
          horizontal
          pagingEnabled
          initialScrollIndex={start ?? 0}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(indexFrom(e, width))}
          renderItem={({ item }) => (
            <ScrollView
              style={{ width, height }}
              contentContainerStyle={{ flex: 1, justifyContent: "center" }}
              maximumZoomScale={3}
              minimumZoomScale={1}
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Photo uri={item} style={{ width, height: height * 0.7, backgroundColor: "transparent" }} contentFit="contain" />
            </ScrollView>
          )}
        />
        <SafeAreaView style={styles.viewerTop} edges={["top"]} pointerEvents="box-none">
          <Text style={[type.label, { color: color.text }]}>{index + 1} de {photos.length}</Text>
          <IconButton icon="close" label="Cerrar" variant="glass" onPress={onClose} />
        </SafeAreaView>
        {photos.length > 1 ? (
          <SafeAreaView style={styles.viewerBottom} edges={["bottom"]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl }}>
              {photos.map((uri, i) => (
                <Pressable key={`${uri}-${i}`} onPress={() => go(i)} accessibilityLabel={`Ver foto ${i + 1}`}>
                  <Photo uri={uri} style={[styles.thumb, i === index && styles.thumbActive]} />
                </Pressable>
              ))}
            </ScrollView>
          </SafeAreaView>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dots: { position: "absolute", bottom: space.md, alignSelf: "center", flexDirection: "row", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(243,242,239,0.45)" },
  dotActive: { backgroundColor: color.brand, width: 16 },
  counter: {
    position: "absolute",
    right: space.md,
    bottom: space.md,
    backgroundColor: color.scrim,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  viewerTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
  },
  viewerBottom: { position: "absolute", bottom: 0, left: 0, right: 0, paddingBottom: space.md },
  thumb: { width: 64, height: 48, borderRadius: radius.sm, opacity: 0.55 },
  thumbActive: { opacity: 1, borderWidth: 2, borderColor: color.brand },
});
