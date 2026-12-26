# Hielo Attilio – App de gestión

App para Android e iOS (React Native + Expo) que usa las planillas de Google Drive como base de datos.

## Dónde están los datos
Carpeta de Drive **Hielo Attilio - Gestión**:
- `Maestros`: Productos, Clientes, Proveedores, Categorías de gasto y Meses (estado de cada mes).
- `AAAA/AAAA-MM Mes` (ej. `2026/2026-12 Diciembre`): una planilla por mes con Stock inicial,
  Movimientos stock, Ventas, Gastos, Cobros y Cierre (se calcula solo).

## Usuarios y perfiles
Se cargan en `Maestros > Usuarios` (mail de Google, nombre, perfil, activo):
- **ADMIN**: todas las pestañas.
- **OPERADOR**: Inicio (solo stock), Stock y Venta.
- **CONTABLE**: Inicio, Gasto, Análisis y Cierre.

Las planillas quedan solo en el Drive del administrador: la app pasa por un Apps Script
(`apps-script/`) que verifica el perfil de cada usuario. No hace falta compartir la carpeta.

## Qué hace la app
- **Inicio**: stock actual por producto (marca en rojo lo que está bajo el mínimo) y resultado del mes.
- **Stock**: bolsas de hielo (producción y ajustes) y bolsas plásticas vacías (compras, pérdidas y ajustes). Producir hielo descuenta solo las bolsas plásticas del mismo tamaño; avisa cuando quedan menos del mínimo (`Maestros > Insumos`).
- **Venta**: registra la venta y descuenta el stock automáticamente. Con la opción **Regalo** las bolsas salen del stock (movimiento `REGALO`) sin sumar a las ventas.
- **Gasto**: gastos del mes.
- **Análisis**: rendimiento del mes en curso (bolsas y kg producidos vs vendidos, merma, $ por kg, costo por kg, gastos por categoría), las bolsas de hielo vendidas por día (y a quién) y el historial de meses cerrados.
- **Cierre**: muestra y registra el reparto (gastos, % de inversión y ganancia entre los dos socios, configurable en `Maestros > Reparto`, registrado en `Maestros > Repartos`), guarda las estadísticas del mes en `Maestros > Estadisticas` y `Estadisticas productos`, cierra el mes, crea la planilla del mes siguiente con el stock final como inicial
  y marca el mes como CERRADO (la app no deja cargar más en un mes cerrado).

Los productos, clientes, proveedores y categorías se editan directamente en la planilla `Maestros`.

## Configuración (una sola vez)
1. Entrar a https://console.cloud.google.com con la cuenta de la empresa y crear un proyecto "Hielo Attilio".
2. Instalar el intermediario siguiendo `apps-script/README.md` y cargar su URL en `API_URL` (`src/config.ts` o `EXPO_PUBLIC_API_URL` en `.env`).
3. En **Pantalla de consentimiento de OAuth**: tipo *Externo*, modo *Prueba*, y agregar como
   *usuarios de prueba* los mails de quienes van a usar la app.
4. En **Credenciales > Crear credenciales > ID de cliente de OAuth**, crear:
   - Tipo **Aplicación web**, con origen autorizado `http://localhost:8081` y URI de redirección `http://localhost:8081`.
   - Tipo **Android**, paquete `com.hieloattilio.app` (y la huella SHA-1 del build).
   - Tipo **iOS**, bundle ID `com.hieloattilio.app`.
5. El Client ID web ya viene cargado en `src/config.ts`. Los de Android/iOS van en `.env` (ver `.env.example`).

## Probarla
```bash
npm install
npx expo start --web      # la abre en el navegador de la compu (lo más rápido para probar)
```
Para el celular, el login de Google necesita un "development build" (no funciona en Expo Go):
```bash
npx expo run:android      # con Android Studio, o
npx eas build --profile development --platform android   # en la nube, con cuenta de Expo
```
Para iOS hace falta una Mac con Xcode o EAS Build y una cuenta de Apple Developer.

## Android (app instalable) e iPhone (web)

### Android: compilar el APK con EAS (en la nube, gratis)
1. Crear una cuenta en https://expo.dev y en la terminal:
   ```
   npm install -g eas-cli
   eas login
   eas init          # vincula el proyecto (agrega el projectId en app.json)
   eas build -p android --profile preview
   ```
   La primera vez pregunta si genera la clave de firma (keystore): responder que sí.
2. Ver la huella SHA-1 de esa clave: `eas credentials -p android` > Keystore.
3. En Google Cloud > Credenciales > Crear ID de cliente OAuth > **Android**:
   paquete `com.hieloattilio.app` y la SHA-1 del paso anterior. (No hace falta copiarlo en la app:
   el login nativo usa el Client ID web y Google valida el paquete + SHA-1.)
4. Al terminar el build, EAS da un link/QR para bajar e instalar el APK en el celular.

El login en Android usa `@react-native-google-signin/google-signin` y manda un ID token al Apps Script,
que lo valida contra el Client ID web. No funciona en Expo Go (necesita el APK).

### iPhone: usar la versión web
1. Publicar la web en EAS Hosting:
   ```
   npx expo export --platform web
   eas deploy --prod
   ```
   Queda en `https://<nombre>.expo.app`.
2. En Google Cloud, en el Client ID **web**, agregar esa URL en "Orígenes autorizados de JavaScript".
3. En el iPhone: abrir la URL en Safari > Compartir > "Agregar a inicio".

### iOS nativo (más adelante)
Requiere cuenta Apple Developer paga. Crear un Client ID de **iOS** (bundle `com.hieloattilio.app`),
ponerlo en `src/ids.json` (`GOOGLE_IOS_CLIENT_ID`) y compilar con `eas build -p ios`.
