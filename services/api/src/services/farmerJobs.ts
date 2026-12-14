import { db } from './store.js';
import { dayKey } from './dayKey.js';
import { sendPushToOwner } from './pushService.js';
import { fetchMandiRates } from './marketService.js';
import { isQuietHour } from './quietHours.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function hi(en: string, hindi: string, lang?: string): string {
  return lang === 'en' ? en : hindi;
}

/**
 * Mandi price alert: a farmer asked for a message when today's modal price
 * for one crop in one mandi (or the farmer's own district/state) crosses the
 * price he set. A price can be crossed only once because the alert then
 * closes, so the farmer is never spammed. The push goes only in daytime.
 */
export async function runPriceAlertScan(): Promise<{ checked: number; pushed: number }> {
  const today = dayKey(new Date());
  const alerts = await db.priceAlerts.listOpen().catch(() => []);
  let pushed = 0;

  // Group by mandi scope so five alerts for the same mandi read it once.
  const groups = new Map<string, typeof alerts>();
  for (const a of alerts) {
    const key = `${a.state || ''}|${a.district || ''}|${a.mandi || ''}`;
    const list = groups.get(key) ?? [];
    list.push(a);
    groups.set(key, list);
  }

  for (const list of groups.values()) {
    const first = list[0];
    const rates = await fetchMandiRates({
      state: first.state || undefined,
      district: first.district || undefined,
    }).catch(() => []);
    for (const alert of list) {
      const commodity = String(alert.commodity || '').trim().toLowerCase();
      if (!commodity) continue;
      const mandi = String(alert.mandi || '').trim().toLowerCase();
      const row = rates.find((r) => {
        if (String(r.commodity || '').trim().toLowerCase() !== commodity) return false;
        if (mandi && String(r.mandi || '').trim().toLowerCase() !== mandi) return false;
        return true;
      });
      if (!row) continue;
      const target = Number(alert.targetPricePerQtl);
      const price = Number(row.modalPricePerQtl);
      if (!Number.isFinite(target) || !Number.isFinite(price)) continue;
      const crossed = alert.direction === 'below' ? price <= target : price >= target;
      if (!crossed) continue;
      // Quiet hours first: never close an alert we cannot announce. The next
      // daytime scan (same price day or later) will still fire it.
      if (isQuietHour()) continue;
      const marked = await db.priceAlerts.markTriggered(String(alert.id), today).catch(() => false);
      if (!marked) continue;
      const lang = alert.language === 'en' ? 'en' : 'hi';
      const title = hi('Mandi price alert', 'मंडी भाव अलर्ट', lang);
      const body = hi(
        `${alert.commodity} is ₹${price.toLocaleString('en-IN')}/quintal in ${row.mandi} today.`,
        `${alert.commodity} आज ${row.mandi} में ₹${price.toLocaleString('en-IN')} प्रति क्विंटल है।`,
        lang,
      );
      pushed += await sendPushToOwner(String(alert.ownerId), { title, body, url: '/#/market' }).catch(() => 0);
    }
  }
  console.log(`[PriceAlerts] checked=${alerts.length} pushed=${pushed}`);
  return { checked: alerts.length, pushed };
}

/**
 * Soil re-test: when a farmer's newest soil test on a farm is older than
 * about six months, leave one open reminder. The findOpenByTitle guard means
 * the job never piles up a second copy while the first is still open.
 */
export async function runSoilRetestScan(): Promise<{ farms: number; reminded: number }> {
  const farms = await db.farms.list().catch(() => []);
  let reminded = 0;
  const sixMonthsAgo = Date.now() - 183 * DAY_MS;

  for (const farm of farms as Array<Record<string, any>>) {
    const ownerId = String(farm.ownerId || '');
    const farmId = String(farm.id || '');
    if (!ownerId || !farmId) continue;
    const tests = await db.soil.list(undefined, farmId, ownerId).catch(() => []);
    if (!tests.length) continue;
    // Do not trust list order: take the newest test date we can read.
    const when = Math.max(
      ...tests.map((t: Record<string, any>) => new Date(t.testedAt || t.createdAt || 0).getTime() || 0),
    );
    if (!when || when > sixMonthsAgo) continue;
    const title = 'Soil re-test due';
    const existing = await db.reminders.findOpenByTitle(ownerId, farmId, title).catch(() => null);
    if (existing) continue;
    const createdRow = await db.reminders.create(
      {
        farmId,
        title,
        note: 'Your last soil test is more than 6 months old. Test again before the next season for correct fertilizer advice.',
        dueOn: dayKey(new Date()),
        source: 'soil-scan',
      },
      ownerId,
    ).catch(() => null);
    if (createdRow) reminded += 1;
  }
  console.log(`[SoilRetest] farms=${farms.length} reminded=${reminded}`);
  return { farms: farms.length, reminded };
}

/**
 * Weekly voice message: on Monday daytime, every farmer with a farm gets one
 * phone push that opens the app at the alerts screen, where the spoken
 * summary already plays. Quiet hours are skipped.
 */
export async function runWeeklyVoiceScan(): Promise<{ pushed: number }> {
  if (new Date().getDay() !== 1 || isQuietHour()) return { pushed: 0 };
  const farms = await db.farms.list().catch(() => []);
  const owners = new Set<string>();
  let pushed = 0;
  for (const farm of farms as Array<Record<string, any>>) {
    const ownerId = String(farm.ownerId || '');
    if (!ownerId || owners.has(ownerId)) continue;
    owners.add(ownerId);
    // Language lives on the user profile, not on the farm.
    const profile = await db.users.findById(ownerId).catch(() => null);
    const lang = profile?.preferredLanguage === 'en' ? 'en' : 'hi';
    const n = await sendPushToOwner(ownerId, {
      title: hi('Your weekly farm voice message', 'इस सप्ताह का खेत संदेश', lang),
      body: hi(
        'Open KrishiSetu and press Listen for today’s spoken summary.',
        'KrishiSetu खोलें और आज का बोला गया सार सुनने के लिए सुनें दबाएं।',
        lang,
      ),
      url: '/#/alerts',
    }).catch(() => 0);
    pushed += n;
  }
  console.log(`[WeeklyVoice] farmers=${owners.size} pushed=${pushed}`);
  return { pushed };
}

export function startFarmerJobs(): void {
  if (process.env.ALERT_SCAN_ENABLED !== 'true') {
    console.log('[FarmerJobs] disabled (set ALERT_SCAN_ENABLED=true to enable)');
    return;
  }
  const runAll = () => {
    void runPriceAlertScan().catch((err) => console.warn('[PriceAlerts] scan failed:', (err as Error).message));
    void runSoilRetestScan().catch((err) => console.warn('[SoilRetest] scan failed:', (err as Error).message));
    void runWeeklyVoiceScan().catch((err) => console.warn('[WeeklyVoice] scan failed:', (err as Error).message));
  };
  // First run after a few minutes, then once a day. The machine sleeps on
  // the free plan, so the scan continues from stored rows whenever it wakes.
  setTimeout(runAll, 3 * 60 * 1000);
  setInterval(runAll, DAY_MS);
}
