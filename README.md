# Mantenimiento de autos

Aplicación web para gestionar el mantenimiento de una flota de vehículos identificados por **dominio**: ítems de mantenimiento (12 meses o 10.000 km, o km fijo), historial de services, estado total del vehículo, documentación (seguro, VTV, patente, matafuego…), caja chica con formas de pago, insumos y stock, contactos y proveedores, impresión y manual de uso. Funciona en computadora, tablet y celular.

- **Hosting:** Vercel (sitio estático, sin compilación).
- **Base de datos:** Cloud Firestore (Firebase).
- **Inicio de sesión:** Firebase Authentication (Google y, opcionalmente, email y contraseña).

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La aplicación completa. |
| `firebase-config.js` | Datos de tu proyecto de Firebase (hay que completarlo). |
| `firebase-shim.js` | Conecta la app con Firestore, el inicio de sesión, los roles, las descargas y la impresión. |
| `firestore.rules` | Reglas de seguridad de la base de datos. |
| `firebase.json` | Para publicar las reglas con la línea de comandos de Firebase (opcional). |
| `vercel.json` | Configuración de Vercel. |

## Puesta en marcha

### 1. Crear el proyecto de Firebase
1. Entrá en <https://console.firebase.google.com> → **Agregar proyecto** (por ejemplo `mantenimiento-autos`). Google Analytics no es necesario.
2. **Compilación → Firestore Database → Crear base de datos** → modo **producción** → ubicación `southamerica-east1 (São Paulo)`.
3. **Compilación → Authentication → Comenzar** → en **Método de acceso** habilitá **Google** (y si querés, **Correo electrónico/contraseña**).
4. **⚙ Configuración del proyecto → General → Tus apps → Web (`</>`)** → registrá la app (sin Hosting) y copiá el bloque `firebaseConfig`.

### 2. Completar `firebase-config.js`
Reemplazá los valores de ejemplo por los de tu proyecto (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId) y subí el cambio a GitHub. Estos valores no son secretos: la seguridad la dan las reglas.

### 3. Publicar las reglas de seguridad
**Firestore Database → Reglas** → pegá el contenido de `firestore.rules` → **Publicar**.

### 4. Crear el primer administrador
**Firestore Database → Datos → Iniciar colección**:
- ID de la colección: `admins`
- ID del documento: tu email en **minúsculas** (el de tu cuenta de Google), por ejemplo `juan.perez@gmail.com`
- Un campo cualquiera, por ejemplo `rol` = `administrador`.

Los demás usuarios los agregás desde la app: **Inicio ▾ → Usuarios habilitados**.

### 5. Publicar en Vercel
1. Entrá en <https://vercel.com/new> e importá el repositorio `mantenimiento-de-autos`.
2. **Framework Preset:** `Other`. Sin comando de compilación. **Output directory:** la raíz (`.`).
3. **Deploy.** Vercel te da una dirección como `https://mantenimiento-de-autos.vercel.app`.
4. En Firebase: **Authentication → Configuración → Dominios autorizados → Agregar dominio** → pegá ese dominio (sin `https://`).

Cada vez que se sube un cambio a la rama `main`, Vercel publica la nueva versión solo.

### 6. Pasar los datos desde la versión de Claude
1. En la app de Claude: **Inicio → Respaldo de datos → Exportar respaldo (.json)**.
2. En la app publicada en Vercel (como administrador): **Inicio → Respaldo de datos → Importar respaldo** y elegí ese archivo.

> No subas los respaldos al repositorio: tienen datos personales. El `.gitignore` ya los excluye.

## Roles

| | Administrador | Usuario habilitado |
|---|:-:|:-:|
| Vehículos, ítems, services, historial, estado total | ✓ | ✓ |
| Insumos y stock, contactos, alertas, impresión | ✓ | ✓ |
| Caja chica y documentación | ✓ | — |
| Respaldo (exportar / importar) y usuarios habilitados | ✓ | — |

Cualquier otra cuenta que intente ingresar ve el mensaje **Sin acceso**.
