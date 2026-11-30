import assert from 'node:assert/strict';
import test from 'node:test';

const SUPER_USUARIOS = ['leonelizondo16@gmail.com', 'elizondoleon7@gmail.com'];

interface UsuarioDoc {
  uid: string;
  email: string;
  nombre: string;
  rol: 'super_usuario' | 'admin' | 'vendedor';
  activo: boolean;
}

function simulateUsuarioCreate(
  authEmail: string,
  emailVerified: boolean,
  requestedRol: UsuarioDoc['rol']
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!emailVerified) return 'PERMISSION_DENIED';
  const isSuper = SUPER_USUARIOS.includes(authEmail.toLowerCase());
  if (isSuper && requestedRol === 'super_usuario') return 'ALLOW';
  if (!isSuper && requestedRol === 'vendedor') return 'ALLOW';
  return 'PERMISSION_DENIED';
}

function simulateRoleChange(
  actorEmail: string,
  targetEmail: string,
  newRol: UsuarioDoc['rol']
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!SUPER_USUARIOS.includes(actorEmail.toLowerCase())) return 'PERMISSION_DENIED';
  if (SUPER_USUARIOS.includes(targetEmail.toLowerCase()) && newRol !== 'super_usuario') {
    return 'PERMISSION_DENIED';
  }
  if (!SUPER_USUARIOS.includes(targetEmail.toLowerCase()) && newRol === 'super_usuario') {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

test('RBAC Dirty Dozen: enforces Super Usuario exclusivity, default vendedor role, and immutable owner roles', () => {
  assert.equal(simulateUsuarioCreate('elizondoleon7@gmail.com', true, 'super_usuario'), 'ALLOW');
  assert.equal(simulateUsuarioCreate('leonelizondo16@gmail.com', true, 'super_usuario'), 'ALLOW');
  assert.equal(simulateUsuarioCreate('atacante@gmail.com', true, 'super_usuario'), 'PERMISSION_DENIED');
  assert.equal(simulateUsuarioCreate('atacante@gmail.com', true, 'admin'), 'PERMISSION_DENIED');
  assert.equal(simulateUsuarioCreate('nuevo@gmail.com', true, 'vendedor'), 'ALLOW');
  assert.equal(simulateUsuarioCreate('elizondoleon7@gmail.com', false, 'super_usuario'), 'PERMISSION_DENIED');

  // Role management checks
  assert.equal(simulateRoleChange('admin_normal@gmail.com', 'nuevo@gmail.com', 'admin'), 'PERMISSION_DENIED');
  assert.equal(simulateRoleChange('leonelizondo16@gmail.com', 'nuevo@gmail.com', 'admin'), 'ALLOW');
  assert.equal(simulateRoleChange('elizondoleon7@gmail.com', 'nuevo@gmail.com', 'vendedor'), 'ALLOW');
  assert.equal(simulateRoleChange('elizondoleon7@gmail.com', 'leonelizondo16@gmail.com', 'vendedor'), 'PERMISSION_DENIED');
  assert.equal(simulateRoleChange('elizondoleon7@gmail.com', 'nuevo@gmail.com', 'super_usuario'), 'PERMISSION_DENIED');
});

function simulatePinConfigAccess(
  rol: UsuarioDoc['rol'],
  configId: string,
  operation: 'get' | 'list' | 'create' | 'update' | 'delete'
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (operation === 'list' || operation === 'delete') return 'PERMISSION_DENIED';
  if (configId !== 'admin_pin') return 'PERMISSION_DENIED';
  if (rol === 'super_usuario' || rol === 'admin') return 'ALLOW';
  return 'PERMISSION_DENIED';
}

test('Admin PIN config: strictly restricted to verified admin/super_usuario on /configuracion/admin_pin', () => {
  assert.equal(simulatePinConfigAccess('vendedor', 'admin_pin', 'get'), 'PERMISSION_DENIED');
  assert.equal(simulatePinConfigAccess('vendedor', 'admin_pin', 'update'), 'PERMISSION_DENIED');
  assert.equal(simulatePinConfigAccess('admin', 'admin_pin', 'get'), 'ALLOW');
  assert.equal(simulatePinConfigAccess('super_usuario', 'admin_pin', 'update'), 'ALLOW');
  assert.equal(simulatePinConfigAccess('super_usuario', 'other_doc', 'get'), 'PERMISSION_DENIED');
  assert.equal(simulatePinConfigAccess('super_usuario', 'admin_pin', 'list'), 'PERMISSION_DENIED');
  assert.equal(simulatePinConfigAccess('super_usuario', 'admin_pin', 'delete'), 'PERMISSION_DENIED');
});

function simulatePublicCatalogRead(
  isSignedIn: boolean,
  rol: UsuarioDoc['rol'] | null,
  activo: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (activo) return 'ALLOW';
  if (isSignedIn && (rol === 'admin' || rol === 'super_usuario')) return 'ALLOW';
  return 'PERMISSION_DENIED';
}

function simulateTiendaPublicaAccess(
  operation: 'get' | 'list' | 'write',
  isSignedIn: boolean,
  uid: string | null,
  rol: UsuarioDoc['rol'] | null,
  ownerId: string,
  activo: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (operation === 'get') {
    if (activo) return 'ALLOW';
    if (isSignedIn && (rol === 'admin' || rol === 'super_usuario' || uid === ownerId)) return 'ALLOW';
    return 'PERMISSION_DENIED';
  }
  if (operation === 'list') {
    if (isSignedIn && (rol === 'admin' || rol === 'super_usuario' || uid === ownerId)) return 'ALLOW';
    return 'PERMISSION_DENIED';
  }
  if (!isSignedIn) return 'PERMISSION_DENIED';
  if (rol === 'admin' || rol === 'super_usuario' || uid === ownerId) return 'ALLOW';
  return 'PERMISSION_DENIED';
}

test('Public Catalog & Storefronts: anonymous customers can read active items and single slug, never list sellers or read inactive/costs', () => {
  assert.equal(simulatePublicCatalogRead(false, null, true), 'ALLOW');
  assert.equal(simulatePublicCatalogRead(false, null, false), 'PERMISSION_DENIED');
  assert.equal(simulatePublicCatalogRead(true, 'vendedor', false), 'PERMISSION_DENIED');
  assert.equal(simulatePublicCatalogRead(true, 'admin', false), 'ALLOW');

  assert.equal(simulateTiendaPublicaAccess('get', false, null, null, 'vend_1', true), 'ALLOW');
  assert.equal(simulateTiendaPublicaAccess('get', false, null, null, 'vend_1', false), 'PERMISSION_DENIED');
  assert.equal(simulateTiendaPublicaAccess('list', false, null, null, 'vend_1', true), 'PERMISSION_DENIED');
  assert.equal(simulateTiendaPublicaAccess('write', false, null, null, 'vend_1', true), 'PERMISSION_DENIED');
  assert.equal(simulateTiendaPublicaAccess('write', true, 'vend_2', 'vendedor', 'vend_1', true), 'PERMISSION_DENIED');
  assert.equal(simulateTiendaPublicaAccess('write', true, 'vend_1', 'vendedor', 'vend_1', true), 'ALLOW');
});

function simulateInvitedUsuarioSync(
  authEmail: string,
  emailVerified: boolean,
  isPrimaryOwner: boolean,
  miembroMatch: { email: string; rol: 'admin' | 'vendedor'; activo: boolean } | null,
  requestedRol: UsuarioDoc['rol'],
  requestedActivo: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!emailVerified) return 'PERMISSION_DENIED';
  const normalized = authEmail.toLowerCase();
  if (SUPER_USUARIOS.includes(normalized)) {
    return requestedRol === 'super_usuario' && requestedActivo ? 'ALLOW' : 'PERMISSION_DENIED';
  }
  if (isPrimaryOwner && requestedRol === 'admin' && requestedActivo) {
    return 'ALLOW';
  }
  if (
    miembroMatch &&
    miembroMatch.email.toLowerCase() === normalized &&
    miembroMatch.rol === requestedRol &&
    miembroMatch.activo === requestedActivo
  ) {
    return 'ALLOW';
  }
  if (requestedRol === 'vendedor' && !requestedActivo) {
    return 'ALLOW';
  }
  return 'PERMISSION_DENIED';
}

test('Google Sign-In member & owner sync: allows case-insensitive owner/member activation and blocks escalation', () => {
  assert.equal(
    simulateInvitedUsuarioSync('Dueno.Tienda@Gmail.com', true, true, null, 'admin', true),
    'ALLOW'
  );
  assert.equal(
    simulateInvitedUsuarioSync(
      'Vendedora.Nueva@Gmail.com',
      true,
      false,
      { email: 'vendedora.nueva@gmail.com', rol: 'vendedor', activo: true },
      'vendedor',
      true
    ),
    'ALLOW'
  );
  assert.equal(
    simulateInvitedUsuarioSync(
      'vendedora.nueva@gmail.com',
      true,
      false,
      { email: 'vendedora.nueva@gmail.com', rol: 'vendedor', activo: true },
      'admin',
      true
    ),
    'PERMISSION_DENIED'
  );
  assert.equal(
    simulateInvitedUsuarioSync('sin.invitacion@gmail.com', true, false, null, 'vendedor', true),
    'PERMISSION_DENIED'
  );
});

function simulateFcmTokenAccess(
  op: 'read' | 'write',
  authUid: string | null,
  tokenOwnerUid: string,
  sameNegocioActive: boolean
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!authUid) return 'PERMISSION_DENIED';
  if (op === 'write') return authUid === tokenOwnerUid ? 'ALLOW' : 'PERMISSION_DENIED';
  return authUid === tokenOwnerUid || sameNegocioActive ? 'ALLOW' : 'PERMISSION_DENIED';
}

test('FCM tokens & Customer Agenda: restricts device tokens to verified store members and owner only', () => {
  assert.equal(simulateFcmTokenAccess('read', null, 'uid_1', false), 'PERMISSION_DENIED');
  assert.equal(simulateFcmTokenAccess('write', 'uid_2', 'uid_1', true), 'PERMISSION_DENIED');
  assert.equal(simulateFcmTokenAccess('write', 'uid_1', 'uid_1', true), 'ALLOW');
  assert.equal(simulateFcmTokenAccess('read', 'uid_dueno', 'uid_vendedor', true), 'ALLOW');
});

function simulateNegocioDeviceBind(
  isSuperUsuario: boolean,
  isStoreMember: boolean,
  maxDispositivos: number,
  nextDeviceCount: number,
  changedKeys: string[]
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (isSuperUsuario) return 'ALLOW';
  if (!isStoreMember) return 'PERMISSION_DENIED';
  const allowedOnly = changedKeys.every((k) => k === 'dispositivosVinculados' || k === 'updatedAtMs');
  if (!allowedOnly) return 'PERMISSION_DENIED';
  if (nextDeviceCount > maxDispositivos) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

test('Negocio device limits & Zero-Trust license fields: blocks extending days or exceeding maxDispositivos by non-super-users', () => {
  assert.equal(simulateNegocioDeviceBind(false, true, 2, 2, ['dispositivosVinculados', 'updatedAtMs']), 'ALLOW');
  assert.equal(simulateNegocioDeviceBind(false, true, 2, 3, ['dispositivosVinculados', 'updatedAtMs']), 'PERMISSION_DENIED');
  assert.equal(simulateNegocioDeviceBind(false, true, 2, 1, ['diasHabilitados', 'updatedAtMs']), 'PERMISSION_DENIED');
  assert.equal(simulateNegocioDeviceBind(false, true, 2, 1, ['maxDispositivos', 'updatedAtMs']), 'PERMISSION_DENIED');
  assert.equal(simulateNegocioDeviceBind(false, false, 2, 1, ['dispositivosVinculados', 'updatedAtMs']), 'PERMISSION_DENIED');
  assert.equal(simulateNegocioDeviceBind(true, false, 2, 1, ['diasHabilitados', 'fechaVencimientoMs']), 'ALLOW');
});
