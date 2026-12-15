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
- **Venta**: registra la venta y descuenta el stock automáticamente. Cuenta corriente queda como pendiente.
- **Gasto**: gastos del mes.
- **Análisis**: rendimiento del mes en curso (bolsas y kg producidos vs vendidos, merma, $ por kg, costo por kg, gastos por categoría) y el historial de meses cerrados.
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
