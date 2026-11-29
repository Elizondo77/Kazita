# Guía Rápida: Compilar y Firmar la APK de Kazita

El flujo automático en `.github/workflows/build-apk.yml` genera el instalador `.apk` de Android (`com.kazita.app`) mediante Capacitor y lo publica en **GitHub Releases**.

## 1. Cuándo se compila la APK
- **Automáticamente** al crear y subir una etiqueta (tag) que comience con `v`, por ejemplo:
  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```
- **Manualmente** desde GitHub: pestaña **Actions** → **Compilar y Publicar APK Android (Kazita)** → **Run workflow**.

## 2. Secrets opcionales para firmar la APK en modo Release
Si no configuras secrets, el flujo compilará un APK universal (`app-debug.apk` renombrado a `kazita-android.apk`) listo para pruebas e instalación directa.  
Para firmar la APK de distribución con tu propia llave de Android, agrega estos 4 Secrets en **Settings → Secrets and variables → Actions** de tu repositorio:

| Secret | Qué colocar |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Contenido de tu archivo `.jks` / `.keystore` convertido a Base64 (`base64 -w 0 mi-llave.jks`) |
| `ANDROID_KEYSTORE_PASSWORD` | Contraseña del almacén de llaves (keystore) |
| `ANDROID_KEY_ALIAS` | Alias de la llave dentro del keystore |
| `ANDROID_KEY_PASSWORD` | Contraseña del alias de la llave |

## 3. Enlace en la página de descarga (`docs/index.html` y `/descargar`)
Antes de publicar la página para tus usuarios finales en GitHub Pages, actualiza `TU-USUARIO` en:
- `docs/index.html`
- `src/components/KazitaDownloadPage.tsx` (`KAZITA_APK_DOWNLOAD_URL`)

para que apunten a:
`https://github.com/TU-USUARIO/kazita/releases/latest/download/kazita-android.apk`
