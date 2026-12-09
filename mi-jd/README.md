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

Necesita una cuenta gratis de Expo:

```bash
npx eas-cli@latest login
npx eas-cli@latest init          # crea el proyecto y guarda el projectId en app.json (activa los push)
npx eas-cli@latest build -p android --profile preview
```

Al terminar da un link para descargar el `.apk`. Ese link se puede poner en `ANDROID_URL` de
`public/mi-jd.html` (la página a la que lleva el QR del CRM).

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
npm test          # recordatorios
npm run typecheck
```
