import { db } from './store.js';
import { generateAIFarmAlerts, persistDailyAlerts, withDailyUniqueIds } from '../ai/notifications/alertEngine.js';
import { dayKey } from './dayKey.js';
import { sendPushToOwner } from './pushService.js';
import { isQuietHour } from './quietHours.js';

export async function runDailyAlertScan(): Promise<{ farmers: number; farms: number; saved: number; pushed: number }> {
  const day = dayKey(new Date());
  const farms = await db.farms.list();
  let saved = 0;
  let pushed = 0;
  const seenOwners = new Set<string>();

  // The AI call per farm is slow. Run a few at a time so one big farm list
  // does not hold the whole scan, and keep the load on the model provider low.
  const CONCURRENCY = 3;
  let cursor = 0;
  // One profile read per farmer, not one per farm.
  const languages = new Map<string, string>();
  const languageFor = async (ownerId: string): Promise<string> => {
    let lang = languages.get(ownerId);
    if (!lang) {
      const profile = await db.users.findById(ownerId).catch(() => null);
      lang = profile?.preferredLanguage === 'en' ? 'en' : 'hi';
      languages.set(ownerId, lang);
    }
    return lang;
  };

  const scanFarm = async (farm: Record<string, any>) => {
    const ownerId = typeof farm.ownerId === 'string' ? farm.ownerId : '';
    const farmId = typeof farm.id === 'string' ? farm.id : '';
    if (!ownerId || !farmId) return;
    seenOwners.add(ownerId);
    try {
      // Language lives on the farmer profile, not on the farm.
      const language = await languageFor(ownerId);
      const alerts = withDailyUniqueIds(
        await generateAIFarmAlerts({ farmId, language, ownerId }),
        farmId,
      );
      const savedCount = await persistDailyAlerts(ownerId, farmId, alerts);
      saved += savedCount;

      // Push only when something new was stored. Act-now alerts always send.
      // Other tiers wait for daytime.
      if (savedCount > 0) {
        const quiet = isQuietHour();
        const toPush = alerts.filter((a) => a.priority === 'high' || !quiet).slice(0, 3);
        for (const a of toPush) {
          const n = await sendPushToOwner(ownerId, {
            title: a.title,
            body: a.desc,
            url: '/#/alerts',
          });
          pushed += n;
        }
      }
    } catch (err) {
      console.warn('[AlertScan] farm scan skipped:', (err as Error).message);
    }
  };

  const worker = async () => {
    while (cursor < farms.length) {
      const farm = farms[cursor++];
      await scanFarm(farm as unknown as Record<string, any>);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, farms.length) }, worker));

  const farmers = seenOwners.size;
  console.log(`[AlertScan] day=${day} farmers=${farmers} farms=${farms.length} saved=${saved} pushed=${pushed}`);
  return { farmers, farms: farms.length, saved, pushed };
}

export function startDailyAlertScan(): void {
  if (process.env.ALERT_SCAN_ENABLED !== 'true') {
    console.log('[AlertScan] disabled (set ALERT_SCAN_ENABLED=true to enable)');
    return;
  }
  const DAY_MS = 24 * 60 * 60 * 1000;
  void runDailyAlertScan().catch((err) => console.warn('[AlertScan] first scan failed:', (err as Error).message));
  setInterval(() => {
    void runDailyAlertScan().catch((err) => console.warn('[AlertScan] daily scan failed:', (err as Error).message));
  }, DAY_MS);
}

