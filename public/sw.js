// Service Worker for Push Notifications
self.addEventListener('push', (event) => {
    const data = event.data?.json() ?? {};
    const title = data.title || '동국대학교 새 공지';
    const options = {
        body: data.body || '새로운 공지사항이 등록되었습니다.',
        icon: '/icon-192.png',
        badge: '/badge-72.png',
        tag: 'dongguk-notice',
        requireInteraction: false,
        data: {
            url: data.url || '/',
        },
    };

    event.waitUntil(
        self.registration.showNotification(title, options)
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        clients.openWindow(event.notification.data.url)
    );
});
