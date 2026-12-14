import { getFarmContext } from '../context/index.js';
import { getWeatherSnapshot } from '../../services/weatherService.js';
import { analyzeSoil } from '../../validation/soil.js';
import { fetchMandiRates, enrichWithMspAndAnomaly } from '../../services/marketService.js';
import { db } from '../../services/store.js';
import { dayKey } from '../../services/dayKey.js';

/** Whole days from a planting date to today, or null when the date is missing or invalid. */
function daysAfterSowing(plantingDate?: string | null): number | null {
  if (!plantingDate) return null;
  const started = Date.parse(plantingDate);
  if (!Number.isFinite(started)) return null;
  const days = Math.floor((Date.now() - started) / 86_400_000);
  return days >= 0 ? days : null;
}

/** ICAR CRI window for wheat: first irrigation and urea top dressing at 20-25 days after sowing. */
const CRI_WINDOW = { from: 20, to: 25 };

export interface AIFarmAlert {
  id: string;
  type: 'alert' | 'reminder';
  category: 'weather' | 'irrigation' | 'pest' | 'fertilizer' | 'market';
  icon: string;
  title: string;
  desc: string;
  badge: string;
  color: string;
  priority: 'high' | 'medium' | 'info';
  /** Delivery tier: act_now and plan_today are shown first; info can wait. */
  tier: 'act_now' | 'plan_today' | 'info';
  timestamp: string;
  action: {
    type: 'ask_ai' | 'open_weather' | 'open_fertilizer' | 'open_crops' | 'open_market' | 'open_soil';
    label: string;
    query?: string;
  };
  read?: boolean;
}

export async function generateAIFarmAlerts(options?: {
  farmId?: string;
  fieldId?: string;
  language?: string;
  ownerId?: string;
}): Promise<AIFarmAlert[]> {
  const lang = options?.language || 'en';
  const isHindi = lang === 'hi';

  let farmData: any = null;
  try {
    // Owner is required. Without it the farm load returns no data, so one
    // farmer can never get another farmer's alerts.
    if (options?.ownerId) {
      farmData = await getFarmContext(options.farmId, options.fieldId, options.ownerId);
    }
  } catch (err) {
    console.warn('[AlertEngine] Error fetching farm context, using fallback intelligence:', err);
  }

  const crops: any[] = Array.isArray(farmData?.crops) ? farmData.crops : [];
  const farm = farmData?.farm;
  // No crop name is invented here. The old fallback named wheat and tomato
  // even when the farmer had saved no crop at all.
  const cropDisplay = crops[0]?.name || '';
  const lat = Number(farm?.latitude);
  const lon = Number(farm?.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon) && lat !== 0 && lon !== 0;

  let snapshot: Awaited<ReturnType<typeof getWeatherSnapshot>> | null = null;
  if (hasCoords) {
    try {
      snapshot = await getWeatherSnapshot(lat, lon);
    } catch (err) {
      console.warn('[AlertEngine] Weather snapshot unavailable, skipping weather alerts:', err);
    }
  }

  const soilTest = Array.isArray(farmData?.soilTests) ? farmData.soilTests[0] : undefined;
  const soilAnalysis = soilTest
    ? analyzeSoil({
        ph: soilTest.ph,
        n: soilTest.n,
        p: soilTest.p,
        k: soilTest.k,
        organicCarbon: soilTest.organicCarbon,
        ec: soilTest.ec,
        moisture: soilTest.moisture,
      })
    : null;

  const alerts: AIFarmAlert[] = [];

  // 1. Rain advisory, only when the live forecast is actually wet.
  const weatherIsReal = snapshot && snapshot.weather.source !== 'offline-failsafe';
  if (snapshot && weatherIsReal) {
    const rainProb = Math.round(snapshot.spray.rainFactor.value);
    const wind = snapshot.spray.windFactor.value;
    const rainMm = snapshot.weather.current.rainMm;
    const wetWindow = rainProb > 20 || rainMm > 0.5;

    if (wetWindow) {
      alerts.push({
        id: 'ai-alert-rain-irrigation',
        type: 'alert',
        category: 'weather',
        icon: '🌧️',
        title: isHindi
          ? 'वर्षा चेतावनी: सिंचाई व छिड़काव तुरंत स्थगित करें'
          : 'Rainfall Advisory: Postpone Irrigation & Foliar Sprays',
                desc: isHindi
          ? `आगामी 24 घंटों में ${rainProb}% वर्षा और ${wind} किमी/घंटा हवा का पूर्वानुमान है।${cropDisplay ? ` ${cropDisplay} में जलभराव रोकने के लिए जल निकासी नाली साफ करें और रासायनिक छिड़काव न करें ताकि दवा बह न जाए।` : ' जलभराव रोकने के लिए जल निकासी नाली साफ करें और रासायनिक छिड़काव न करें ताकि दवा बह न जाए।'}`
          : `Forecast shows ${rainProb}% rain probability with ${wind} km/h wind in the next 24h.${cropDisplay ? ` Clear drainage channels for ${cropDisplay} and hold off foliar sprays so the chemical does not wash off.` : ' Clear drainage channels and hold off foliar sprays so the chemical does not wash off.'}`,
        badge: isHindi ? `${rainProb}% वर्षा की संभावना` : `${rainProb}% Rain Probability`,
        color: '#f59e0b',
        priority: 'high',
        tier: 'act_now',
        timestamp: isHindi ? 'अभी-अभी (Just now)' : 'Just now',
        action: {
          type: 'ask_ai',
          label: isHindi ? 'एआई से सलाह लें' : 'Ask Farm AI',
          query: isHindi
            ? 'बारिश के मौसम में फसलों की सुरक्षा और सिंचाई कैसे प्रबंधित करें?'
            : 'How to protect crops and manage irrigation during forecasted rainfall?',
        },
      });
    }

    // 2. Fungal risk, only when live humidity supports it.
    const humidity = snapshot.spray.humidityFactor.value;
    if (humidity >= 65) {
      const temp = snapshot.weather.current.temp;
      alerts.push({
        id: 'ai-alert-fungal-blight',
        type: 'alert',
        category: 'pest',
        icon: '⚠️',
        title: isHindi ? 'उच्च नमी चेतावनी: झुलसा व फफूंद रोग का खतरा' : 'High Humidity Alert: Elevated Blight & Fungal Risk',
        desc: isHindi
          ? 'हवा में नमी अधिक है, जो फफूंद रोग के लिए अनुकूल है। पत्तियों पर दाग दिखें तो दवा लेबल की मात्रा ही छिड़कें; दाग न हों तो तुरंत छिड़काव न करें।'
          : 'Humidity is high and favours fungal disease. If spots appear on leaves, spray only the label dose; if there are no spots, do not spray at once.',
        badge: isHindi ? 'कीट-रोग चेतावनी' : 'High Fungal Risk',
        color: '#dc2626',
        priority: 'high',
        tier: 'act_now',
        timestamp: isHindi ? 'अभी-अभी (Just now)' : 'Just now',
        action: {
          type: 'ask_ai',
          label: isHindi ? 'रोग पहचानें' : 'Scan / Diagnose',
          query: isHindi
            ? 'पत्तियों पर फफूंद रोग के दाग दिखे हैं, रोकथाम कैसे करें?'
            : 'Fungal spots are seen on the leaves. How do I prevent and control them?',
        },
      });
    }
  }

  // 3. Soil advisory from the canonical soil analysis (same rating as the Soil page).
  if (soilAnalysis) {
    const ph = soilAnalysis.parameters.ph;
    const nitrogen = soilAnalysis.parameters.nitrogen;
    if (ph.status === 'high' || ph.status === 'very_high') {
      alerts.push({
        id: 'ai-alert-soil-ph',
        type: 'reminder',
        category: 'irrigation',
        icon: '📜',
        title: isHindi ? 'मृदा स्वास्थ्य परामर्श: क्षारीय मिट्टी में सूक्ष्म पोषक प्रबंधन' : 'Soil Health Advisory: Micronutrient Management for Alkaline Soil',
        desc: isHindi
          ? `मृदा जांच में pH ${ph.value} दर्ज हुआ है। उच्च pH पर फास्फोरस व जिंक की उपलब्धता कम हो जाती है। बेसल खुराक में 10 kg जिंक सल्फेट और 400 kg वर्मीकम्पोस्ट मिलाएं।`
          : `Soil test shows pH ${ph.value} (alkaline). High pH restricts zinc and phosphorus availability. Add Zinc Sulphate 21% @ 10 kg/acre with vermicompost.`,
        badge: isHindi ? `pH ${ph.value} जांच रिपोर्ट` : `pH ${ph.value} Report`,
        color: '#7c3aed',
        priority: 'info',
        tier: 'info',
        timestamp: isHindi ? 'मृदा जांच' : 'From soil test',
        action: { type: 'open_soil', label: isHindi ? 'मृदा कार्ड देखें' : 'View Soil Card' },
      });
    } else if (nitrogen.status === 'low' || nitrogen.status === 'very_low') {
      alerts.push({
        id: 'ai-alert-soil-nitrogen',
        type: 'reminder',
        category: 'fertilizer',
        icon: '🧪',
        title: isHindi ? 'मृदा परामर्श: नाइट्रोजन कम, खुराक समायोजित करें' : 'Low nitrogen in soil — fix the urea dose',
        desc: isHindi
          ? `मृदा जांच में उपलब्ध नाइट्रोजन ${nitrogen.value} किग्रा/हेक्टेयर है। यूरिया की संतुलित खुराक व विभाजित प्रयोग की सलाह देखें।`
          : `Nitrogen in your soil is ${nitrogen.value} kg/ha — this is low. See the Fertilizer Guide for the right urea amount, given in parts.`,
        badge: isHindi ? `N ${nitrogen.value} किग्रा/हे` : `N ${nitrogen.value} kg/ha`,
        color: '#d97706',
        priority: 'info',
        tier: 'info',
        timestamp: isHindi ? 'मृदा जांच' : 'From soil test',
        action: { type: 'open_fertilizer', label: isHindi ? 'खाद गाइड देखें' : 'View Fertilizer Guide' },
      });
    }
  }

  // 4. Crop stage reminder, only when the sowing date makes the crop reach CRI.
  const wheat = (farmData?.crops || []).find((c: any) => String(c.name || '').toLowerCase().includes('wheat'));
  const wheatDays = daysAfterSowing(wheat?.plantingDate);
  if (
    wheat &&
    wheatDays !== null &&
    wheatDays >= CRI_WINDOW.from &&
    wheatDays <= CRI_WINDOW.to
  ) {
    alerts.push({
      id: 'ai-alert-cri-fertilizer',
      type: 'reminder',
      category: 'fertilizer',
      icon: '🧪',
      title: isHindi
        ? `फसल अवस्था अलर्ट: CRI चरण (बुवाई के ${wheatDays} दिन) पर यूरिया का पहला टॉप-ड्रेसिंग`
        : `Time for first urea in wheat (day ${wheatDays} after sowing)`,
      desc: isHindi
        ? `गेहूं की बुवाई को ${wheatDays} दिन पूरे हुए हैं (क्राउन रूट इनिशिएशन अवस्था)। जड़ों के त्वरित फैलाव के लिए हल्की सिंचाई के साथ 45-50 kg यूरिया प्रति एकड़ का पहला छिड़काव करें।`
        : `Wheat was sown ${wheatDays} days ago. This is the time for first water (20–25 days). After watering, spread 45–50 kg urea per acre so roots grow well.`,
      badge: isHindi ? `बुवाई के ${wheatDays} दिन` : `Day ${wheatDays} after sowing`,
      color: '#0891b2',
      priority: 'medium',
      tier: 'plan_today',
      timestamp: isHindi ? 'बुवाई तिथि से' : 'From sowing date',
      action: { type: 'open_fertilizer', label: isHindi ? 'खाद गाइड देखें' : 'View Fertilizer Guide' },
    });
  }

  // 5. Market movement from the live mandi feed that the Market page shows.
  const cropNames = [...new Set(crops.map((c) => String(c.name || '').toLowerCase().trim()).filter(Boolean))];
  const farmDistrict = String(farm?.district || '').trim();
  const farmState = String(farm?.state || '').trim();

  if (cropNames.length > 0 && (farmDistrict || farmState)) {
    try {
      const rates = (await fetchMandiRates({ district: farmDistrict || undefined, state: farmState || undefined }))
        .map(enrichWithMspAndAnomaly);

      // fetchMandiRates widens to the whole state, then to All India. Keep the alert
      // inside the farm's district first, then its state, and drop it otherwise.
      const samePlace = (a?: string, b?: string) =>
        Boolean(a && b) && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
      const districtRates = rates.filter((rate) => samePlace(rate.district, farmDistrict));
      const localRates =
        districtRates.length > 0 ? districtRates : rates.filter((rate) => samePlace(rate.state, farmState));

      const matched = localRates
        .filter((rate) => {
          const commodity = rate.commodity.toLowerCase();
          return cropNames.some((name) => commodity.includes(name) || name.includes(commodity));
        })
        .sort((a, b) => Math.abs(b.trendPct) - Math.abs(a.trendPct))[0];

      if (matched) {
        const up = matched.trendPct >= 0;
        const move = `${up ? '+' : ''}${matched.trendPct}%`;
        const pricePerKg = Number(matched.modalPricePerKg).toFixed(2);
        const pricePerQtl = Math.round(matched.modalPricePerQtl).toLocaleString('en-IN');
        alerts.push({
          id: 'ai-alert-market-surge',
          type: 'alert',
          category: 'market',
          icon: up ? '📈' : '📉',
          title: isHindi
            ? `मंडी भाव: ${matched.hindiName || matched.commodity} ₹${pricePerKg}/किलो (${move})`
            : `Mandi Price: ${matched.commodity} ₹${pricePerKg}/kg (${move})`,
          desc: isHindi
            ? `${matched.mandi} में ${matched.commodity} (${matched.variety}) का भाव ₹${pricePerKg}/किलो यानी ₹${pricePerQtl}/क्विंटल चल रहा है, कल से ${up ? 'ऊपर' : 'नीचे'} ${Math.abs(matched.trendPct)}%. मंडी भाव पेज पर पूरा ब्यौरा देखें।`
            : `${matched.mandi} trades ${matched.commodity} (${matched.variety}) at ₹${pricePerKg}/kg, that is ₹${pricePerQtl}/Qtl, ${up ? 'up' : 'down'} ${Math.abs(matched.trendPct)}% from yesterday. Check the Mandi Prices page before you book an arrival slot.`,
          badge: isHindi
            ? `₹${pricePerKg}/किलो (${move})`
            : `₹${pricePerKg}/kg (${move})`,
          color: up ? '#16a34a' : '#b45309',
          priority: 'medium',
          tier: 'plan_today',
          timestamp: isHindi ? 'लाइव मंडी फ़ीड' : 'Live mandi feed',
          action: { type: 'open_market', label: isHindi ? 'मंडी भाव देखें' : 'View Mandi Prices' },
        });
      }
    } catch (err) {
      console.warn('[AlertEngine] Mandi feed unavailable, skipping market alert:', err);
    }
  }

  return alerts;
}

/** Tier from the priority the generator already set. No alert changes tier by guesswork. */
export function tierFor(alert: AIFarmAlert): AIFarmAlert['tier'] {
  if (alert.priority === 'high') return 'act_now';
  if (alert.priority === 'medium') return 'plan_today';
  return 'info';
}

const TIER_WEIGHT: Record<AIFarmAlert['tier'], number> = { act_now: 3, plan_today: 2, info: 1 };
const PRIORITY_WEIGHT = { high: 3, medium: 2, info: 1 } as const;

/** Sort act_now first, then high priority, and keep at most 6 alerts. */
export function prioritizeAlerts(alerts: AIFarmAlert[], limit = 6): AIFarmAlert[] {
  return [...alerts]
    .map((a) => ({ ...a, tier: tierFor(a) }))
    .sort((x, y) =>
      TIER_WEIGHT[y.tier] - TIER_WEIGHT[x.tier] ||
      PRIORITY_WEIGHT[y.priority] - PRIORITY_WEIGHT[x.priority])
    .slice(0, limit);
}

/**
 * Persist today's alerts once per farmer + farm + day. The unique dedupeKey
 * in the store is the real duplicate guard; the day key in the alert id is
 * only for the client. A recommendation row is created with the alert id in
 * excerpt so feedback can find it later. Best-effort: a failed save never
 * blocks the answer.
 */
export async function persistDailyAlerts(ownerId: string, farmId: string | undefined, alerts: AIFarmAlert[]): Promise<number> {
  if (!ownerId || alerts.length === 0) return 0;
  const day = dayKey(new Date());
  let saved = 0;
  for (const alert of prioritizeAlerts(alerts)) {
    try {
      const inserted = await db.notifications.saveDaily(ownerId, farmId, { ...alert, tier: alert.tier ?? tierFor(alert) } as any, day);
      if (inserted) {
        saved += 1;
        const existing = await db.recommendations.findByAlertId(alert.id, ownerId);
        if (!existing) {
          await db.recommendations.create({
            farmId,
            source: 'alert',
            summary: alert.title,
            excerpt: alert.id,
            status: 'open',
          }, ownerId);
        }
      }
    } catch (err) {
      console.warn('[AlertEngine] persistDailyAlerts skipped:', (err as Error).message);
    }
  }
  return saved;
}

/**
 * Keep only one alert of each type per farm per day. The client already
 * stored dismissed ids by id only, so the same advice could come back
 * the next day under a new id. The day key is part of the id now.
 */
export function withDailyUniqueIds(alerts: AIFarmAlert[], farmId?: string): AIFarmAlert[] {
  const today = dayKey(new Date());
  const seen = new Set<string>();
  const out: AIFarmAlert[] = [];
  for (const a of alerts) {
    const key = `${a.type}:${a.category}:${farmId ?? 'farm'}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...a, id: `${a.id}-${today}` });
  }
  return out;
}
