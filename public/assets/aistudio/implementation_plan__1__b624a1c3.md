# Guía Reutilizable: APK + Web de Descarga + Login con Google y Control de Días por Superusuario

Plan para entregarte la documentación técnica y el código completo listo para copiar y adaptar a tu otra aplicación Android (Kotlin + Jetpack Compose + Firebase), cubriendo desde la compilación automática del APK y su portal web de descarga hasta el sistema de permisos, vigencia por días y bloqueo gestionado por Superusuario.

## Revisión del Usuario y Decisiones Confirmadas

> [!IMPORTANT]
> Estas son las decisiones confirmadas que guiarán la estructura exacta del código reutilizable que recibirás al aprobar este plan:

- **Stack de tu nueva app**: Android nativo con Kotlin, Jetpack Compose y Firebase (Authentication + Cloud Firestore).
- **Publicación y hosting**: GitHub Releases (binario APK versionado + changelog) y GitHub Pages (portal web de descarga con código QR, botón de WhatsApp y verificación SHA-256).
- **Formato de entrega**: Guía completa paso a paso con bloques de código listos para copiar, pegar y adaptar con tus propios nombres de paquete, correo administrador y textos.
- **Privacidad de tu nueva app**: Esta aplicación actual no se modificará; el código entregado vendrá parametrizado para que reemplaces `applicationId`, URL del repositorio y correo de Superusuario en segundos.

---

## 1. Visión General y Alcance

- **Qué resuelve**: Evita armar desde cero la distribución fuera de Play Store y el control de acceso comercial por tiempo limitado. Obtienes un sistema completo de punta a punta: compilación en la nube, página web móvil para que tus usuarios instalen el APK fácilmente, acceso exclusivo con cuenta Google y panel de Superusuario para aprobar correos, otorgar días de uso, renovar vencimientos, bloquear cuentas y limitar cantidad de dispositivos.
- **Para quién es**: Para ti como creador/administrador de tu nueva app Android y para los usuarios o clientes a quienes quieras habilitarles acceso controlado por días.
- **Valor principal**: En lugar de repartir archivos manualmente ni usar contraseñas débiles, publicas cambios y automáticamente se actualiza el APK y la web de descarga, mientras cada usuario entra con un toque en "Continuar con Google" y queda sujeto a los días y permisos que le asignes en tiempo real desde la app.

---

## 2. Experiencia de Usuario y Flujo Visual

### Flujo 1: Web Pública de Descarga (GitHub Pages + GitHub Releases)
1. El usuario abre el enlace web o escanea el código QR desde otro teléfono.
2. Ve una tarjeta oscura moderna en alto contraste con el nombre de tu app, versión actual, tamaño en MB, botón principal de descarga directa del APK y botones secundarios para copiar enlace o compartir por WhatsApp.
3. Debajo se muestran 4 pasos claros para instalar en Android (incluido el aviso estándar de Play Protect fuera de Play Store) y el hash SHA-256 oficial verificable con un toque.

### Flujo 2: Acceso con Google y Pantalla de Permiso / Vencimiento
1. Al abrir la app, si ya inició sesión antes se intenta un ingreso silencioso; si no, ve la pantalla de acceso con el botón **"Continuar con Google"** (usando el selector nativo de Android).
2. Al elegir su cuenta Google:
   - Si es tu correo **Superusuario maestro**, el sistema lo reconoce automáticamente, crea su perfil administrador vitalicio si aún no existía y abre el panel completo.
   - Si es un correo **nuevo sin permiso**, ve un aviso claro de *"Cuenta aún no autorizada"* con su correo para enviártelo por WhatsApp y pedir alta.
   - Si excedió su **límite de dispositivos**, ve el listado de teléfonos vinculados y puede solicitar desvinculación.
   - Si está **bloqueado** o **se acabaron sus días de uso**, ve la pantalla de acceso restringido con el motivo exacto, un botón **"Validar Ahora"** para reconsultar al servidor apenas le des días, y un botón para contactarte.
3. Mientras tenga licencia activa, si le quedan pocos días aparece un aviso preventivo para renovar antes del vencimiento; además la guardia local verifica cambios manuales de reloj del teléfono, reinicios y un límite máximo de uso sin internet.

### Flujo 3: Panel del Superusuario (Alta, Permisos y Días)
1. Desde la pestaña o pantalla de administración exclusiva del Superusuario puedes:
   - Dar de alta un correo Gmail nuevo asignando nombre, rol/permisos de módulos, cantidad inicial de **días habilitados** (ej. 7, 15, 30, 365 días) y máximo de dispositivos permitidos.
   - Sumar o modificar días en cualquier momento (ej. +15 días, +30 días o fecha personalizada), lo cual recalcula el vencimiento al instante en la nube.
   - Bloquear o reactivar una cuenta con un interruptor, o desvincular un teléfono viejo si el usuario cambió de equipo.

---

## 3. Decisiones Clave de Diseño y Seguridad

- **Autorización por correo Google + documento en Firestore (`authorized_users`)**:
  - *Enfoque elegido*: Usar el correo en minúsculas como clave única de documento en la colección de usuarios autorizados, validado siempre contra servidor (`Source.SERVER`) al conectar.
  - *Por qué*: El Superusuario solo necesita escribir el Gmail del usuario y la cantidad de días incluso antes de que la persona descargue o abra la app por primera vez; cuando entra con Google, su perfil ya lo está esperando.
- **Control de vigencia con horario de servidor + guardia anti-manipulación**:
  - *Enfoque elegido*: Guardar la fecha de expiración en la nube usando timestamps del servidor y complementar en el teléfono con medición de tiempo transcurrido desde el último arranque (`elapsedRealtime`) y verificación en línea tras reinicio o cada 24 horas sin conexión.
  - *Por qué*: Si un usuario atrasa manualmente la fecha del celular para seguir usando una licencia vencida, la app detecta el retroceso de reloj y exige verificación online.
- **Firma estable del APK para Google Sign-In en GitHub Actions**:
  - *Enfoque elegido*: Almacenar el keystore codificado en Base64 dentro de los Secretos de GitHub junto con el archivo de configuración de Firebase, inyectándolo en cada compilación automática junto con cálculo incremental de versión (`versionCode` y `versionName`).
  - *Por qué*: Google Sign-In rechaza los inicios de sesión si cambia la huella SHA-1 entre compilaciones; fijar el keystore en secretos garantiza que todas las versiones futuras firmadas por CI mantengan exactamente la misma huella registrada en Firebase.
- **Reglas de seguridad Zero-Trust en Firestore**:
  - *Enfoque elegido*: Todo acceso sin sesión verificada de Google queda bloqueado; solo el correo maestro o un Superusuario activo puede crear usuarios, cambiar `expiresAt`, `daysGranted` o `isBlocked`, mientras que un usuario común únicamente puede registrar su propio identificador de dispositivo dentro del límite `maxDevices`.
  - *Por qué*: Evita que alguien modifique localmente sus propios días o permisos aunque intente escribir directo contra el backend.

---

## 4. Arquitectura Técnica y Componentes Reutilizables

```text
+-------------------------------------------------------------------------+
|                    PIPELINE AUTOMATIZADO (GITHUB ACTIONS)               |
|  1. Calcula versionName/versionCode secuencial                          |
|  2. Restaura Keystore (SHA-1 fijo) + google-services.json desde Secrets |
|  3. Compila APK con Gradle e inyecta peso MB y SHA-256 en la web        |
|  4. Publica Release (.apk) en GitHub Releases                           |
|  5. Despliega portal HTML + QR + WhatsApp en GitHub Pages               |
+------------------------------------+------------------------------------+
                                     | Descarga e instala APK en Android
                                     v
+-------------------------------------------------------------------------+
|                 APP ANDROID (KOTLIN + JETPACK COMPOSE)                  |
|                                                                         |
|  [Pantalla Login] --> Credential Manager (Google ID Token)              |
|         |                                                               |
|         v                                                               |
|  [Firebase Auth] --> Obtiene UID + Email verificado                     |
|         |                                                               |
|         v                                                               |
|  [Validador Nube] <---> Cloud Firestore (/authorized_users/{email})     |
|         |                 - Verifica existencia, rol, isBlocked         |
|         |                 - Verifica expiresAt > ahora y maxDevices     |
|         |                 - Bootstrap automático del Superusuario       |
|         v                                                               |
|  [Guardia Local (LicenseSecurityGuard)]                                 |
|         |  - Vigila atraso de reloj, reinicio y tope 24h offline        |
|         +---> Bloqueado / Vencido / Pendiente --> [Pantalla Bloqueo]    |
|         +---> Activo --> [App Principal]                                |
|                               |                                         |
|                               +--> Si role == SUPERUSER                 |
|                                    [Panel Superusuario]                 |
|                                      - Alta por Gmail + N días          |
|                                      - Renovar / Sumar días             |
|                                      - Bloquear / Desvincular equipo    |
+-------------------------------------------------------------------------+
```

### Lo que incluirá la guía completa tras tu aprobación
1. **Bloque 1 — Configuración Gradle y Firma Fija del APK**: Cómo parametrizar `versionCode` y `versionName` dinámicos, configurar `signingConfigs` y preparar las dependencias mínimas de Firebase Auth, Firestore y Credential Manager.
2. **Bloque 2 — Automatización CI/CD y Versionado**: El script de versionado incremental y el workflow completo para compilar el APK en la nube, subirlo a GitHub Releases y generar el enlace fijo `/releases/latest/download/TuApp.apk`.
3. **Bloque 3 — Portal Web de Descarga**: El archivo HTML/CSS/JS autónomo listo para GitHub Pages con generación automática de código QR, enlace dinámico al último Release, botón de compartir por WhatsApp, guía de instalación de 4 pasos e indicador de SHA-256.
4. **Bloque 4 — Google Sign-In con Credential Manager + Firebase Auth**: Código completo del repositorio de autenticación (inicio interactivo, silencio opcional, cierre limpio y extracción automática del usuario maestro Superusuario).
5. **Bloque 5 — Modelo de Licencia, Guardia de Días y Pantalla de Bloqueo**: Código completo del modelo de usuario con cálculo de días restantes, guardia contra retroceso de reloj y pantalla de bloqueo con botón de revalidación inmediata.
6. **Bloque 6 — Panel de Superusuario y Reglas Zero-Trust de Firestore**: Código Compose y funciones de repositorio para crear usuarios por Gmail, asignar o extender días, bloquear/desbloquear y las reglas de seguridad listas para publicar en Firebase, junto con el checklist exacto de configuración en Firebase Console y GitHub Secrets (SHA-1, Client ID web y secretos).
