/* eslint-disable no-undef */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      notification: {
        title: 'Nuevo encargo en Kazita',
        body: event.data ? event.data.text() : 'Tienes un nuevo pedido por revisar.',
      },
    };
  }

  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || data.titulo || 'Nuevo encargo en Kazita';
  const body =
    notification.body ||
    data.cuerpo ||
    (data.clienteNombre
      ? `Cliente: ${data.clienteNombre}${data.vendedorNombre ? ` · Vendedor: ${data.vendedorNombre}` : ''}`
      : 'Ingresa a Encargos y Señas para revisar el pedido.');

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/assets/aistudio/1795956175874_7ce237a6.jpg',
      badge: '/assets/aistudio/1795956175874_7ce237a6.jpg',
      tag: data.encargoId ? `encargo_${data.encargoId}` : 'kazita_encargo',
      renotify: true,
      data,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});
