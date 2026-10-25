// Push data is untrusted; never let malformed JSON break the event handler.
function safeClickUrl(value) {
    try {
        const url = new URL(typeof value === 'string' ? value : '/', self.location.origin);
        return url.origin === self.location.origin && !url.username && !url.password ? url.href : self.location.origin + '/';
    } catch { return self.location.origin + '/'; }
}

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('push', (event) => {
    let data = {};
    try {
        const parsed = event.data?.json();
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
    } catch { /* Use the default notice when the push payload is malformed. */ }
    const url = safeClickUrl(data.url);
    const candidateId = typeof data.noticeId === 'string' ? data.noticeId : new URL(url).searchParams.get('notice');
    const noticeId = candidateId && /^\d{1,20}$/.test(candidateId) ? candidateId : null;
    event.waitUntil(self.registration.showNotification(
        typeof data.title === 'string' && data.title ? data.title : '동국대학교 새 공지',
        {
            body: typeof data.body === 'string' && data.body ? data.body : '새로운 공지사항이 등록되었습니다.',
            icon: '/icon-192.png',
            badge: '/badge-72.png',
            tag: noticeId ? `dongguk-notice-${noticeId}` : 'dongguk-notice',
            requireInteraction: false,
            data: { url },
        }
    ));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = safeClickUrl(event.notification.data?.url);
    event.waitUntil((async () => {
        const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
        const client = windows.find((window) => {
            try { return new URL(window.url).origin === self.location.origin; } catch { return false; }
        });
        if (client && 'navigate' in client) {
            try {
                const navigated = await client.navigate(url);
                if (navigated) return navigated.focus();
            } catch { /* A closed or navigating client can be replaced with a new one. */ }
        }
        return clients.openWindow(url);
    })());
});
