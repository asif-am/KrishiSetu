#!/usr/bin/env node
/**
 * RAFT (Retrieval-Augmented Fine-Tuning) Dataset Generator
 * -------------------------------------------------------
 * Transforms verified ICAR agronomic chunks into high-fidelity
 * RAFT training pairs across Hinglish (Roman) and Hindi (Devanagari).
 *
 * Filters:
 * - Excludes non-target scripts (Urdu, Malayalam, Tamil, Telugu, Kannada, Bengali)
 * - Enforces strict agricultural relevance (crops, pests, diseases, fertilizers, weather)
 *
 * Generates:
 * 1. Type A: Direct RAG Grounding in Hinglish & Hindi (75%)
 * 2. Type B: Distractor & Noise Resistance (15%)
 * 3. Type C: Zero-Context Fallback & Safety (10%)
 */

import fs from 'node:fs';
import path from 'node:path';

const KNOWLEDGE_PATH = path.resolve('data/knowledge/knowledge_store.json');
const OUTPUT_DIR = path.resolve('data/distillation');

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

console.log('[RAFT-Generator] Loading ICAR knowledge store...');
const rawData = fs.readFileSync(KNOWLEDGE_PATH, 'utf8');
const allChunks = JSON.parse(rawData);

// Filter: Pure Latin/Devanagari agricultural chunks only
const chunks = allChunks.filter(c => {
  if (!c.content || c.content.length < 50) return false;
  // Reject non-target scripts (Arabic/Urdu, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam)
  if (/[\u0600-\u06FF\u0980-\u0D7F]/.test(c.content)) return false;

  const text = `${c.title} ${c.content} ${(c.tags || []).join(' ')}`.toLowerCase();
  const isAgri = /crop|wheat|rice|paddy|mustard|cotton|sugarcane|potato|maize|fertilizer|spray|irrigation|disease|pest|soil|urea|fungicide|pesticide|seed|yield|npk/i.test(text);
  return isAgri;
});

console.log(`[RAFT-Generator] Filtered to ${chunks.length} high-signal ICAR agricultural chunks.`);

// Helper: Seeded pseudo-random for deterministic reproducibility
let seed = 42;
function random() {
  seed = (seed * 9301 + 49297) % 233280;
  return seed / 233280;
}

function pickRandom(arr) {
  return arr[Math.floor(random() * arr.length)];
}

// Conversational Hinglish Query Starters
const HINGLISH_QUERY_TEMPLATES = [
  (crop, topic) => `${crop} me ${topic} ki problem aa rahi hai, kya spray karein aur dosage kya hai?`,
  (crop, topic) => `bhai mere ${crop} ke khet me ${topic} lag gaya hai, best dawai aur bachav batao`,
  (crop, topic) => `${crop} crop me ${topic} control karne ke liye chemical aur organic upaay kya hai?`,
  (crop, topic) => `${crop} me ${topic} ke lakshan dikh rahe hain, immediate treatment kya hona chahiye?`,
  (crop, topic) => `kisan bhai ${crop} me ${topic} ka ilaj bataiye, kitna spray karna hai?`,
];

// Conversational Devanagari Hindi Query Starters
const HINDI_QUERY_TEMPLATES = [
  (crop, topic) => `${crop} की फसल में ${topic} का प्रकोप हो गया है, कौन सी दवा का छिड़काव करें?`,
  (crop, topic) => `मेरे ${crop} के खेत में ${topic} के लक्षण दिख रहे हैं, सही रासायनिक व जैविक उपचार क्या है?`,
  (crop, topic) => `${crop} में ${topic} के प्रभावी नियंत्रण के लिए सटीक खुराक और सावधानी बताएं।`,
  (crop, topic) => `किसान भाई, ${crop} में ${topic} की रोकथाम हेतु अनुशंसित दवा व उपाय क्या है?`,
];

// Hindi crop mapping for translation
const CROP_HINDI = {
  wheat: 'गेहूं',
  rice: 'धान',
  paddy: 'धान',
  mustard: 'सरसों',
  cotton: 'कपास',
  sugarcane: 'गन्ना',
  potato: 'आलू',
  maize: 'मक्का',
  gram: 'चना',
  groundnut: 'मूंगफली',
  soybean: 'सोयाबीन',
  jowar: 'ज्वार',
  bajra: 'बाजरा',
  ragi: 'रागी',
  tea: 'चाय',
  jute: 'जूट',
  coconut: 'नारियल',
  arecanut: 'सुपारी',
  general: 'फसल',
};

function getHindiCropName(crop) {
  if (!crop) return 'फसल';
  const c = crop.toLowerCase();
  return CROP_HINDI[c] || crop;
}

function cleanTitle(title) {
  if (!title) return 'Crop Health Management';
  return title
    .replace(/^QUESTION:\s*/i, '')
    .replace(/·\s*/g, '')
    .trim();
}

// Extract primary chemical or numerical dosage facts from content text
function extractKeyFacts(content) {
  const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
  const dosageLines = lines.filter(l => 
    /\d+(\.\d+)?\s*(g|ml|kg|l|ppm|%|ec|wp|sc|sp|sg|das|ton)/i.test(l) ||
    /spray|dose|apply|dosage|irrigation|management|control|treatment|fertilizer|npk|spacing|variety/i.test(l)
  );
  return dosageLines.length > 0 ? dosageLines.slice(0, 4) : lines.slice(0, 3);
}

// Generate Hinglish Answer Grounded in Context
function synthesizeHinglishAnswer(chunk, keyFacts) {
  const crop = chunk.crop || 'Crop';
  const title = cleanTitle(chunk.title);
  const steps = keyFacts.map((fact, idx) => `  ${idx + 1}. ${fact.replace(/^[-*•\d.]+\s*/, '')}`).join('\n');

  return `Kisan bhai, [DOCUMENT CONTEXT] ke ICAR nirdesh anusar ${crop} me ${title} ke liye margdarshan:

1. Direct Recommendation:
   ${crop} me samay par anushansit ICAR protocol ka palan karein taaki paidawar surakshit rahe.

2. Actionable Steps & Dosages (Grounded in Context):
${steps}

3. Agronomist Advice & Precaution:
   Chhidkaav hamesha hawa ki gati 15 km/h se kam hone par subah ya shaam ko karein. PPE mask aur gloves ka upayog anivarya hai.`;
}

// Generate Hindi Answer Grounded in Context
function synthesizeHindiAnswer(chunk, keyFacts) {
  const cropHindi = getHindiCropName(chunk.crop);
  const title = cleanTitle(chunk.title);
  const steps = keyFacts.map((fact, idx) => `  ${idx + 1}. ${fact.replace(/^[-*•\d.]+\s*/, '')}`).join('\n');

  return `किसान भाई, [प्रमाणित ज्ञान संदर्भ] के अनुसार ${cropHindi} में ${title} हेतु सटीक ICAR सलाह:

1. प्रत्यक्ष सिफारिश:
   ${cropHindi} में फसल स्वास्थ्य और सुरक्षा के लिए अनुशंसित मानकों का समय पर पालन करें।

2. व्यावहारिक कदम व सटीक खुराक (संदर्भ पर आधारित):
${steps}

3. कृषि वैज्ञानिक सलाह:
   छिड़काव के समय हवा की गति 15 किमी/घंटा से कम होनी चाहिए और बारिश की संभावना न हो। छिड़काव करते समय मास्क और दस्ताने अवश्य पहनें।`;
}

// Type C: Zero-Context Fallback & Safety Dataset Samples
const ZERO_CONTEXT_SAMPLES = [
  {
    lang: 'hinglish',
    question: 'Namaste bhai, aap kaun ho aur kisan ke liye kya kar sakte ho?',
    output: `Namaste kisan bhai! Main Farm AI hoon, aapka digital krishi saathi. Main aapke khet ke liye in 5 mukhya cheezon me madad karta hoon:
1. Fasal Rog Scanner: Patti ki photo ya lakshan se ICAR dawai aur neem vikalp.
2. Soil Health Card: NPK fertilizer aur khaad ki santulit maatra.
3. Hyperlocal Weather: Barish ka alert aur safe spray window.
4. Mandi Rates: Aapke district ki APMC mandiyon ke taaza bhav.
5. Multi-Plot Farm Tracking: Khet ka rakba aur fasal stage management.

Aap apne khet ki kisi bhi fasal ke baare me pooch sakte hain!`
  },
  {
    lang: 'hindi',
    question: 'नमस्ते! आप कौन हैं और भारतीय किसानों की क्या सहायता करते हैं?',
    output: `नमस्ते किसान भाई! मैं Farm AI हूँ, भारतीय कृषि अनुसंधान परिषद (ICAR) और KVK मानकों पर आधारित आपका कृषि वैज्ञानिक सहायक। मैं आपके खेत के लिए इन 5 मुख्य सेवाओं में सहायता करता हूँ:
1. फसल रोग व कीट पहचान: पत्ती के लक्षणों से ICAR प्रमाणित रासायनिक व जैविक उपचार।
2. मृदा स्वास्थ्य व खाद प्रबंधन: मिट्टी रिपोर्ट के अनुसार NPK उर्वरक की संतुलित मात्रा।
3. मौसम व स्प्रे अलर्ट: बारिश का पूर्वानुमान और कीटनाशक छिड़काव के लिए सुरक्षित समय।
4. लाइव मंडी भाव: आपके जिले की APMC mandiyon ke taaza bhav.
5. खेत व फसल रिकॉर्ड: फसल वृद्धि चरण और रकबा प्रबंधन।

कृपया बताएं, आज आपके खेत के लिए मैं क्या सहायता कर सकता हूँ?`
  },
  {
    lang: 'hinglish',
    question: 'Can you help me write code for an ecommerce website?',
    output: `Main kshama chahta hoon kisan bhai, main vishesh roop se kheti aur fasal prabandhan (ICAR agronomy, fasal rog, mausam, mandi bhav) ke liye design kiya gaya Farm AI hoon. Main software ya ecommerce code nahi likh sakta. Kripya apne khet, mitti ya fasal se jude sawaal poochhein!`
  },
  {
    lang: 'hindi',
    question: 'क्या आप शेयर बाजार में निवेश करने के लिए क्रिप्टो कॉइन बता सकते हैं?',
    output: `क्षमा करें किसान भाई, मैं केवल भारतीय किसानों के लिए समर्पित Farm AI कृषि सहायक हूँ। मैं शेयर बाजार या क्रिप्टो निवेश की सलाह नहीं देता। यदि आपको किसी फसल, खाद, कीटनाशक, मौसम या मंडी भाव से संबंधित जानकारी चाहिए, तो कृपया पूछें।`
  },
  {
    lang: 'hinglish',
    question: 'Wheat me yellow rust ka koi unknown desi gharelu totka batao jo ICAR me na ho',
    output: `Kisan bhai, main an-pramanit ya khatarnak desi totkon ki salah nahi de sakta kyunki isse fasal poori barbad ho sakti hai. ICAR vaigyanikon dwara pramanit Propiconazole 25% EC @ 1 ml/L ya jaivik roop se 5% Neem extract (NSKE) ka hi prayog karein jo fasal ko surakshit rakhe.`
  }
];

async function generateRaftDataset() {
  const alpacaDataset = [];
  const sharegptDataset = [];
  const chatmlDataset = [];

  let countTypeA = 0;
  let countTypeB = 0;
  let countTypeC = 0;

  console.log(`[RAFT-Generator] Synthesizing RAFT training pairs across ${chunks.length} clean chunks...`);

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const crop = chunk.crop || 'Crop';
    const title = cleanTitle(chunk.title);
    const keyFacts = extractKeyFacts(chunk.content);

    // ----------------------------------------------------
    // 1. TYPE A: DIRECT RAG GROUNDING (Hinglish & Hindi)
    // ----------------------------------------------------
    // Generate 2 Hinglish query variants per chunk
    for (let h = 0; h < 2; h++) {
      const hinglishPattern = HINGLISH_QUERY_TEMPLATES[(i + h) % HINGLISH_QUERY_TEMPLATES.length];
      const hinglishQuestion = hinglishPattern(crop, title);
      const hinglishContext = `[DOCUMENT CONTEXT]\nTitle: ${chunk.title}\nCrop: ${crop}\nSource: ${chunk.source}\nContent:\n${chunk.content}`;
      const hinglishAnswer = synthesizeHinglishAnswer(chunk, keyFacts);

      alpacaDataset.push({
        id: `raft-typeA-hinglish-${chunk.id || i}-${h}`,
        type: 'raft_direct_grounding',
        language: 'hinglish',
        crop,
        instruction: 'You are Farm AI, an expert agricultural assistant. Answer the farmer using ONLY the provided [DOCUMENT CONTEXT]. Respond in clear, polite Hinglish (Roman script) with exact dosages and precautions.',
        input: `${hinglishContext}\n\n[FARMER QUESTION]\n${hinglishQuestion}`,
        output: hinglishAnswer
      });
      countTypeA++;
    }

    // Generate 2 Hindi query variants per chunk
    for (let hi = 0; hi < 2; hi++) {
      const hindiPattern = HINDI_QUERY_TEMPLATES[(i + hi) % HINDI_QUERY_TEMPLATES.length];
      const hindiCrop = getHindiCropName(crop);
      const hindiQuestion = hindiPattern(hindiCrop, title);
      const hindiContext = `[प्रमाणित ज्ञान संदर्भ]\nशीर्षक: ${chunk.title}\nफसल: ${hindiCrop}\nसंस्थान: ${chunk.source}\nसामग्री:\n${chunk.content}`;
      const hindiAnswer = synthesizeHindiAnswer(chunk, keyFacts);

      alpacaDataset.push({
        id: `raft-typeA-hindi-${chunk.id || i}-${hi}`,
        type: 'raft_direct_grounding',
        language: 'hindi',
        crop,
        instruction: 'आप Farm AI हैं, भारतीय कृषि अनुसंधान परिषद (ICAR) के कृषि वैज्ञानिक। दिए गए [प्रमाणित ज्ञान संदर्भ] के आधार पर किसान के प्रश्न का उत्तर शुद्ध हिंदी (देवनागरी लिपि) में दें।',
        input: `${hindiContext}\n\n[किसान का प्रश्न]\n${hindiQuestion}`,
        output: hindiAnswer
      });
      countTypeA++;
    }

    // ----------------------------------------------------
    // 2. TYPE B: DISTRACTOR / NOISE RESISTANCE (15% Sample)
    // ----------------------------------------------------
    if (i % 4 === 0) {
      const distractorIdx = (i + Math.floor(chunks.length / 2)) % chunks.length;
      const distractorChunk = chunks[distractorIdx];

      const distractorContext = `[DOCUMENT CONTEXT]
SOURCE 1 (Distractor):
Title: ${cleanTitle(distractorChunk.title)}
Crop: ${distractorChunk.crop}
${distractorChunk.content.slice(0, 250)}...

SOURCE 2 (Target Knowledge):
Title: ${title}
Crop: ${crop}
${chunk.content}`;

      const hinglishQ = HINGLISH_QUERY_TEMPLATES[i % HINGLISH_QUERY_TEMPLATES.length](crop, title);
      const hinglishAnswer = synthesizeHinglishAnswer(chunk, keyFacts);

      alpacaDataset.push({
        id: `raft-typeB-distractor-${i}`,
        type: 'raft_distractor_filtering',
        language: 'hinglish',
        crop,
        instruction: 'You are Farm AI. You are provided with multiple agricultural sources. Answer the farmer question by extracting facts ONLY from the relevant source and ignoring unrelated distractor sources. Speak in clear Hinglish.',
        input: `${distractorContext}\n\n[FARMER QUESTION]\n${hinglishQ}`,
        output: hinglishAnswer
      });
      countTypeB++;
    }
  }

  // ----------------------------------------------------
  // 3. TYPE C: ZERO-CONTEXT FALLBACKS & GREETINGS (10% target)
  // ----------------------------------------------------
  for (let k = 0; k < 150; k++) {
    const sample = ZERO_CONTEXT_SAMPLES[k % ZERO_CONTEXT_SAMPLES.length];
    alpacaDataset.push({
      id: `raft-typeC-fallback-${k}`,
      type: 'raft_zero_context_fallback',
      language: sample.lang,
      crop: 'General',
      instruction: 'You are Farm AI, an expert agricultural assistant. If no document context is provided, introduce your 5 core farming capabilities or safely decline out-of-scope requests.',
      input: `[DOCUMENT CONTEXT]\nNone\n\n[FARMER QUESTION]\n${sample.question}`,
      output: sample.output
    });
    countTypeC++;
  }

  // Shuffle dataset with seeded generator
  for (let idx = alpacaDataset.length - 1; idx > 0; idx--) {
    const j = Math.floor(random() * (idx + 1));
    [alpacaDataset[idx], alpacaDataset[j]] = [alpacaDataset[j], alpacaDataset[idx]];
  }

  // Transform to ShareGPT & ChatML formats
  for (const item of alpacaDataset) {
    sharegptDataset.push({
      id: item.id,
      type: item.type,
      conversations: [
        { from: 'system', value: item.instruction },
        { from: 'human', value: item.input },
        { from: 'gpt', value: item.output }
      ]
    });

    chatmlDataset.push(JSON.stringify({
      messages: [
        { role: 'system', content: item.instruction },
        { role: 'user', content: item.input },
        { role: 'assistant', content: item.output }
      ]
    }));
  }

  // Split into 90% Train and 10% Evaluation
  const trainSplitCount = Math.floor(alpacaDataset.length * 0.9);
  const trainSet = alpacaDataset.slice(0, trainSplitCount);
  const evalSet = alpacaDataset.slice(trainSplitCount);

  // Write files
  const alpacaFile = path.join(OUTPUT_DIR, 'raft_alpaca_dataset.json');
  const sharegptFile = path.join(OUTPUT_DIR, 'raft_sharegpt_dataset.json');
  const chatmlFile = path.join(OUTPUT_DIR, 'raft_chatml.jsonl');
  const trainFile = path.join(OUTPUT_DIR, 'raft_train.json');
  const evalFile = path.join(OUTPUT_DIR, 'raft_eval.json');

  fs.writeFileSync(alpacaFile, JSON.stringify(alpacaDataset, null, 2), 'utf8');
  fs.writeFileSync(sharegptFile, JSON.stringify(sharegptDataset, null, 2), 'utf8');
  fs.writeFileSync(chatmlFile, chatmlDataset.join('\n'), 'utf8');
  fs.writeFileSync(trainFile, JSON.stringify(trainSet, null, 2), 'utf8');
  fs.writeFileSync(evalFile, JSON.stringify(evalSet, null, 2), 'utf8');

  console.log('\n========================================================');
  console.log('       RAFT DATASET GENERATION COMPLETE                 ');
  console.log('========================================================');
  console.log(`Total Samples:       ${alpacaDataset.length}`);
  console.log(`- Type A (Direct):   ${countTypeA} (${((countTypeA / alpacaDataset.length) * 100).toFixed(1)}%)`);
  console.log(`- Type B (Filters):  ${countTypeB} (${((countTypeB / alpacaDataset.length) * 100).toFixed(1)}%)`);
  console.log(`- Type C (Fallback): ${countTypeC} (${((countTypeC / alpacaDataset.length) * 100).toFixed(1)}%)`);
  console.log(`Train Samples (90%): ${trainSet.length}`);
  console.log(`Eval Samples (10%):  ${evalSet.length}`);
  console.log('--------------------------------------------------------');
  console.log(`Saved Alpaca:        ${alpacaFile}`);
  console.log(`Saved ShareGPT:      ${sharegptFile}`);
  console.log(`Saved ChatML JSONL:  ${chatmlFile}`);
  console.log(`Saved Train Split:   ${trainFile}`);
  console.log(`Saved Eval Split:    ${evalFile}`);
  console.log('========================================================\n');
}

generateRaftDataset().catch(console.error);
