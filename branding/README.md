# Logos

## Navidad 2026 (activo desde 09/12/2026)

`public/logo-jd-negro.png` (menú lateral, login y todos los PDF) y `public/logo.png`
(landing `mi-jd.html`) tienen la versión navideña.

- `navidad-2026/logo-navidad-horizontal-fuente.png`: archivo original recibido (2048×768).
- `navidad-2026/logo-navidad-horizontal.png`: el mismo, llevado a la proporción del logo
  de siempre (749:217, 1498×434) con bordes negros a los costados y un recorte mínimo
  arriba/abajo, para que los PDF (`JD_LOGO_RATIO` en `src/pdf/common.ts`) y el menú no se
  deformen ni se corra el texto.
- `navidad-2026/logo-navidad-sucursal-0km.png`: versión cuadrada «Sucursal 0 km». No se usa
  en esta app; queda guardada para redes/perfiles.

## Volver al logo de siempre (después de las fiestas)

```sh
cp branding/original/logo-jd-negro.png public/logo-jd-negro.png
cp branding/original/logo.png public/logo.png
```

Commit + deploy. No hace falta tocar código.
