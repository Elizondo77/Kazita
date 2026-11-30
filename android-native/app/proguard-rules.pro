# ==============================================================================
# Reglas ProGuard / R8 para Kazita (Kotlin + Jetpack Compose + Firebase + Google ID)
# ==============================================================================

# ------------------------------------------------------------------------------
# 1. Atributos generales de compilación, reflexión y trazas seguras
# ------------------------------------------------------------------------------
-keepattributes Signature
-keepattributes *Annotation*
-keepattributes InnerClasses
-keepattributes EnclosingMethod
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Eliminar logs de depuración (Log.v / Log.d) en builds de producción
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
}

# ------------------------------------------------------------------------------
# 2. Modelos de Kazita y Serialización Gson / Firestore
# ------------------------------------------------------------------------------
-keep class com.kazita.app.model.** { *; }
-keep class com.kazita.app.data.KazitaStateSnapshot { *; }
-keep class com.kazita.app.data.OfflineWatchdogStatus { *; }
-keep class com.kazita.app.data.WorkspaceResolution { *; }

# Reglas para Gson
-keep class com.google.gson.reflect.TypeToken { *; }
-keep class * extends com.google.gson.reflect.TypeToken
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# ------------------------------------------------------------------------------
# 3. Firebase SDK (Auth, Firestore, Common, Tasks y gRPC/OkHttp)
# ------------------------------------------------------------------------------
-keep class com.google.firebase.** { *; }
-keep class com.google.firebase.auth.** { *; }
-keep class com.google.firebase.auth.internal.** { *; }
-keep class com.google.firestore.** { *; }
-keepclassmembers class * {
    @com.google.firebase.firestore.PropertyName <fields>;
    @com.google.firebase.firestore.PropertyName <methods>;
    @com.google.firebase.firestore.Exclude <fields>;
    @com.google.firebase.firestore.Exclude <methods>;
    @com.google.firebase.firestore.IgnoreExtraProperties *;
    @com.google.firebase.firestore.ServerTimestamp <fields>;
    @com.google.firebase.firestore.DocumentId <fields>;
}

-keep @com.google.android.gms.common.annotation.KeepName class *
-keepclassmembers class * {
    @com.google.android.gms.common.annotation.KeepName *;
}
-keep @com.google.android.gms.common.util.DynamiteApi class * { *; }

-dontwarn com.google.firebase.**
-dontwarn com.google.firestore.**
-dontwarn com.google.android.gms.**
-dontwarn io.grpc.**
-dontwarn io.perfmark.**
-dontwarn com.squareup.okhttp.**
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.codehaus.mojo.animal_snuff.IgnoreJRERequirement

# ------------------------------------------------------------------------------
# 4. AndroidX Credential Manager, Custom Tabs y Google Identity (Google Sign-In)
# ------------------------------------------------------------------------------
-keep class androidx.credentials.** { *; }
-keep interface androidx.credentials.** { *; }
-keep class * implements androidx.credentials.CredentialProvider { *; }
-keep class androidx.credentials.playservices.** { *; }
-keepclassmembers class androidx.credentials.playservices.CredentialProviderPlayServicesImpl {
    public <init>(android.content.Context);
}
-keep class androidx.browser.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption { *; }
-keep class com.google.android.libraries.identity.googleid.GetGoogleIdOption { *; }
-keep class * extends androidx.credentials.CustomCredential { *; }
-keep class com.google.android.gms.auth.api.identity.** { *; }

-dontwarn androidx.credentials.**
-dontwarn androidx.browser.**
-dontwarn com.google.android.libraries.identity.googleid.**

# ------------------------------------------------------------------------------
# 5. Kotlin Coroutines y Lifecycle ViewModel
# ------------------------------------------------------------------------------
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler
-keepclassmembers class kotlinx.coroutines.** {
    volatile <fields>;
}
-dontwarn kotlinx.coroutines.**
-dontwarn java.lang.instrument.**
-dontwarn sun.misc.Unsafe
