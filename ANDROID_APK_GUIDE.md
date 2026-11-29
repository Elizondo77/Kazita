# Guía Rápida: App Nativa Android en Kotlin (Kazita)

El proyecto nativo Android completo en **Kotlin + Jetpack Compose + Material 3 + Firebase SDK** se encuentra en la carpeta `android-native/` (`com.kazita.app`).

## 1. Abrir en Android Studio
1. Abre **Android Studio** → **Open** → selecciona la carpeta `android-native/`.
2. Sincroniza Gradle (usa AGP 8.7.3, Kotlin 2.0.21, Compose BOM 2024.10.01 y Firebase BoM 33.7.0).
3. El proyecto ya está enlazado en `KazitaFirebase.kt` a tu proyecto Firebase y base de datos Firestore (`ai-studio-b51a5e9c-097f-45db-80cd-4f9058900593`).
4. Para habilitar Google Sign-In nativo en tu APK de producción/debug, registra el **SHA-1** de tu keystore en Firebase Console → Project Settings → Android App (`com.kazita.app`).

## 2. Versionado automático secuencial
En cada push a `main`, `master`, o al hacer push de un tag `v*` (ej. `v1.2.0`), `scripts/bump-version.mjs` sincroniza `package.json`, `src/types.ts`, `android-native/app/build.gradle.kts` (`versionCode` y `versionName`) y `KazitaModels.kt` con salto decimal automático (`1.2.9` → `1.3.0`).

## 3. Compilación automática en GitHub Actions
`.github/workflows/build-apk.yml` compila directamente `android-native/` con Gradle y publica `kazita-android.apk` y `kazita-vX.Y.Z.apk` en **GitHub Releases**.
Si deseas APK firmado de producción, agrega en **Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`
