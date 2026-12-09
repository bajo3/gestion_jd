// Sistema de diseño de Mi JD.
// Oscuro y sobrio como la marca (negro y blanco). Neutros apenas tibios, nunca negro ni blanco puros.
// Un solo acento, el rojo del logo: acciones principales, selecciones, favoritos y avisos.

export const color = {
  bg: "#0C0C0E",
  surface: "#151518",
  elevated: "#1D1D21",
  line: "#2B2B31",
  lineSoft: "#212126",
  text: "#F3F2EF",
  textMuted: "#A3A2A8",
  textFaint: "#7C7B82",
  onLight: "#0C0C0E",
  /** Rojo del logo: botones principales, selecciones, pestaña activa. Texto encima: onBrand. */
  brand: "#EC1853",
  brandPressed: "#C9124A",
  brandSoft: "rgba(236,24,83,0.16)",
  brandGlow: "rgba(236,24,83,0.28)",
  onBrand: "#FBF9F7",
  /** Version mas clara del rojo para texto chico e iconos sobre fondo oscuro (contraste AA). */
  accent: "#F23D6D",
  accentSoft: "rgba(242,61,109,0.14)",
  success: "#52C28C",
  successSoft: "rgba(82,194,140,0.14)",
  warning: "#E5B451",
  warningSoft: "rgba(229,180,81,0.14)",
  danger: "#EE6262",
  dangerSoft: "rgba(238,98,98,0.14)",
  info: "#8AAEF5",
  infoSoft: "rgba(138,174,245,0.14)",
  scrim: "rgba(12,12,14,0.55)",
} as const;

export const font = {
  regular: "Barlow_400Regular",
  medium: "Barlow_500Medium",
  semibold: "Barlow_600SemiBold",
  bold: "Barlow_700Bold",
  display: "BarlowSemiCondensed_700Bold",
  displaySemi: "BarlowSemiCondensed_600SemiBold",
  displayHeavy: "BarlowSemiCondensed_800ExtraBold",
} as const;

/** Escala tipografica (cada paso >= 1.25x). */
export const type = {
  display: { fontFamily: font.displayHeavy, fontSize: 38, lineHeight: 42, letterSpacing: -0.4 },
  title: { fontFamily: font.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.2 },
  headline: { fontFamily: font.display, fontSize: 21, lineHeight: 26 },
  price: { fontFamily: font.displayHeavy, fontSize: 30, lineHeight: 34, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  micro: { fontFamily: font.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.4 },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

/** Area tactil minima. */
export const HIT = 44;

/** Duraciones de animacion (salida rapida, nunca mas de 400 ms). */
export const motion = { fast: 160, base: 260, slow: 380 } as const;
