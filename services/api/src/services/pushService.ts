import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const webpush: any = require('web-push');
import { db } from './store.js';

/*
 * Push settings are read when a message is sent, not when this file loads.
 * The API loads its .env file after some imports run, so reading the values at
 * load time could see empty strings and turn push off by mistake.
 */
function vapidKeys(): { publicKey: string; privateKey: string; subject: string } {
  return {
    publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
    privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
    subject: (process.env.VAPID_SUBJECT || 'mailto:krishisetu@example.com').trim(),
  };
}

let webPushReady = false;
let webPushSignature = '';

function ensureWebPush(): boolean {
  const keys = vapidKeys();
  if (!keys.publicKey || !keys.privateKey) return false;
  const signature = `${keys.subject}|${keys.publicKey}`;
  if (webPushReady && signature === webPushSignature) return true;
  try {
    webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
    webPushReady = true;
    webPushSignature = signature;
    return true;
  } catch (err) {
    console.warn('[Push] web-push VAPID setup failed:', (err as Error).message);
    webPushReady = false;
    return false;
  }
}

export function vapidPublicKey(): string {
  return vapidKeys().publicKey;
}

export function webPushEnabled(): boolean {
  return ensureWebPush();
}

async function sendWebPush(
  sub: { endpoint: string; p256dh: string; auth: string },
  payload: { title: string; body: string; url?: string },
): Promise<boolean> {
  if (!ensureWebPush()) return false;
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
    );
    return true;
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.statusCode === 410) {
      await db.pushTokens.removeByEndpoint(sub.endpoint).catch(() => {});
    }
    console.warn('[Push] web send failed:', err?.statusCode || err?.message);
    return false;
  }
}

export function androidPushEnabled(): boolean {
  return Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
}

async function sendAndroidPush(
  fcmToken: string,
  payload: { title: string; body: string; url?: string },
): Promise<boolean> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const saRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!projectId || !saRaw) return false;
  try {
    // firebase-admin v14 keeps the messaging API in a subpath, not on the root
    // import. Load each part from its own path.
    const appMod: any = await import('firebase-admin/app');
    const messagingMod: any = await import('firebase-admin/messaging');
    if (appMod.getApps().length === 0) {
      const serviceAccount = saRaw.trim().startsWith('{')
        ? JSON.parse(saRaw)
        : saRaw;
      appMod.initializeApp({ credential: appMod.cert(serviceAccount), projectId });
    }
    await messagingMod.getMessaging().send({
      token: fcmToken,
      notification: { title: payload.title, body: payload.body },
      data: payload.url ? { url: payload.url } : {},
      android: { priority: 'high' },
    });
    return true;
  } catch (err: any) {
    // A stale or wrong token is not an error worth logging loudly.
    if (err?.code === 'messaging/registration-token-not-registered') {
      await db.pushTokens.removeByFcmToken(fcmToken).catch(() => {});
      return false;
    }
    console.warn('[Push] android send failed:', (err as Error).message);
    return false;
  }
}

export async function sendPushToOwner(
  ownerId: string,
  payload: { title: string; body: string; url?: string },
): Promise<number> {
  let sent = 0;
  try {
    const tokens = await db.pushTokens.listForOwner(ownerId);
    for (const t of tokens) {
      let ok = false;
      if (t.platform === 'web' && t.endpoint && t.p256dh && t.auth) {
        ok = await sendWebPush({ endpoint: t.endpoint, p256dh: t.p256dh, auth: t.auth }, payload);
      } else if (t.platform === 'android' && t.fcmToken) {
        ok = await sendAndroidPush(t.fcmToken, payload);
      }
      if (ok) sent += 1;
    }
  } catch (err) {
    console.warn('[Push] sendPushToOwner failed:', (err as Error).message);
  }
  return sent;
}
