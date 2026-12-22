# Mi JD

App para clientes de Jesús Díaz Automotores (Expo / React Native). Habla solo con los endpoints
`/api/mi/*` del proyecto de Vercel del CRM; nunca usa la anon key de Supabase.

## Probar en el celular

```bash
cd mi-jd
npm install
npx expo start
```

Escaneá el QR con **Expo Go** (Android o iPhone). Expo Go no recibe notificaciones push:
el resto funciona igual.

Por defecto la app apunta a `https://gestion-jd.vercel.app` (`extra.apiUrl` en `app.json`).
Para otro servidor: `EXPO_PUBLIC_API_URL=https://... npx expo start`.
El WhatsApp de la agencia va en `extra.agenciaWhatsapp` (con código de país, ej. `5492494123456`)
o en `EXPO_PUBLIC_AGENCIA_WHATSAPP`.

## APK para instalar sin tienda (Android)

El proyecto de Expo ya existe (`@bajo31/mi-jd`, el projectId está en `app.json`) y la clave de firma
de Android la guarda Expo en esa cuenta. Para un APK nuevo:

```bash
npx eas-cli@latest login          # con la cuenta bajo31
npx eas-cli@latest build -p android --profile preview
```

Los avisos push en el APK necesitan además Firebase (FCM) cargado en Expo; sin eso la app anda
igual, solo que sin notificaciones.

Al terminar da un link para descargar el `.apk`. Ese link se puede poner en `ANDROID_URL` de
`public/mi-jd.html` (la página a la que lleva el QR del CRM).

## Datos del catálogo

La lista de precios se escribe a mano ("fac abierta", "125,000", "at"). `src/lib/units.ts` lo pasa a algo
presentable solo al mostrarlo: la base no cambia. Si aparece una forma nueva de escribir un dato, se suma ahí
y en `test/units.test.ts`. Filtros y orden están en `src/lib/filters.ts`; los pesos y los dólares se ordenan
aparte porque la app no maneja cotización.

Los vistos recientemente y la comparación se guardan solo en el teléfono (`src/lib/lists.ts`) y se borran al
cerrar sesión.

## Requisitos del lado del CRM

1. Aplicar `supabase/migrations/20261209_mi_jd.sql` y `20261209b_mi_jd_fotos.sql` (varias fotos por unidad).
2. En Vercel (proyecto del CRM): `SUPABASE_SERVICE_ROLE_KEY` y `MI_JD_SESSION_SECRET`
   (ver `.env.example` en la raíz).

Las fotos del catálogo se cargan en el CRM, en la lista de precios: cada unidad tiene "Fotos para Mi JD"
(subir varias, ordenar y elegir la portada). La primera es la que se ve en el listado.

## Diseño

- Colores, tipografía (Barlow) y escalas en `src/theme/index.ts`. Componentes base en `src/components/ui.tsx`.
- Un solo acento: el rojo de la marca, para favoritos, avisos y novedades. Todo lo demás en neutros.
- Para revisar pantallas en la compu: `npx expo start --web` (en la web la sesión se guarda en el navegador y no hay notificaciones).

## Pendiente de la agencia

En `src/lib/config.ts` y `src/lib/rules.ts`: sucursales, precio a mostrar en el catálogo y reglas de service
(hoy 10.000 km o 12 meses; las mismas están en `api/daily.js`).

## Pruebas

```bash
npm test          # recordatorios, filtros, datos del catálogo y gastos
npm run typecheck
```
