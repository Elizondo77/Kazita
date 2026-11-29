# Guía Rápida: Versionado Automático y APK de Kazita

El flujo en `.github/workflows/build-apk.yml` incrementa la versión automáticamente en cada actualización, compila el instalador `.apk` de Android (`com.kazita.app`) mediante Capacitor y lo publica directamente en **GitHub Releases**.

## 1. Versionado automático secuencial
En cada push a `main` o `master` (o ejecución manual desde GitHub Actions), el script `scripts/bump-version.mjs` sube la versión automáticamente y sincroniza `package.json`, `src/types.ts` y `android/app/build.gradle`:

- `2.1.0` → `2.1.1` → `2.1.2` → ... → `2.1.9` → `2.2.0`
- Al llegar a `X.Y.9`, la siguiente actualización pasa automáticamente a `X.(Y+1).0` (y de `X.9.9` a `(X+1).0.0`).
- Si quieres probar o adelantar la versión localmente: `npm run version:bump`.

## 2. Cómo disparar la compilación y liberación del APK
- **Por tag (`v*`, ej. `v1.2.0`):** al hacer push de un tag `v*`, se compila esa versión en Capacitor/Android, se publica el APK en **GitHub Releases** y automáticamente se incrementa la siguiente versión en la rama principal (`1.2.0` → `1.2.1`, o `1.2.9` → `1.3.0`).
- **Automático por rama:** al subir cambios a tu rama `main` o `master` en GitHub.
- **Manual:** desde GitHub → pestaña **Actions** → **Compilar y Publicar APK Android (Kazita)** → **Run workflow**.
- En cada ejecución se publica un Release (`vX.Y.Z`) marcado como *Latest* con dos archivos adjuntos:
  - `kazita-android.apk` (nombre fijo para que el botón de descarga siempre apunte a la última versión).
  - `kazita-vX.Y.Z.apk` (copia con el número de versión).

## 3. Secrets opcionales para firmar la APK en modo Release
Si aún no configuras secrets, el flujo genera un APK universal instalable (`debug-universal`). Para firmar la APK de producción con tu propia llave, agrega estos 4 Secrets en **Settings → Secrets and variables → Actions** de tu repositorio:

| Secret | Qué colocar |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Contenido de tu archivo `.jks` / `.keystore` convertido a Base64 (`base64 -w 0 mi-llave.jks`) |
| `ANDROID_KEYSTORE_PASSWORD` | Contraseña del almacén de llaves (keystore) |
| `ANDROID_KEY_ALIAS` | Alias de la llave dentro del keystore |
| `ANDROID_KEY_PASSWORD` | Contraseña del alias de la llave |

## 4. Enlace en la página de descarga (`docs/index.html` y `/descargar`)
Antes de publicar la página para tus usuarios finales en GitHub Pages, actualiza `TU-USUARIO` en:
- `docs/index.html`
- `src/components/KazitaDownloadPage.tsx` (`KAZITA_APK_DOWNLOAD_URL`)

para que apunten a:
`https://github.com/TU-USUARIO/kazita/releases/latest/download/kazita-android.apk`
