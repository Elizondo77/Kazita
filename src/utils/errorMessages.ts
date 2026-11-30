export function getFriendlyErrorMessage(
  err: unknown,
  fallback = 'Ocurrió un inconveniente inesperado. Intenta nuevamente.'
): string {
  if (!err) return fallback;

  let raw = err instanceof Error ? err.message : String(err);

  // Unwrap structured FirestoreErrorInfo JSON thrown by handleFirestoreError
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed?.error) {
        raw = parsed.error;
      }
    } catch {
      // keep raw message
    }
  }

  const lower = raw.toLowerCase();

  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return 'No tienes permisos suficientes para realizar esta acción o consultar estos datos.';
  }

  if (
    lower.includes('unavailable') ||
    lower.includes('client is offline') ||
    lower.includes('failed to get document because the client is offline') ||
    lower.includes('network-request-failed') ||
    lower.includes('network error')
  ) {
    return 'Sin conexión a internet o servidor temporalmente no disponible. Verifica tu red e intenta de nuevo.';
  }

  if (lower.includes('popup-closed-by-user')) {
    return 'Se cerró la ventana de Google antes de completar el inicio de sesión.';
  }

  if (lower.includes('popup-blocked')) {
    return 'Tu navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta de nuevo.';
  }

  if (lower.includes('cancelled-popup-request')) {
    return 'Solicitud de inicio de sesión cancelada. Intenta nuevamente.';
  }

  if (lower.includes('unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'este dominio';
    return `El dominio "${host}" no está autorizado en Firebase Authentication. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.`;
  }

  if (lower.includes('operation-not-allowed')) {
    return 'El proveedor Google Sign-In no está habilitado en Firebase Authentication. Actívalo en Firebase Console → Authentication → Sign-in method.';
  }

  if (lower.includes('web-storage-unsupported')) {
    return 'Tu navegador bloquea cookies o almacenamiento de terceros necesarios para Google Sign-In. Prueba abriendo la app en una pestaña normal.';
  }

  if (
    lower.includes('invalid-credential') ||
    lower.includes('account-exists-with-different-credential') ||
    lower.includes('auth/internal-error')
  ) {
    return 'Google rechazó la credencial o la configuración OAuth del proyecto no coincide. Revisa el Web Client ID y SHA-1 en Firebase Console.';
  }

  if (lower.includes('aborted') || lower.includes('failed-precondition')) {
    return 'La operación no pudo completarse porque los datos cambiaron al mismo tiempo. Revisa el stock e intenta otra vez.';
  }

  if (lower.includes('not-found')) {
    return 'El registro solicitado ya no existe o fue eliminado.';
  }

  if (lower.includes('already-exists')) {
    return 'Este registro ya existe en la base de datos.';
  }

  if (lower.includes('deadline-exceeded') || lower.includes('timeout')) {
    return 'La solicitud tardó demasiado en responder. Verifica tu conexión e inténtalo de nuevo.';
  }

  if (lower.includes('quota-exceeded') || lower.includes('resource-exhausted')) {
    return 'Se alcanzó temporalmente el límite de solicitudes. Espera unos segundos e intenta de nuevo.';
  }

  if (lower.includes('storage/unauthorized')) {
    return 'No tienes permisos para subir archivos a Firebase Storage.';
  }

  if (lower.includes('storage/canceled')) {
    return 'La subida de la imagen fue cancelada.';
  }

  // If the message is already clean Spanish (no technical prefix), return it directly
  if (raw && !raw.startsWith('FirebaseError:') && !raw.startsWith('Firebase:')) {
    return raw;
  }

  return fallback;
}
