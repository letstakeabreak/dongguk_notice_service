const PUSH_TIMEOUT_MS = 8_000;

export function noticeIdFromSearch(search: string): string | null {
  const id = new URLSearchParams(search).get("notice");
  return id && /^\d{1,20}$/.test(id) ? id : null;
}

async function bounded<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Push service worker is not ready")), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}

export async function getPushRegistration(container: ServiceWorkerContainer, timeoutMs = PUSH_TIMEOUT_MS): Promise<ServiceWorkerRegistration> {
  const existing = await bounded(container.getRegistration(), timeoutMs);
  const registration = existing ?? await bounded(container.register("/sw.js"), timeoutMs);
  return registration.active ? registration : bounded(container.ready, timeoutMs);
}

export async function savePushSubscription(subscription: PushSubscription, post: typeof fetch = fetch, timeoutMs = PUSH_TIMEOUT_MS): Promise<boolean> {
  const response = await bounded(post("/api/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
    signal: AbortSignal.timeout(timeoutMs),
  }), timeoutMs);
  if (!response.ok) return false;
  const payload = await bounded(response.json(), timeoutMs);
  return payload?.success === true;
}

export async function restorePushSubscription(container: ServiceWorkerContainer, post: typeof fetch = fetch, timeoutMs = PUSH_TIMEOUT_MS): Promise<boolean> {
  const registration = await getPushRegistration(container, timeoutMs);
  const subscription = await bounded(registration.pushManager.getSubscription(), timeoutMs);
  return subscription ? savePushSubscription(subscription, post, timeoutMs) : false;
}
