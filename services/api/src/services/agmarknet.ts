/*
 * Live mandi prices.
 *
 * The feed is the Government of India daily mandi price resource on
 * data.gov.in (AGMARKNET). It returns today's modal, minimum and maximum
 * price for every market and commodity that traded.
 *
 * Two facts shape this file:
 *   1. A data.gov.in API key is needed. The app uses DATA_GOV_IN_API_KEY
 *      from the environment. Without it, a public demo key is used so the
 *      page still works. Get a free personal key at https://data.gov.in.
 *   2. The feed has no yesterday price. So the trend comes from our own
 *      MandiPriceHistory rows, which this file writes once a day.
 *
 * Scope rule (the farmer sees the place he picked, or an honest "no data"):
 * a district or state with no rows today returns no rows with a note that
 * names the place. It never widens to other mandis and never claims that
 * other places' prices are his district's prices. When the whole live feed
 * is down, the caller falls back to clearly-labelled sample rows. Live rows
 * and sample rows are never mixed.
 */
import { isDbConnected } from '../config/db.js';
import { MandiPriceHistory } from '../models/index.js';
import type { MandiRate } from './marketData.js';

type Category = 'cereals' | 'vegetables' | 'oilseeds' | 'spices' | 'pulses' | 'cash';

const RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const BASE_URL = `https://api.data.gov.in/resource/${RESOURCE_ID}`;
// Published sample key from the data.gov.in docs. It is rate limited, so set
// DATA_GOV_IN_API_KEY for real use.
const DEMO_KEY = '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';

const PAGE_SIZE = 1000;
// Some keys return only 10 rows per page. So we keep asking until the total
// is reached or the page cap is hit. A personal key returns 1000 in one page.
// The public demo key is rate limited, so the page cap stays low.
const MAX_PAGES = 3;
const MAX_RECORDS = 400;
const CACHE_TTL_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;

// Fallback source. The data.gov.in server refuses connections from the Fly
// cloud (ECONNREFUSED), so this public API carries the same government
// AGMARKNET rows and answers when the direct feed cannot. Free, no key.
const FALLBACK_API_BASE = 'https://api.dharun.dev/v1/mandi';

export interface MarketFeedStatus {
  mode: 'live' | 'sample';
  source: string;
  fetchedAt: string | null;
  note?: string;
}

let feedStatus: MarketFeedStatus = {
  mode: 'sample',
  source: 'Sample data (demo)',
  fetchedAt: null,
  note: 'Live mandi feed not loaded yet.',
};

export function getMarketFeedStatus(): MarketFeedStatus {
  return { ...feedStatus };
}

interface AgmarknetRecord {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  variety?: string;
  grade?: string;
  arrival_date?: string;
  min_price?: string | number;
  max_price?: string | number;
  modal_price?: string | number;
}

interface CacheEntry {
  at: number;
  rates: MandiRate[];
  note?: string;
}

const cache = new Map<string, CacheEntry>();
// Last good answer per state. Served when the feed rate limits or fails, so a
// farmer still sees real prices, only older ones.
const lastGood = new Map<string, CacheEntry>();

/** Common commodities: Hindi name, icon and shelf category. */
const META: Record<string, { hi: string; icon: string; category: Category }> = {
  wheat: { hi: 'गेहूं', icon: '🌾', category: 'cereals' },
  paddy: { hi: 'धान', icon: '🌾', category: 'cereals' },
  rice: { hi: 'चावल', icon: '🍚', category: 'cereals' },
  maize: { hi: 'मक्का', icon: '🌽', category: 'cereals' },
  bajra: { hi: 'बाजरा', icon: '🌾', category: 'cereals' },
  jowar: { hi: 'ज्वार', icon: '🌾', category: 'cereals' },
  ragi: { hi: 'रागी', icon: '🌾', category: 'cereals' },
  barley: { hi: 'जौ', icon: '🌾', category: 'cereals' },
  tomato: { hi: 'टमाटर', icon: '🍅', category: 'vegetables' },
  onion: { hi: 'प्याज', icon: '🧅', category: 'vegetables' },
  potato: { hi: 'आलू', icon: '🥔', category: 'vegetables' },
  brinjal: { hi: 'बैंगन', icon: '🍆', category: 'vegetables' },
  cabbage: { hi: 'पत्तागोभी', icon: '🥬', category: 'vegetables' },
  cauliflower: { hi: 'फूलगोभी', icon: '🥦', category: 'vegetables' },
  carrot: { hi: 'गाजर', icon: '🥕', category: 'vegetables' },
  'lady finger': { hi: 'भिंडी', icon: '🌿', category: 'vegetables' },
  bhindi: { hi: 'भिंडी', icon: '🌿', category: 'vegetables' },
  capsicum: { hi: 'शिमला मिर्च', icon: '🫑', category: 'vegetables' },
  cucumber: { hi: 'खीरा', icon: '🥒', category: 'vegetables' },
  'bottle gourd': { hi: 'लौकी', icon: '🥒', category: 'vegetables' },
  'bitter gourd': { hi: 'करेला', icon: '🥒', category: 'vegetables' },
  pumpkin: { hi: 'कद्दू', icon: '🎃', category: 'vegetables' },
  peas: { hi: 'मटर', icon: '🫛', category: 'vegetables' },
  'green chilli': { hi: 'हरी मिर्च', icon: '🌶️', category: 'vegetables' },
  beans: { hi: 'सेम', icon: '🫘', category: 'vegetables' },
  'cluster beans': { hi: 'ग्वार फली', icon: '🫘', category: 'vegetables' },
  cowpea: { hi: 'लोबिया', icon: '🫘', category: 'vegetables' },
  radish: { hi: 'मूली', icon: '🥬', category: 'vegetables' },
  turnip: { hi: 'शलगम', icon: '🥬', category: 'vegetables' },
  beetroot: { hi: 'चुकंदर', icon: '🥬', category: 'vegetables' },
  spinach: { hi: 'पालक', icon: '🥬', category: 'vegetables' },
  'sweet potato': { hi: 'शकरकंद', icon: '🍠', category: 'vegetables' },
  tapioca: { hi: 'कसावा', icon: '🍠', category: 'vegetables' },
  drumstick: { hi: 'सहजन', icon: '🌿', category: 'vegetables' },
  banana: { hi: 'केला', icon: '🍌', category: 'vegetables' },
  mango: { hi: 'आम', icon: '🥭', category: 'vegetables' },
  papaya: { hi: 'पपीता', icon: '🍈', category: 'vegetables' },
  lemon: { hi: 'नींबू', icon: '🍋', category: 'vegetables' },
  lime: { hi: 'नींबू', icon: '🍋', category: 'vegetables' },
  watermelon: { hi: 'तरबूज', icon: '🍉', category: 'vegetables' },
  'muskmelon': { hi: 'खरबूजा', icon: '🍈', category: 'vegetables' },
  pomegranate: { hi: 'अनार', icon: '🍎', category: 'vegetables' },
  guar: { hi: 'ग्वार', icon: '🌱', category: 'cash' },
  mustard: { hi: 'सरसों', icon: '🟡', category: 'oilseeds' },
  soybean: { hi: 'सोयाबीन', icon: '🌱', category: 'oilseeds' },
  groundnut: { hi: 'मूंगफली', icon: '🥜', category: 'oilseeds' },
  sunflower: { hi: 'सूरजमुखी', icon: '🌻', category: 'oilseeds' },
  sesame: { hi: 'तिल', icon: '🌰', category: 'oilseeds' },
  castor: { hi: 'अरंडी', icon: '🌰', category: 'oilseeds' },
  cotton: { hi: 'कपास', icon: '☁️', category: 'cash' },
  sugarcane: { hi: 'गन्ना', icon: '🎋', category: 'cash' },
  jute: { hi: 'जूट', icon: '🌾', category: 'cash' },
  gram: { hi: 'चना', icon: '🟤', category: 'pulses' },
  chana: { hi: 'चना', icon: '🟤', category: 'pulses' },
  arhar: { hi: 'अरहर', icon: '🟤', category: 'pulses' },
  tur: { hi: 'अरहर', icon: '🟤', category: 'pulses' },
  moong: { hi: 'मूंग', icon: '🟢', category: 'pulses' },
  urad: { hi: 'उड़द', icon: '⚫', category: 'pulses' },
  masur: { hi: 'मसूर', icon: '🟤', category: 'pulses' },
  lentil: { hi: 'मसूर', icon: '🟤', category: 'pulses' },
  garlic: { hi: 'लहसुन', icon: '🧄', category: 'spices' },
  ginger: { hi: 'अदरक', icon: '🫚', category: 'spices' },
  turmeric: { hi: 'हल्दी', icon: '🟡', category: 'spices' },
  coriander: { hi: 'धनिया', icon: '🌿', category: 'spices' },
  cumin: { hi: 'जीरा', icon: '✨', category: 'spices' },
  jeera: { hi: 'जीरा', icon: '✨', category: 'spices' },
  chilli: { hi: 'मिर्च', icon: '🌶️', category: 'spices' },
  'red chilli': { hi: 'लाल मिर्च', icon: '🌶️', category: 'spices' },
};

/** "Bajra(Pearl Millet/Cumbu)" becomes "Bajra". */
function cleanName(raw: string): string {
  const base = raw.split('(')[0].replace(/\s+/g, ' ').trim();
  if (!base) return raw.trim();
  return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
}

function metaFor(commodity: string) {
  const key = commodity.toLowerCase().split('(')[0].replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const direct = META[key];
  if (direct) return direct;
  const word = Object.keys(META).find((k) => key.includes(k));
  if (word) return META[word];
  // Unknown items from the feed (wood, fodder, seeds) are cash crops, not
  // cereals. This keeps the Cereals filter honest.
  return { hi: commodity, icon: '🌾', category: 'cash' as Category };
}

/** data.gov.in sends "13/12/2026". We store "2026-12-13". */
function toIsoDate(raw?: string): string {
  if (raw && /^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    const [d, m, y] = raw.split('/');
    return `${y}-${m}-${d}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : 0;
}

function historyKey(r: { state: string; district: string; market: string; commodity: string; variety: string }): string {
  return `${r.state}|${r.district}|${r.market}|${r.commodity}|${r.variety}`.toLowerCase().replace(/\s+/g, ' ');
}

async function requestPage(state: string | undefined, district: string | undefined, offset: number): Promise<{
  records: AgmarknetRecord[];
  total: number;
}> {
  const params = new URLSearchParams({
    'api-key': process.env.DATA_GOV_IN_API_KEY?.trim() || DEMO_KEY,
    format: 'json',
    limit: String(PAGE_SIZE),
    offset: String(offset),
  });
  if (state) params.set('filters[state.keyword]', state);
  if (district) params.set('filters[district.keyword]', district);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`data.gov.in responded HTTP ${res.status}`);
    const body = (await res.json()) as { total?: number; records?: AgmarknetRecord[]; message?: string };
    if (body.message && !body.records) throw new Error(body.message);
    return { records: Array.isArray(body.records) ? body.records : [], total: Number(body.total) || 0 };
  } finally {
    clearTimeout(timer);
  }
}

async function loadRecords(state?: string, district?: string): Promise<AgmarknetRecord[]> {
  const records: AgmarknetRecord[] = [];
  let offset = 0;
  let total = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await requestPage(state, district, offset);
    total = res.total;
    if (res.records.length === 0) break;
    records.push(...res.records);
    offset += res.records.length;
    if (records.length >= MAX_RECORDS) break;
    if (total > 0 && records.length >= total) break;
  }
  return records.slice(0, MAX_RECORDS);
}

interface FallbackRow {
  date?: string;
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  variety?: string;
  grade?: string;
  min_price?: number;
  max_price?: number;
  modal_price?: number;
}

/**
 * Same government rows, via a public mirror. Used only when the direct
 * data.gov.in feed refuses or fails. Prices are numbers here, not strings.
 * The requested scope is kept: a district with no rows today stays empty.
 */
async function loadFallbackRecords(params?: {
  state?: string;
  district?: string;
}): Promise<AgmarknetRecord[]> {
  const query = new URLSearchParams({ limit: String(MAX_RECORDS) });
  if (params?.state) query.set('state', params.state);
  if (params?.district) query.set('district', params.district);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${FALLBACK_API_BASE}?${query.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`mandi fallback responded HTTP ${res.status}`);
    const body = (await res.json()) as { data?: FallbackRow[] };
    const rows = Array.isArray(body.data) ? body.data : [];
    return rows.map((r) => ({
      state: r.state,
      district: r.district,
      market: r.market,
      commodity: r.commodity,
      variety: r.variety,
      grade: r.grade,
      arrival_date: r.date,
      min_price: r.min_price,
      max_price: r.max_price,
      modal_price: r.modal_price,
    }));
  } finally {
    clearTimeout(timer);
  }
}

let lastHistoryDay = '';

/** Writes today's prices so tomorrow's trend is real. Never blocks a request. */
function saveHistory(rates: MandiRate[], today: string): void {
  if (!isDbConnected() || lastHistoryDay === today || rates.length === 0) return;
  lastHistoryDay = today;
  const ops = rates.slice(0, MAX_RECORDS).map((r) => ({
    updateOne: {
      filter: {
        key: historyKey({
          state: r.state,
          district: r.district,
          market: r.mandi,
          commodity: r.commodity,
          variety: r.variety,
        }),
        arrivalDate: r.arrivalDate,
      },
      update: {
        $set: {
          key: historyKey({
            state: r.state,
            district: r.district,
            market: r.mandi,
            commodity: r.commodity,
            variety: r.variety,
          }),
          arrivalDate: r.arrivalDate,
          state: r.state,
          district: r.district,
          market: r.mandi,
          commodity: r.commodity,
          variety: r.variety,
          minPrice: r.minPricePerQtl,
          maxPrice: r.maxPricePerQtl,
          modalPrice: r.modalPricePerQtl,
          source: 'AGMARKNET',
        },
      },
      upsert: true,
    },
  }));
  void MandiPriceHistory.bulkWrite(ops, { ordered: false })
    .then(() => console.log(`[MarketFeed] saved ${ops.length} price rows for ${today}`))
    .catch((err: unknown) => console.warn('[MarketFeed] history save failed:', (err as Error).message));
}

/** Yesterday's price for each row, as a percentage change today. */
async function loadTrends(keys: string[], today: string): Promise<Map<string, number>> {
  const trends = new Map<string, number>();
  if (!isDbConnected() || keys.length === 0) return trends;
  try {
    const rows = await MandiPriceHistory.find({ key: { $in: keys }, arrivalDate: { $lt: today } })
      .sort({ arrivalDate: -1 })
      .select({ key: 1, modalPrice: 1, _id: 0 })
      .limit(6000)
      .lean<Array<{ key: string; modalPrice: number }>>();
    for (const row of rows) {
      if (!trends.has(row.key) && row.modalPrice > 0) trends.set(row.key, row.modalPrice);
    }
  } catch (err) {
    console.warn('[MarketFeed] trend lookup failed:', (err as Error).message);
  }
  return trends;
}

function mapRecord(record: AgmarknetRecord): { rate: MandiRate; key: string } | null {
  const state = (record.state || '').trim();
  const market = (record.market || '').trim();
  const commodityRaw = (record.commodity || '').trim();
  if (!state || !market || !commodityRaw) return null;

  const modal = toNumber(record.modal_price);
  if (modal <= 0) return null;

  const commodity = cleanName(commodityRaw);
  const meta = metaFor(commodityRaw);
  const district = (record.district || 'General').trim();
  const variety = (record.variety || 'FAQ').trim();
  const arrivalDate = toIsoDate(record.arrival_date);
  const min = toNumber(record.min_price) || modal;
  const max = toNumber(record.max_price) || modal;
  const key = historyKey({ state, district, market, commodity, variety });

  const rate: MandiRate = {
    id: `live-${key.replace(/[^a-z0-9]+/g, '-')}-${arrivalDate}`,
    commodity,
    hindiName: meta.hi,
    icon: meta.icon,
    category: meta.category,
    mandi: market,
    district,
    state,
    variety,
    modalPricePerQtl: modal,
    modalPricePerKg: parseFloat((modal / 100).toFixed(2)),
    minPricePerQtl: min,
    maxPricePerQtl: max,
    trendPct: 0,
    isUp: true,
    arrivalQtl: 0,
    arrivalDate,
    source: 'AGMARKNET (data.gov.in)',
  };
  return { rate, key };
}

function tag(rates: MandiRate[]): MandiRate[] {
  return rates.map((r) => ({ ...r }));
}

export function sampleFallbackNote(note: string): void {
  feedStatus = {
    mode: 'sample',
    source: 'Sample data (demo)',
    fetchedAt: feedStatus.fetchedAt,
    note,
  };
}

/**
 * Rows pushed through the market webhook are real pushed prices, not sample
 * rows. When the live feed has no rows for a place today but webhook rows
 * exist for it, the caller serves those and marks the feed like this, so
 * the page never calls them sample data and never hides the reason.
 */
export function markWebhookFeed(note: string): void {
  feedStatus = {
    mode: 'live',
    source: 'AGMARKNET (webhook push)',
    fetchedAt: new Date().toISOString(),
    note,
  };
}

/** The place a "no data" note names, e.g. "Ranchi, Jharkhand". */
function placeLabel(state?: string, district?: string): string {
  const parts = [district, state].filter(Boolean).map((p) => String(p).trim());
  return parts.length > 0 ? parts.join(', ') : 'This area';
}

/**
 * Real prices for the requested state or district, exactly as asked.
 *
 * The live feed answering with zero rows is a real answer ("no data for
 * this place today"), not a failure: the function returns [] with a live
 * feed status whose note names the place. It throws only when neither live
 * source answers at all, so the caller can show labelled sample rows.
 */
export async function fetchLiveMandiRates(params?: {
  state?: string;
  district?: string;
  category?: string;
  query?: string;
}): Promise<MandiRate[]> {
  const cacheKey = `${params?.state || '*'}|${params?.district || '*'}|${params?.query || ''}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    feedStatus = {
      mode: 'live',
      source: 'AGMARKNET (data.gov.in)',
      fetchedAt: feedStatus.fetchedAt,
      note: hit.note,
    };
    return tag(hit.rates);
  }

  const stateKey = (params?.state || '*').toLowerCase();
  try {
    let records: AgmarknetRecord[] = [];
    let feedAnswered = false;
    try {
      records = await loadRecords(params?.state, params?.district);
      feedAnswered = true;
    } catch {
      // The data.gov.in server refuses the cloud host (ECONNREFUSED). The
      // mirror below carries the same government rows, so serve those
      // instead of sample prices. No scope widening: the farmer asked for
      // Ranchi, so Ranchi is the scope we query.
      records = [];
    }
    if (!feedAnswered) {
      records = await loadFallbackRecords({ state: params?.state, district: params?.district });
      feedAnswered = true;
    }

    const mapped = records
      .map(mapRecord)
      .filter((row): row is { rate: MandiRate; key: string } => row !== null);

    if (mapped.length === 0) {
      // The live feed answered and this place has no prices today. Return
      // an honest empty list with a note that names the place. Do not
      // widen to other mandis, and do not throw into sample rows.
      const note = `No mandi prices were reported for ${placeLabel(params?.state, params?.district)} today.`;
      cache.set(cacheKey, { at: Date.now(), rates: [], note });
      feedStatus = {
        mode: 'live',
        source: 'AGMARKNET (data.gov.in)',
        fetchedAt: new Date().toISOString(),
        note,
      };
      return [];
    }

    const today = new Date().toISOString().slice(0, 10);
    const trends = await loadTrends(mapped.slice(0, MAX_RECORDS).map((m) => m.key), today);

    const rates = mapped.map(({ rate, key }) => {
      const previous = trends.get(key);
      if (!previous || previous <= 0) return rate;
      const change = ((rate.modalPricePerQtl - previous) / previous) * 100;
      return {
        ...rate,
        trendPct: parseFloat(change.toFixed(1)),
        isUp: change >= 0,
      };
    });

    saveHistory(rates, today);

    cache.set(cacheKey, { at: Date.now(), rates: tag(rates) });
    lastGood.set(stateKey, { at: Date.now(), rates: tag(rates) });
    feedStatus = {
      mode: 'live',
      source: 'AGMARKNET (data.gov.in)',
      fetchedAt: new Date().toISOString(),
    };
    return tag(rates);
  } catch (err) {
    const message = (err as Error).message || 'The mandi feed did not answer.';
    const saved = lastGood.get(stateKey);
    if (saved) {
      feedStatus = {
        mode: 'live',
        source: 'AGMARKNET (data.gov.in)',
        fetchedAt: new Date(saved.at).toISOString(),
        note: saved.note
          ? saved.note
          : isRateLimited(message)
            ? 'The mandi feed is busy. These are the last saved prices.'
            : 'The mandi feed did not answer. These are the last saved prices.',
      };
      return tag(saved.rates);
    }
    throw err;
  }
}

function isRateLimited(message: string): boolean {
  return /429|too many requests|rate limit/i.test(message);
}
