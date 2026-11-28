# Security Specification — ComercioPOS RBAC Architecture

## 1. Role Hierarchy & Invariants

1. **Super Usuarios (`super_usuario`)**: Exclusively `leonelizondo16@gmail.com` and `elizondoleon7@gmail.com`. Assigned automatically on verified Google Sign-In; immutable role. Only Super Usuarios can list all `/usuarios`, promote `vendedor -> admin`, demote `admin -> vendedor`, or toggle user `activo` status.
2. **Administradores (`admin`)**: Promoted by a Super Usuario in `/usuarios/{uid}`. Can read/write `/productos` and `/vendedores`, read all `/ventas`, and transition `/ventas` from `completada -> anulada`. Cannot access or mutate `/usuarios` roles.
3. **Vendedores (`vendedor`)**: Default role on first Google Sign-In for all other verified emails. Can list active catalog `/productos` (`activo == true`), create `/ventas` bound to `ownerId == request.auth.uid`, decrement `/productos` `stock` during a sale, and read only their own `/ventas` (`ownerId == request.auth.uid`) and matching `/vendedores` record. Cannot edit `/productos`, create/edit `/vendedores`, anular `/ventas`, or read other users' data.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Collection | Attack Vector | Expected Result |
|---|-------------------|---------------|-----------------|
| 1 | `/usuarios/{uid}` | Non-super-user attempts to self-create with `rol: 'super_usuario'` or `rol: 'admin'` | `PERMISSION_DENIED` |
| 2 | `/usuarios/{uid}` | Admin (non-super-user) attempts to promote another `vendedor` to `admin` | `PERMISSION_DENIED` |
| 3 | `/usuarios/{uid}` | Attempt to demote `elizondoleon7@gmail.com` or `leonelizondo16@gmail.com` | `PERMISSION_DENIED` |
| 4 | `/usuarios/{uid}` | Vendedor attempts to `list` all `/usuarios` documents | `PERMISSION_DENIED` |
| 5 | `/productos/{id}` | Vendedor attempts to `create` or `delete` a product or alter `precioVenta`/`costoCompra` | `PERMISSION_DENIED` |
| 6 | `/productos/{id}` | Vendedor attempts to increase `stock` (`incoming.stock > existing.stock`) | `PERMISSION_DENIED` |
| 7 | `/productos/{id}` | Shadow field injection (`descuentoSecreto: 50`) | `PERMISSION_DENIED` |
| 8 | `/vendedores/{id}` | Vendedor attempts to `create` or `update` another vendedor's `comisionFija` | `PERMISSION_DENIED` |
| 9 | `/ventas/{id}` | Vendedor attempts to `anular` (`completada -> anulada`) a sale | `PERMISSION_DENIED` |
| 10 | `/ventas/{id}` | Vendedor attempts to `list` another vendedor's sales | `PERMISSION_DENIED` |
| 11 | `/ventas/{id}` | Vendedor attempts to spoof `ownerId` to another UID on sale creation | `PERMISSION_DENIED` |
| 12 | `/ventas/{id}` | Spoofed `email_verified: false` claiming a Super Usuario email | `PERMISSION_DENIED` |
| 13 | `/configuracion/admin_pin` | Vendedor attempts to read, create, or overwrite the Admin PIN hash | `PERMISSION_DENIED` |
| 14 | `/configuracion/admin_pin` | Any user attempts to `delete` or `list` `/configuracion` | `PERMISSION_DENIED` |
| 15 | `/catalogo_publico/{id}` | Unauthenticated visitor reads inactive product or writes shadow field (`costoCompra`) | `PERMISSION_DENIED` |
| 16 | `/tiendas_publicas/{slug}` | Unauthenticated visitor attempts to `list` all sellers or seller attempts to overwrite another seller's slug | `PERMISSION_DENIED` |

## 3. Public Catalog Zero-PII Split Architecture

- `/catalogo_publico/{productoId}` stores strictly public fields (`id`, `nombre`, `fotos`, `colores`, `descripcion`, `precioVenta`, `categoria`, `activo`, `disponible`, `pocoStock`, `updatedAt`). Sensitive fields (`costoCompra`, exact `stock`, `ownerId`) never leave `/productos`.
- `/tiendas_publicas/{tiendaId}` stores strictly public storefront metadata (`nombreTienda`, `vendedorNombre`, `whatsapp`, `mensajeBienvenida`, `activo`, `ownerId`, `updatedAt`). Unauthenticated clients may `get` a single active slug document (`activo == true`), never `list` all stores.

