import fs from 'fs';
import path from 'path';

export interface DistilledGoldenPair {
  id: string;
  prompt: string;
  language: string;
  intent: string;
  crop?: string;
  cloudResponse: string;
  farmContextSummary?: string;
  sourcesSummary?: string;
  timestamp: string;
  qualityScore: number;
}

function getDistillationDirs(): string[] {
  const dirs = [
    path.resolve(process.cwd(), 'data', 'distillation'),
    path.resolve(process.cwd(), '..', '..', 'data', 'distillation'),
  ];
  return Array.from(new Set(dirs));
}

// High-grade golden ICAR teacher seed exemplars
const SEED_EXEMPLARS: DistilledGoldenPair[] = [
  {
    id: 'seed-wheat-irrigation-hi',
    prompt: 'गेहूं में पहली सिंचाई कब करें और कौन सा खाद दें?',
    language: 'hi',
    intent: 'fertilizer_advice',
    crop: 'गेहूं (Wheat)',
    cloudResponse:
      'गेहूं की पहली सिंचाई (CRI चरण - क्राउन रूट इनिशिएशन) बुवाई के 20 से 25 दिन बाद सबसे महत्वपूर्ण होती है। इस समय सिंचाई के बाद प्रति एकड़ 45 से 50 किग्रा यूरिया का पहला टॉप-ड्रेसिंग दें। ध्यान रखें कि खेत में पानी भरा न रहे, केवल हल्की सिंचाई करें ताकि जड़ों का अच्छा विकास हो सके।',
    timestamp: new Date().toISOString(),
    qualityScore: 1.0,
  },
  {
    id: 'seed-tomato-leaf-curl-hi',
    prompt: 'टमाटर की पत्तियां मुड़ रही हैं और पीली हो रही हैं, क्या करें?',
    language: 'hi',
    intent: 'disease_detection',
    crop: 'टमाटर (Tomato)',
    cloudResponse:
      'टमाटर की पत्तियों का ऊपर की ओर मुड़ना और पीला पड़ना टमाटर लीफ कर्ल वायरस (ToLCV) का लक्षण है, जो सफेद मक्खी (Whitefly) द्वारा फैलता है। इसके नियंत्रण हेतु इमिडाक्लोप्रिड 17.8% SL @ 0.5 मिली प्रति लीटर पानी या नीम तेल (10,000 ppm) @ 3 मिली प्रति लीटर का छिड़काव करें। ग्रसित पौधों को तुरंत उखाड़कर नष्ट करें।',
    timestamp: new Date().toISOString(),
    qualityScore: 1.0,
  },
  {
    id: 'seed-soil-alkaline-en',
    prompt: 'My soil test shows pH 8.1, what fertilizers should I avoid?',
    language: 'en',
    intent: 'soil_analysis',
    cloudResponse:
      'A soil pH of 8.1 indicates moderately alkaline soil. In such soils, phosphorus and micronutrients like Zinc, Iron, and Manganese get fixed and unavailable to plants. Avoid using Rock Phosphate or alkaline fertilizers. Instead, use Gypsum (200-400 kg/acre) or elemental Sulphur, apply Zinc Sulphate (21%) @ 10 kg/acre, and incorporate abundant organic compost or FYM to naturally buffer soil pH.',
    timestamp: new Date().toISOString(),
    qualityScore: 1.0,
  },
];

class DistillationStore {
  private cache: DistilledGoldenPair[] = [];
  private initialized = false;

  private ensureLoaded(): void {
    if (this.initialized) return;
    this.initialized = true;

    const loadedPairs: DistilledGoldenPair[] = [];
    const seenIds = new Set<string>();

    for (const dir of getDistillationDirs()) {
      try {
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }

        const file = path.join(dir, 'distilled_pairs.jsonl');
        if (fs.existsSync(file)) {
          const content = fs.readFileSync(file, 'utf8');
          const lines = content.split('\n').filter((line: string) => line.trim().length > 0);
          for (const line of lines) {
            try {
              const pair = JSON.parse(line) as DistilledGoldenPair;
              if (pair && pair.id && !seenIds.has(pair.id)) {
                seenIds.add(pair.id);
                loadedPairs.push(pair);
              }
            } catch {}
          }
        }
      } catch (err) {
        console.warn('[DistillationStore] Notice reading dir:', dir, err);
      }
    }

    this.cache = [...SEED_EXEMPLARS, ...loadedPairs];
  }

  public logGoldenPair(
    entry: Omit<DistilledGoldenPair, 'id' | 'timestamp' | 'qualityScore'>,
  ): void {
    // Cloud answers are stored as unreviewed candidates. They are never used
    // as teacher examples until a person marks them reviewed (qualityScore 1).
    // Personal prompt text is redacted before storage.
    const cleanPrompt = entry.prompt.replace(/\+?91[\s-]?\d{10}/g, '[phone]').slice(0, 2000);
    const newPair: DistilledGoldenPair = {
      ...entry,
      prompt: cleanPrompt,
      id: `golden-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      qualityScore: 0.5,
    };

    this.cache.push(newPair);

    // Append to all known distillation locations (both root and workspace)
    for (const dir of getDistillationDirs()) {
      try {
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        const file = path.join(dir, 'distilled_pairs.jsonl');
        fs.appendFileSync(file, JSON.stringify(newPair) + '\n', 'utf8');
      } catch (err) {
        console.warn('[DistillationStore] Notice appending to:', dir, err);
      }
    }
    console.log(`[DistillationStore] Saved Cloud Teacher distillation pair: "${entry.prompt.slice(0, 40)}..."`);
  }

  public findTeacherExemplars(
    userPrompt: string,
    limit: number = 2
  ): DistilledGoldenPair[] {
    this.ensureLoaded();

    if (!userPrompt || !userPrompt.trim()) {
      return [];
    }

    // Only human-reviewed pairs may teach the local model.
    const clean = userPrompt.toLowerCase();
    const queryWords = clean.split(/\s+/).filter((w) => w.length > 2);
    const reviewed = this.cache.filter((pair) => pair.qualityScore >= 1);
    const scored = reviewed.map((pair) => {
      let score = 0;
      const target = (pair.prompt + ' ' + (pair.crop || '') + ' ' + pair.intent).toLowerCase();

      for (const word of queryWords) {
        if (target.includes(word)) {
          score += 2;
        }
      }

      // Exact crop boost
      if (clean.includes('गेहूं') && target.includes('गेहूं')) score += 5;
      if (clean.includes('wheat') && target.includes('wheat')) score += 5;
      if (clean.includes('धान') && target.includes('ধান')) score += 5;
      if (clean.includes('tomato') && target.includes('टमाटर')) score += 5;
      if (clean.includes('आलू') && target.includes('आलू')) score += 5;

      return { pair, score };
    });

    scored.sort((a, b) => b.score - a.score);

    const filtered = scored.filter((s) => s.score > 0).map((s) => s.pair);
    return filtered.slice(0, limit);
  }

  public getAll(): DistilledGoldenPair[] {
    this.ensureLoaded();
    return [...this.cache];
  }
}

export const distillationStore = new DistillationStore();
