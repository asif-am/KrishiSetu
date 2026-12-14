/**
 * Offline Agricultural Knowledge Cache & Edge Advisory Engine
 * Implements Section 12 of the MCA Project Specification:
 * - Central Master Knowledgebase -> Context-Filtered Micro-Cache on low-resource device
 * - Local retrieval and edge inference (< 1.5MB storage footprint, 0ms network latency)
 */

import { AI_URL } from "../api";
import { getAuthToken } from "./httpClient";

export interface OfflineChunk {
  id: string;
  title: string;
  source: string;
  content: string;
  crop?: string;
  state?: string;
  tags?: string[];
  score?: number;
}

export interface OfflineKnowledgeState {
  isAvailable: boolean;
  chunkCount: number;
  crops: string[];
  state?: string;
  lastSyncedAt: string | null;
  storageBytes: number;
}

const STORAGE_KEY = 'farm_ai_offline_knowledge_v1';
const METADATA_KEY = 'farm_ai_offline_meta_v1';

// Seed crop knowledge base pre-loaded into the client bundle for offline use
const FALLBACK_SEED_CHUNKS: OfflineChunk[] = [
  {
    id: 'icar-seed-wheat-rust',
    title: 'Wheat Yellow (Stripe) Rust Management',
    source: 'Wheat and barley research station',
    crop: 'Wheat',
    state: 'Punjab, Haryana, Uttar Pradesh, Rajasthan',
    tags: ['wheat', 'yellow rust', 'fungicide', 'propiconazole', 'disease'],
    content:
      'Yellow Rust (Puccinia striiformis) appears as bright yellow powdery pustules in stripes parallel to leaf veins during cool, moist weather (10-20°C). ' +
      'Treatment: On first appearance, spray Propiconazole 25% EC (Tilt) @ 1 ml/L (200 ml in 200 L water per acre) or Tebuconazole 25.9% EC @ 1 ml/L. ' +
      'Organic: 5% Neem Seed Kernel Extract (NSKE) at initial spot appearance.',
  },
  {
    id: 'icar-seed-wheat-irrigation',
    title: 'Wheat Critical Irrigation Scheduling (CRI Stage)',
    source: 'Wheat research station, Karnal',
    crop: 'Wheat',
    state: 'All India',
    tags: ['wheat', 'irrigation', 'cri', 'water', 'yield'],
    content:
      'The most critical irrigation for wheat is Crown Root Initiation (CRI) at 20-25 days after sowing. ' +
      'Delaying this first irrigation beyond 25 days causes root restriction and up to 30% reduction in grain yield. ' +
      'Subsequent irrigations: Tillering (40-45 DAS), Jointing (60-65 DAS), Flowering (80-85 DAS), and Milk stage (100-105 DAS).',
  },
  {
    id: 'icar-seed-wheat-fertilizer',
    title: 'Wheat Balanced NPK & Zinc Nutrition',
    source: 'Rabi crop guide',
    crop: 'Wheat',
    state: 'All India',
    tags: ['wheat', 'fertilizer', 'npk', 'zinc', 'urea', 'dap'],
    content:
      'Standard Dose: 120-150 kg N, 60 kg P2O5, 40 kg K2O/ha. Basal: Full P and K plus 1/3 N at sowing. ' +
      'Top-dress remaining Nitrogen in two equal splits: 1/3 at 1st irrigation (CRI stage) and 1/3 at 2nd irrigation (Tillering). ' +
      'Apply 25 kg Zinc Sulfate (ZnSO4 21%) per hectare basal in zinc-deficient Indo-Gangetic soils.',
  },
  {
    id: 'icar-seed-rice-blb',
    title: 'Rice Bacterial Leaf Blight (BLB) Protocol',
    source: 'Rice research station, Cuttack',
    crop: 'Rice',
    state: 'All India',
    tags: ['rice', 'paddy', 'blb', 'bacterial', 'copper', 'streptocycline'],
    content:
      'Bacterial Leaf Blight (Xanthomonas oryzae) causes water-soaked translucent lesions that turn grayish-white with wavy margins. ' +
      'Protocol: 1. Drain standing water from the field for 2-3 days. 2. Postpone all Urea top-dressing. ' +
      '3. Spray Copper Oxychloride 50% WP (500 g) + Streptocycline (15-20 g) in 200 L water per acre.',
  },
  {
    id: 'icar-seed-mustard-white-rust',
    title: 'Mustard White Rust and Alternaria Blight Protocol',
    source: 'Oilseed research station, Bharatpur',
    crop: 'Mustard',
    state: 'Rajasthan, Haryana, Uttar Pradesh, Madhya Pradesh',
    tags: ['mustard', 'white rust', 'aphid', 'alternaria', 'mancozeb'],
    content:
      'White Rust (Albugo candida) produces white pustules on leaf undersides and staghead floral malformation. ' +
      'Treatment: Spray Mancozeb 75% WP @ 2 g/L at 45-50 DAS. If active, spray Metalaxyl 8% + Mancozeb 64% WP (Ridomil MZ) @ 2 g/L. ' +
      'Apply 20-40 kg Sulfur or 200 kg Gypsum/ha for high oil content.',
  },
  {
    id: 'icar-seed-soil-health',
    title: 'Soil Health Card Interpretation & pH Correction',
    source: 'Soil science station, Bhopal',
    crop: 'General',
    state: 'All India',
    tags: ['soil', 'ph', 'gypsum', 'lime', 'organic carbon', 'fertilizer'],
    content:
      'Ideal pH: 6.5 - 7.5. Acidic Soil (pH < 6.0): Apply agricultural lime (CaCO3) @ 2-4 tonnes/ha during pre-sowing ploughing. ' +
      'Alkaline/Sodic Soil (pH > 8.2): Apply agricultural gypsum based on Gypsum Requirement (GR) followed by leaching. ' +
      'Low Organic Carbon (< 0.5%): Incorporate green manure (Dhaincha/Sesbania) or apply 5 tonnes FYM per acre.',
  },
];

export function getOfflineKnowledgeState(): OfflineKnowledgeState {
  try {
    const rawChunks = localStorage.getItem(STORAGE_KEY);
    const rawMeta = localStorage.getItem(METADATA_KEY);

    if (!rawChunks) {
      return {
        isAvailable: true, // Fallback seed is always available
        chunkCount: FALLBACK_SEED_CHUNKS.length,
        crops: ['Wheat', 'Rice', 'Mustard', 'General'],
        state: 'Saved crop guides',
        lastSyncedAt: null,
        storageBytes: JSON.stringify(FALLBACK_SEED_CHUNKS).length,
      };
    }

    const chunks = JSON.parse(rawChunks) as OfflineChunk[];
    const meta = rawMeta ? JSON.parse(rawMeta) : {};

    return {
      isAvailable: chunks.length > 0,
      chunkCount: chunks.length,
      crops: meta.crops || Array.from(new Set(chunks.map((c) => c.crop).filter(Boolean))) as string[],
      state: meta.state || 'Synchronized Profile',
      lastSyncedAt: meta.timestamp || null,
      storageBytes: rawChunks.length + (rawMeta ? rawMeta.length : 0),
    };
  } catch (e) {
    return {
      isAvailable: true,
      chunkCount: FALLBACK_SEED_CHUNKS.length,
      crops: ['Wheat', 'Rice', 'Mustard'],
      lastSyncedAt: null,
      storageBytes: 0,
    };
  }
}

export async function syncOfflineKnowledge(
  crops?: string[],
  state?: string,
  soil?: string,
): Promise<{ ok: boolean; count: number; crops: string[] }> {
  try {
    const targetCrops = (crops && crops.length > 0) ? crops : ['Wheat', 'Rice', 'Mustard'];
    const queryParams = new URLSearchParams();
    queryParams.set('crops', targetCrops.join(','));
    if (state) queryParams.set('state', state);
    if (soil) queryParams.set('soil', soil);
    queryParams.set('limit', '30');

    // The server needs the sign-in on this call too. A plain fetch drops the
    // saved token and the cookie, and the server answers 401, so the phone
    // never got fresh knowledge. Send both.
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${AI_URL}/sync-knowledge?${queryParams.toString()}`, {
      method: 'GET',
      headers,
      credentials: 'include',
      signal: AbortSignal.timeout(4000),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.ok && Array.isArray(data.chunks) && data.chunks.length > 0) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.chunks));
        localStorage.setItem(
          METADATA_KEY,
          JSON.stringify({
            crops: data.cropsSynced || targetCrops,
            state: data.stateSynced || state,
            timestamp: data.timestamp || new Date().toISOString(),
          }),
        );

        window.dispatchEvent(
          new CustomEvent('farm_ai_knowledge_synced', {
            detail: { count: data.chunks.length, crops: targetCrops },
          }),
        );

        return { ok: true, count: data.chunks.length, crops: targetCrops };
      }
    }
  } catch (err) {
    console.warn('[OfflineKnowledgeStore] Remote knowledge sync unavailable, retaining local/seed cache:', err);
  }

  // Ensure fallback seed is saved if empty
  if (!localStorage.getItem(STORAGE_KEY)) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(FALLBACK_SEED_CHUNKS));
    localStorage.setItem(
      METADATA_KEY,
      JSON.stringify({
        crops: ['Wheat', 'Rice', 'Mustard', 'General'],
        state: state || 'All India (Seed)',
        timestamp: new Date().toISOString(),
      }),
    );
  }

  return { ok: true, count: FALLBACK_SEED_CHUNKS.length, crops: crops || ['Wheat', 'Rice', 'Mustard'] };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

export function searchOfflineKnowledge(query: string, limit = 3): OfflineChunk[] {
  let chunks: OfflineChunk[] = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    chunks = raw ? JSON.parse(raw) : FALLBACK_SEED_CHUNKS;
  } catch {
    chunks = FALLBACK_SEED_CHUNKS;
  }

  const queryTokens = tokenize(query);
  if (!queryTokens.length) return chunks.slice(0, limit);

  const scored = chunks.map((chunk) => {
    const titleTokens = tokenize(chunk.title);
    const tagTokens = (chunk.tags || []).flatMap(tokenize);
    const contentTokens = tokenize(chunk.content);

    let score = 0;
    for (const token of queryTokens) {
      if (titleTokens.includes(token)) score += 3.5;
      else if (tagTokens.includes(token)) score += 2.5;
      else if (contentTokens.includes(token)) score += 1.0;
    }

    return { ...chunk, score };
  });

  return scored
    .filter((c) => (c.score || 0) > 0)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, limit);
}

export function generateOfflineAdvisory(
  query: string,
  language: string = 'en',
  farmerContext?: any,
): {
  answer: string;
  sources: string[];
  pipeline: string[];
} {
  const matches = searchOfflineKnowledge(query, 2);
  const isHindi = language === 'hi';

  const crops = farmerContext?.crops?.length
    ? farmerContext.crops.map((c: any) => c.name).join(', ')
    : 'Wheat / Rabi Crops';

  let answer = '';

  if (matches.length > 0) {
    const best = matches[0];
    if (isHindi) {
      answer =
        `🌾 **ऑफ़लाइन कृषि सलाह (फ़ोन में सुरक्षित ज्ञान):**

` +
        `**विषय:** ${best.title}
` +
        `**स्रोत:** ${best.source}

` +
        `${best.content}

` +
        `💡 *नोट: आपका फ़ोन ऑफ़लाइन मोड में काम कर रहा है। यह सलाह आपके प्रोफ़ाइल (${crops}) के लिए सुरक्षित गाइड पर आधारित है।*`;
    } else {
      answer =
        `🌾 **Offline Farm Advice (saved on this phone):**

` +
        `**Topic:** ${best.title}
` +
        `**Authority:** ${best.source}

` +
        `${best.content}

` +
        `💡 *Note: You are offline. This advice comes from guides saved on this phone for your crops (${crops}).*`;
    }
  } else {
    if (isHindi) {
      answer =
        `🌾 **ऑफ़लाइन सामान्य कृषि दिशानिर्देश:**

` +
        `1. **सिंचाई:** मिट्टी की ऊपरी 2-3 इंच परत की नमी जांच कर ही संतुलित सिंचाई करें।
` +
        `2. **उर्वरक:** यूरिया और डीएपी का प्रयोग संतुलित मात्रा में करें। फूल आने के समय अधिक नाइट्रोजन देने से बचें।
` +
        `3. **रोग निगरानी:** पत्तियों पर धब्बे या पीलापन दिखने पर तुरंत जांच करें।

` +
        `💡 *ऑनलाइन होने पर ताज़ा मौसम एवं मंडी भाव के साथ विस्तृत सलाह प्राप्त करें।*`;
    } else {
      answer =
        `🌾 **General Offline Agronomy Guidance:**

` +
        `1. **Irrigation:** Inspect root-zone soil moisture before watering. Avoid water-logging.
` +
        `2. **Nutrient Management:** Apply split doses of Urea and balanced NPK as per your Soil Health Card.
` +
        `3. **Pest Scouting:** Monitor leaf undersides twice weekly for early sucking pest or fungal colonies.

` +
        `💡 *Connect to the internet to fetch real-time mandi rates and live satellite weather updates.*`;
    }
  }

  return {
    answer,
    sources: matches.map((m) => `${m.title} — ${m.source}`),
    pipeline: ['client-offline-cache', 'saved-guides-retrieval', 'low-ram-4gb-engine'],
  };
}
