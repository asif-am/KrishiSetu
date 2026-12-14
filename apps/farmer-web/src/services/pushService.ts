/** Web push helpers. Android uses @capacitor/push-notifications instead. */

const isNative = (): boolean =>
  Boolean((window as any).Capacitor?.isNativePlatform?.());

export function pushSupported(): boolean {
  if (isNative()) return true; // handled by Capacitor plugin
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function requestPushPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  return await Notification.requestPermission();
}

/** Subscribe this browser to web push and save the subscription to the server. */
export async function subscribeWebPush(api: any): Promise<boolean> {
  if (isNative()) return false;
  if (!pushSupported()) return false;
  try {
    const perm = await requestPushPermission();
    if (perm !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    const keyRes = await api.ai.push.vapidKey();
    const publicKey = keyRes?.publicKey;
    if (!publicKey) return false;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
    const json = sub.toJSON() as any;
    await api.ai.push.subscribeWeb({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    });
    return true;
  } catch (err) {
    console.warn('[Push] web subscribe failed:', err);
    return false;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

