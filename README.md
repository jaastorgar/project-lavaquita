# La Vaquita

Aplicación móvil desarrollada con **React Native + Expo** para llevar el control de ahorros en monedas chilenas (`$10`, `$50`, `$100 chica`, `$100 grande` y `$500`) con almacenamiento local en SQLite y acceso protegido por PIN.

## Funcionalidades

- **Acceso protegido por PIN y biometría:** PIN almacenado de forma segura (`expo-secure-store`), desbloqueo opcional con huella digital / Face ID (`expo-local-authentication`), cambio de PIN desde Ajustes y re-bloqueo automático al volver desde segundo plano.
- **Control por denominación:** íconos visuales de monedas chilenas (`$10`, `$50`, `$100 chica` bimetálica, `$100 grande` y `$500` bimetálica), cantidad acumulada y monto total por moneda.
- **Registro y descuento rápido:** atajos `+1`, `+5`, `+10` y `Todas`, stock disponible en pantalla, vista previa del monto, validación de enteros y feedback háptico (`expo-haptics`).
- **Historial agrupado:** listado virtualizado por mes y día en zona horaria `America/Santiago`, con eliminación individual validada.
- **Análisis anual:** resumen de ahorros y cantidad de movimientos agrupados por año en zona horaria de Chile.

## Estructura del proyecto

```text
la-vaquita/
├── App.js                        # Arranque, SafeAreaProvider, StatusBar e init de BD
├── app.json                      # Configuración de Expo y EAS Updates
├── eas.json                      # Perfiles de build (development, preview, production)
├── assets/images/                # Íconos (1024x1024) y pantalla de splash
└── src/
    ├── AppNavigator.js           # Navegación stack principal
    ├── components/
    │   ├── CoinCard.js           # Tarjeta de denominación con acciones +/-
    │   └── TotalCard.js          # Tarjeta destacada de totales
    ├── db/
    │   ├── database.js           # Conexión singleton, consultas y transacciones SQLite
    │   └── schema.js             # Esquema, índices y migración idempotente de monedas
    ├── screens/
    │   ├── SplashScreen.js       # Bienvenida inicial
    │   ├── LoginScreen.js        # Creación y verificación de PIN
    │   ├── HomeScreen.js         # Resumen general y lista de monedas
    │   ├── AddCoinScreen.js      # Registrar o descontar monedas
    │   ├── HistoryScreen.js      # Historial con SectionList y borrado individual
    │   ├── YearAnalysisScreen.js # Totales por año
    │   └── SettingsScreen.js     # Huella digital, bloqueo automático y cambio de PIN
    └── utils/
        ├── calculations.js       # Formateo CLP, fechas (America/Santiago) y agrupaciones
        ├── haptics.js            # Feedback háptico seguro
        └── security.js           # PIN, biometría y configuración de bloqueo automático
```

## Requisitos y ejecución local

```bash
cd la-vaquita
npm install
npm start
```

Comandos disponibles en `la-vaquita/package.json`:

- `npm start`: inicia el servidor de desarrollo de Expo.
- `npm run android`: compila y ejecuta en Android.
- `npm run ios`: compila y ejecuta en iOS.
- `npm run web`: inicia la versión web.

## Build con EAS

```bash
cd la-vaquita
eas build --platform android --profile preview
```
