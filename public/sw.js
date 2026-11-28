self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data?.text() ?? '' };
  }

  const title = typeof message.title === 'string' ? message.title : 'Portal Villagio Di Lux';
  const options = {
    body: typeof message.body === 'string' ? message.body : 'Há uma nova informação no portal.',
    data: { url: typeof message.url === 'string' ? message.url : '/' },
    icon: '/villagio-icon.jpg',
    badge: '/villagio-icon.jpg',
  };

  event.waitUntil(Promise.all([
    self.registration.showNotification(title, options),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        client.postMessage({ type: 'PUSH_RECEIVED' });
      }
    }),
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const requestedUrl = event.notification.data?.url;
  const targetUrl = new URL(
    typeof requestedUrl === 'string' && requestedUrl.startsWith('/') && !requestedUrl.startsWith('//')
      ? requestedUrl
      : '/',
    self.location.origin,
  ).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      client.postMessage({ type: 'PUSH_OPENED' });
      if ('focus' in client) {
        await client.navigate(targetUrl);
        return client.focus();
      }
    }

    return self.clients.openWindow(targetUrl);
  })());
});
