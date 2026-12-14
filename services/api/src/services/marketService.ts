import {
  type MandiRate,
  type MarketLocation,
  type MarketPriceVariationFactor,
  APMC_DATABASE,
  MARKET_LOCATIONS,
  MARKET_PRICE_VARIATION_FACTORS,
  GOI_MSP_BENCHMARKS
} from './marketData.js';
import {
  fetchLiveMandiRates,
  getMarketFeedStatus,
  sampleFallbackNote,
  markWebhookFeed,
  type MarketFeedStatus,
} from './agmarknet.js';

export type { MandiRate, MarketLocation, MarketPriceVariationFactor, MarketFeedStatus };
export { APMC_DATABASE, MARKET_LOCATIONS, MARKET_PRICE_VARIATION_FACTORS, GOI_MSP_BENCHMARKS, getMarketFeedStatus };

// Rows posted to the webhook, plus the sample list. Used only when the live
// feed cannot answer.
export const LIVE_APMC_CACHE: MandiRate[] = [...APMC_DATABASE];

// Rows pushed through the market webhook, kept apart from the sample seed
// rows. When the live feed has no matching rows for a place today, these
// pushed rows answer for that place instead (labelled as webhook rows).
// They never pose as live-feed rows, and they never widen the scope to a
// different place.
const WEBHOOK_RATES: MandiRate[] = [];

export function getMarketLocations(): MarketLocation[] {
  return MARKET_LOCATIONS;
}

export function getMarketVariationFactors(): MarketPriceVariationFactor[] {
  return MARKET_PRICE_VARIATION_FACTORS;
}

function applyFilters(list: MandiRate[], params?: {
  state?: string;
  district?: string;
  category?: string;
  query?: string;
}): MandiRate[] {
  let out = list;

  if (params?.category && params.category !== 'all') {
    out = out.filter((r) => r.category === params.category);
  }

  if (params?.query && params.query.trim()) {
    const q = params.query.trim().toLowerCase();
    out = out.filter(
      (r) =>
        r.commodity.toLowerCase().includes(q) ||
        r.hindiName.toLowerCase().includes(q) ||
        r.mandi.toLowerCase().includes(q) ||
        r.district.toLowerCase().includes(q) ||
        r.state.toLowerCase().includes(q) ||
        r.variety.toLowerCase().includes(q)
    );
  }

  // Scope is exact. If the farmer picked Ranchi, only Ranchi rows (or an
  // honest empty list) come back. Never fall through to state or all-India
  // rows and let them pose as his district's prices.
  if (params?.district && params.district.trim()) {
    const distLower = params.district.trim().toLowerCase();
    return out.filter((r) => r.district.toLowerCase() === distLower);
  }

  if (params?.state && params.state.trim() && params.state !== 'All India') {
    const stateLower = params.state.trim().toLowerCase();
    return out.filter((r) => r.state.toLowerCase() === stateLower);
  }

  return out;
}

/** Sample rows are not market prices. Say so, so the page can label them. */
function sampleList(): MandiRate[] {
  return LIVE_APMC_CACHE.map((r) => ({ ...r, source: 'Sample data (demo)' }));
}

/**
 * Today's mandi prices for the exact place asked. Live rows only when the
 * live feed answers (an empty answer means no data for that place today).
 * The sample list answers only when the live feed is completely down, and
 * the response then says so. Live and sample rows are never mixed.
 */
async function loadMandiRates(params?: {
  state?: string;
  district?: string;
  category?: string;
  query?: string;
}): Promise<MandiRate[]> {
  try {
    const live = await fetchLiveMandiRates(params);
    // Exact scope, no widening. An empty result here is a true answer:
    // the live feed has no prices for this place today (feed note says so).
    const scoped = applyFilters(live, params);
    if (scoped.length > 0) return scoped;
    if (WEBHOOK_RATES.length > 0) {
      // Nothing in the live feed matches this place and search today.
      // Prices pushed through the webhook are real pushed prices for the
      // same place, so serve those, labelled as webhook rows.
      const pushed = applyFilters(WEBHOOK_RATES, params);
      if (pushed.length > 0) {
        markWebhookFeed('These prices were pushed by the market feed for this place.');
        return pushed.map((r) => ({ ...r }));
      }
    }
    return scoped;
  } catch (err) {
    const message = (err as Error).message || 'The live mandi feed did not answer.';
    console.warn('[MarketService] live feed failed:', message);
    sampleFallbackNote(message);
  }

  return applyFilters(sampleList(), params);
}

/*
 * The live feed is an outside call that took about 1 s per request. The Market
 * page, the market summary and the alert scans ask for the same rows again and
 * again, so answers are kept for a short time. Two callers at the same moment
 * share one feed call. Prices can be up to RATE_TTL_MS old; the page shows its
 * own timestamp.
 */
const RATE_TTL_MS = 3 * 60 * 1000;
const RATE_CACHE_MAX = 40;
const rateCache = new Map<string, { at: number; rows: MandiRate[] }>();
const rateInFlight = new Map<string, Promise<MandiRate[]>>();

export function fetchMandiRates(params: {
  state?: string;
  district?: string;
  category?: string;
  query?: string;
} = {}): Promise<MandiRate[]> {
  const key = [params.state ?? '', params.district ?? '', params.category ?? '', params.query ?? '']
    .join('|')
    .toLowerCase();
  const hit = rateCache.get(key);
  if (hit && Date.now() - hit.at < RATE_TTL_MS) return Promise.resolve(hit.rows);
  const pending = rateInFlight.get(key);
  if (pending) return pending;

  const load = loadMandiRates(params)
    .then((rows) => {
      if (rateCache.size >= RATE_CACHE_MAX) rateCache.delete(rateCache.keys().next().value as string);
      rateCache.set(key, { at: Date.now(), rows });
      return rows;
    })
    .finally(() => rateInFlight.delete(key));
  rateInFlight.set(key, load);
  return load;
}

/** Live feeds spell the same crop in many ways. Find the MSP key. */
function mspKey(commodity: string): string {
  const base = commodity
    .toLowerCase()
    .split('(')[0]
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const aliases: Record<string, string> = {
    'bengal gram': 'gram',
    'gram dal': 'gram',
    'paddy dhan': 'paddy',
    dhan: 'paddy',
    'soyabean': 'soybean',
    'arhar dal': 'arhar',
    'tur dal': 'tur',
    'moong dal': 'moong',
    'urad dal': 'urad',
    'mustard seed': 'mustard',
    'groundnut pods': 'groundnut',
  };
  if (aliases[base]) return aliases[base];
  if (GOI_MSP_BENCHMARKS[base]) return base;
  const word = Object.keys(GOI_MSP_BENCHMARKS).find((k) => base.includes(k));
  return word || base;
}

export function enrichWithMspAndAnomaly(rate: MandiRate): MandiRate {
  const cropKey = mspKey(rate.commodity);
  const benchmark = GOI_MSP_BENCHMARKS[cropKey];

  if (!benchmark) {
    return { ...rate, mspStatus: 'NOT_APPLICABLE' };
  }

  const msp = benchmark.mspPerQtl;
  const currentPrice = rate.modalPricePerQtl;
  const diff = currentPrice - msp;
  const diffPct = (diff / msp) * 100;

  let mspStatus: 'ABOVE_MSP' | 'BELOW_MSP' | 'NEAR_MSP' = 'NEAR_MSP';
  let procurementAdvisory: string | undefined = undefined;

  if (diff < -50) {
    mspStatus = 'BELOW_MSP';
    procurementAdvisory = `Mandi rate ₹${currentPrice}/Qtl is ₹${Math.abs(Math.round(diff))}/Qtl below official MSP (₹${msp}/Qtl). Consider selling at nearest ${benchmark.agency} procurement center.`;
  } else if (diff > 50) {
    mspStatus = 'ABOVE_MSP';
    procurementAdvisory = `Favourable market rate: Trading ₹${Math.round(diff)}/Qtl (+${diffPct.toFixed(1)}%) above official MSP (₹${msp}/Qtl).`;
  } else {
    mspStatus = 'NEAR_MSP';
    procurementAdvisory = `Trading within MSP threshold (₹${msp}/Qtl). Monitor weekly mandi arrivals.`;
  }

  return {
    ...rate,
    msp,
    mspStatus,
    mspDiff: diff,
    procurementAdvisory,
  };
}

export function ingestAgmarknetWebhook(incomingRates: Partial<MandiRate>[]): {
  success: boolean;
  upsertedCount: number;
  ingestedCount: number;
  message: string;
} {
  if (!Array.isArray(incomingRates) || incomingRates.length === 0) {
    return { success: false, upsertedCount: 0, ingestedCount: 0, message: 'Empty or invalid rates payload' };
  }

  let count = 0;
  for (const item of incomingRates) {
    if (!item.commodity || !item.mandi || !item.state) continue;

    const existingIndex = LIVE_APMC_CACHE.findIndex(
      (r) =>
        r.commodity.toLowerCase() === item.commodity!.toLowerCase() &&
        r.mandi.toLowerCase() === item.mandi!.toLowerCase() &&
        r.state.toLowerCase() === item.state!.toLowerCase()
    );

    const pricePerQtl = item.modalPricePerQtl ?? (item.modalPricePerKg ? item.modalPricePerKg * 100 : 2500);
    const enriched = enrichWithMspAndAnomaly({
      id: item.id || `m-webhook-${Date.now()}-${count}`,
      commodity: item.commodity,
      hindiName: item.hindiName || item.commodity,
      icon: item.icon || '🌾',
      category: item.category || 'cereals',
      mandi: item.mandi,
      district: item.district || 'General',
      state: item.state,
      variety: item.variety || 'FAQ / Standard',
      modalPricePerQtl: pricePerQtl,
      modalPricePerKg: item.modalPricePerKg ?? parseFloat((pricePerQtl / 100).toFixed(2)),
      minPricePerQtl: item.minPricePerQtl ?? Math.round(pricePerQtl * 0.95),
      maxPricePerQtl: item.maxPricePerQtl ?? Math.round(pricePerQtl * 1.05),
      trendPct: item.trendPct ?? 0,
      isUp: item.isUp ?? true,
      arrivalQtl: item.arrivalQtl ?? 500,
      arrivalDate: item.arrivalDate || new Date().toISOString().split('T')[0],
      source: 'Live AGMARKNET Webhook Feed',
    });

    if (existingIndex >= 0) {
      LIVE_APMC_CACHE[existingIndex] = enriched;
    } else {
      LIVE_APMC_CACHE.unshift(enriched);
    }
    const pushedIndex = WEBHOOK_RATES.findIndex(
      (r) =>
        r.commodity.toLowerCase() === enriched.commodity.toLowerCase() &&
        r.mandi.toLowerCase() === enriched.mandi.toLowerCase() &&
        r.state.toLowerCase() === enriched.state.toLowerCase()
    );
    if (pushedIndex >= 0) {
      WEBHOOK_RATES[pushedIndex] = enriched;
    } else {
      WEBHOOK_RATES.unshift(enriched);
    }
    count++;
  }

  return { success: true, upsertedCount: count, ingestedCount: count, message: `Successfully ingested ${count} commodity rates` };
}

export function getMarketSummary(sourceRates?: MandiRate[]): {
  totalMarkets: number;
  totalCommodities: number;
  totalTrackedCommodities: number;
  topGainers: MandiRate[];
  topLosers: MandiRate[];
  belowMspAlerts: MandiRate[];
  mspAlertsCount: number;
  lastUpdated: string;
} {
  const rates = (sourceRates && sourceRates.length > 0 ? sourceRates : LIVE_APMC_CACHE).map(enrichWithMspAndAnomaly);
  const distinctMarkets = new Set(rates.map((r) => `${r.mandi}_${r.state}`)).size;
  const distinctCommodities = new Set(rates.map((r) => r.commodity)).size;

  const sortedGainers = [...rates].sort((a, b) => b.trendPct - a.trendPct).slice(0, 3);
  const sortedLosers = [...rates].sort((a, b) => a.trendPct - b.trendPct).slice(0, 3);
  const belowMspAlerts = rates.filter((r) => r.mspStatus === 'BELOW_MSP');

  return {
    totalMarkets: distinctMarkets,
    totalCommodities: distinctCommodities,
    totalTrackedCommodities: distinctCommodities,
    topGainers: sortedGainers,
    topLosers: sortedLosers,
    belowMspAlerts,
    mspAlertsCount: belowMspAlerts.length,
    lastUpdated: new Date().toISOString(),
  };
}
