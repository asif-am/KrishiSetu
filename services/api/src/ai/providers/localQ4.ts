import type {
  AIProvider,
  ProviderRequest,
  ProviderResponse,
  SupportedLanguage,
} from '../types.js';

import {
  distillationStore,
} from '../distillation/distillationStore.js';

const LOCAL_URL =
  (
    process.env.LOCAL_MODEL_URL ||
    'http://127.0.0.1:11434'
  ).replace(/\/$/, '');

const CONFIGURED_MODEL =
  process.env.LOCAL_MODEL_NAME ||
  'llama3.2:3b';

const TIMEOUT =
  Number(
    process.env.LOCAL_MODEL_TIMEOUT_MS ??
      45000,
  );

interface OllamaResponse {
  message?: {
    role?: string;
    content?: string;
  };

  prompt_eval_count?: number;

  eval_count?: number;

  total_duration?: number;
}

let cachedModelName: string | null = null;

async function resolveOllamaModel(): Promise<string> {
  const cached = cachedModelName;
  if (cached) return cached;

  if (CONFIGURED_MODEL && CONFIGURED_MODEL !== 'farm-ai-q4') {
    cachedModelName = CONFIGURED_MODEL;
    return cachedModelName;
  }

  try {
    const res = await fetch(`${LOCAL_URL}/api/tags`);
    if (res.ok) {
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      const names = data.models?.map((m) => m.name) ?? [];
      // Model priority resolution: prioritize Llama 3B, fine-tuned agri-indic-1b, or edge models
      const matched =
        names.find((n) => n === 'llama3.2:3b' || n === 'llama3.2:3b:latest') ||
        names.find((n) => n.includes('llama3.2:3b')) ||
        names.find((n) => n.includes('llama-3b')) ||
        names.find((n) => n.includes('3b')) ||
        names.find((n) => n.includes('agri-indic-1b')) ||
        names.find((n) => n.includes('agri-indic-1.5b')) ||
        names.find((n) => n.includes('agri-edge-1.5b')) ||
        names.find((n) => n.includes('agri-edge-1b')) ||
        names.find((n) => n.includes('qwen2.5:1.5b')) ||
        names.find((n) => n.includes('llama3.2:1b')) ||
        names[0];
      if (matched) {
        cachedModelName = matched;
        return matched;
      }
    }
  } catch (err) {
    console.warn('[AI/LocalQ4] Could not query Ollama tags:', err);
  }

  const fallbackModel = CONFIGURED_MODEL || 'llama3.2:3b';
  cachedModelName = fallbackModel;
  return fallbackModel;
}

export function generateLocalAgronomyFallback(userPrompt: string, language?: SupportedLanguage, farmContext?: any): string {
  const wordStarts = (prefix: string) => words.some((w) => w.startsWith(prefix));
  const parsePromptLocation = (): string[] | null => {
    const match = userPrompt.match(/Location:\s*([^|\n]+)/i) || userPrompt.match(/स्थान:\s*([^|\n]+)/);
    const dossierText = match?.[1]?.trim().replace(/\s*\(.*\)\s*$/, '');
    if (!dossierText || /North India Plains|उत्तर भारत|Not Specified/i.test(dossierText)) return null;
    return [dossierText];
  };
  // Pipelined Student-Teacher learning: check if golden distillation cache has a matching teacher response
  try {
    const matchingTeacher = distillationStore.findTeacherExemplars(userPrompt, 1);
    if (matchingTeacher.length > 0 && matchingTeacher[0].cloudResponse) {
      const p = matchingTeacher[0];
      const userWords = userPrompt.toLowerCase().split(/\s+/).filter(w => w.length > 3);
      const teacherTarget = (p.prompt + ' ' + (p.crop || '')).toLowerCase();
      const overlap = userWords.filter(w => teacherTarget.includes(w)).length;
      if (overlap >= 5 && p.crop && userPrompt.toLowerCase().includes(p.crop.toLowerCase())) {
        return p.cloudResponse;
      }
    }
  } catch {}

  const isHindi = language === 'hi' || /[\u0900-\u097F]/.test(userPrompt);

  // Offline rules must read the farmer's latest words only. Header and
  // dossier text that the pipeline adds are stripped first, so a greeting
  // inside old chat text can never answer a soil question.
  const farmerQuestion = (userPrompt.split(/\n\s*FARMER QUESTION\s*\n=+\s*\n/i)[1]
    ?? userPrompt.split(/FARMER QUESTION/i)[1]
    ?? userPrompt).trim();
  const questionText = farmerQuestion.split('|')[0].trim() || farmerQuestion;
  const qq = questionText.toLowerCase();
  const words = qq.split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean);

  // All topic branches below match the latest question only.
  // `q` is kept as a name so the branches stay unchanged.
  const q = qq;

  // Location questions: answer from the saved farm profile, never from generic advice.
  const isLocationQuery =
    qq.includes('my location') ||
    qq.includes('where is my') ||
    qq.includes('which district') ||
    qq.includes('which village') ||
    qq.includes('my district') ||
    qq.includes('my village') ||
    qq.includes('my farm') && qq.includes('located') ||
    qq.includes('मेरी लोकेशन') ||
    qq.includes('मेरा खेत कहाँ') ||
    qq.includes('मेरा स्थान') ||
    qq.includes('मेरी जगह') ||
    qq.includes('मेरा गाँव') ||
    qq.includes('मेरा गांव') ||
    qq.includes('मेरा जिला');
  if (isLocationQuery) {
    const locFarm: any = farmContext?.farm || {};
    const locFarmer: any = farmContext?.farmer || {};
    const locInfo: any = farmContext?.location || {};
    let parts: string[] = [
      locFarm.village || locFarmer.village || locInfo.village,
      locFarm.district || locFarmer.district || locInfo.district,
      locFarm.state || locFarmer.state || locInfo.state,
    ].filter((v: any) => typeof v === 'string' && v.trim().length > 0 && v !== 'Not Specified');
    if (parts.length === 0) {
      parts = parsePromptLocation() ?? [];
    }
    const latRaw = Number(locFarm.latitude ?? locInfo.latitude ?? locFarmer.latitude);
    const lonRaw = Number(locFarm.longitude ?? locInfo.longitude ?? locFarmer.longitude);
    const hasCoords = Number.isFinite(latRaw) && Number.isFinite(lonRaw);
    if (parts.length > 0) {
      if (isHindi) {
        return (
          `आपका खेत ${parts.join(', ')} में दर्ज है। ` +
          (hasCoords ? `स्थान निर्देशांक: ${latRaw.toFixed(4)}°, ${lonRaw.toFixed(4)}°। ` : '') +
          `मैं केवल आपके प्रोफ़ाइल में सुरक्षित स्थान बता सकता हूँ; लाइव GPS स्थान मैं नहीं देख सकता।`
        );
      }
      return (
        `Your saved farm location is ${parts.join(', ')}. ` +
        (hasCoords ? `Coordinates: ${latRaw.toFixed(4)}°, ${lonRaw.toFixed(4)}°. ` : '') +
        `I can only use the location saved in your profile. I cannot see your live GPS position.`
      );
    }
    if (isHindi) {
      return 'आपके प्रोफ़ाइल में अभी कोई खेत स्थान दर्ज नहीं है। कृपया मेरा खेत पृष्ठ पर अपना खेत जोड़ें और सही पिन लगाएं।';
    }
    return 'You have not added a farm location yet. Please add your farm on the My Farm page and set the exact pin.';
  }

  const isGreetingOrGeneral =
    words.length <= 5 && (
      wordStarts('hello') ||
      wordStarts('namaste') ||
      wordStarts('namaskar') ||
      qq.includes('what can you do') ||
      qq.includes('who are you') ||
      qq.includes('kya kar sakte') ||
      qq.includes('आप क्या कर सकते') ||
      qq.includes('नमस्ते') ||
      qq.includes('नमस्कार')
    );

  if (isGreetingOrGeneral) {
    if (isHindi) {
      return (
        'नमस्ते! मैं Farm AI हूँ, आपका समर्पित कृषि सहायक। मैं निम्नलिखित 5 मुख्य सेवाओं में आपकी सहायता कर सकता हूँ:\n\n' +
        '1. **फसल रोग व कीट पहचान**: पत्ती के लक्षणों या फोटो से सिद्ध रासायनिक व जैविक उपचार।\n' +
        '2. **मृदा स्वास्थ्य व खाद प्रबंधन**: मिट्टी रिपोर्ट के अनुसार NPK उर्वरक की संतुलित मात्रा।\n' +
        '3. **मौसम व स्प्रे अलर्ट**: बारिश का पूर्वानुमान और कीटनाशक छिड़काव के लिए सुरक्षित समय।\n' +
        '4. **लाइव मंडी भाव**: आपके जिले की APMC मंडियों के ताजा जिंस भाव।\n' +
        '5. **खेत व फसल रिकॉर्ड**: फसल वृद्धि चरण और रकबा प्रबंधन।\n\n' +
        'कृपया बताएं, आज आपके खेत के लिए मैं क्या सहायता कर सकता हूँ?'
      );
    }
    return (
      'Hello! I am Farm AI, your dedicated agronomy assistant. Here is what I can do for your farm:\n\n' +
      '1. **Crop Health & Disease Diagnosis**: Identify leaf diseases from symptoms or photos with proven chemical and organic remedies.\n' +
      '2. **Soil Health & Fertilizer Guidance**: Calculate balanced NPK dosages based on soil test results.\n' +
      '3. **Agromet Weather & Spray Alerts**: Hyper-local rain forecasts and safe spraying windows.\n' +
      '4. **Live Mandi Commodity Rates**: Real-time APMC mandi market prices for your district.\n' +
      '5. **Multi-Plot Farm Tracking**: Track crop growth stages, acreage, and farm records.\n\n' +
      'How can I help your farm today?'
    );
  }

  // No crop stated, irrigation timing asked: ask which crop. Do not
  // present wheat stages as the farmer's answer.
  const hasAnyCropWord = ['wheat', 'rice', 'paddy', 'mustard', 'cotton', 'sugarcane', 'potato', 'tomato', 'maize', 'chickpea', 'onion', 'cucumber', 'brinjal', 'okra', 'gehu', 'gehun', 'गेहूं', 'गेंहू', 'धान', 'चावल', 'सरसों', 'कपास', 'गन्ना', 'आलू', 'टमाटर', 'मक्का', 'चना', 'प्याज', 'खीरा', 'बैंगन', 'भिंडी', 'sarso', 'sarson', 'kapas', 'ganna', 'aloo', 'aalu', 'tamatar', 'makka', 'chana', 'pyaz', 'kheera', 'baingan', 'bhindi', 'dhan', 'chawal'].some((c) => q.includes(c));
  const wantsIrrigationTiming = q.includes('irrigat') || q.includes('सिंचाई') || q.includes('sinchai') || q.includes('पानी');
  const savedCrops = Array.isArray(farmContext?.crops) ? farmContext.crops.map((c: any) => c?.name).filter(Boolean) : [];
  if (wantsIrrigationTiming && !hasAnyCropWord && savedCrops.length === 0) {
    if (isHindi) {
      return 'आपने कोई फसल नहीं बताई है। सिंचाई का सही समय फसल पर निर्भर करता है, इसलिए मैं अंदाज़ा नहीं लगाऊंगा। कृपया फसल का नाम बताएं (जैसे गेहूं, धान, सरसों)। उदाहरण के लिए गेहूं में CRI 20-25 दिन, कल्ले 40-45 दिन, गांठ 60-65 दिन, फूल 80-85 दिन और दाना भरते समय 100-105 दिन पर सिंचाई होती है — ये गेहूं के समय हैं, आपकी फसल के नहीं। अपनी फसल बताएं, मैं उसी के लिए सही समय दूंगा।';
    }
    return 'You did not name a crop. Irrigation timing depends on the crop, so I will not guess. Please tell me the crop name (for example wheat, rice, or mustard). As an example only, wheat timings are CRI 20-25 days, tillering 40-45, jointing 60-65, flowering 80-85, and grain filling 100-105 days after sowing. Tell me your crop and I will give the right timings.';
  }

  // 1. Wheat (गेहूं)
  if (q.includes('wheat') || q.includes('गेहूं') || q.includes('gehun') || q.includes('gehu')) {
    if (q.includes('rust') || q.includes('रतुआ') || q.includes('yellow stripe')) {
      if (isHindi) {
        return (
          'गेहूं में पीला रतुआ (Yellow Rust) के लक्षण दिखने पर तुरंत प्रोपिकोनाजोल 25% EC (टिल्ट) @ 1 मिली प्रति लीटर पानी (200 मिली प्रति एकड़, 200 लीटर पानी में) का छिड़काव करें। ' +
          'जैविक नियंत्रण हेतु 5% नीम अर्क या ट्राइकोडर्मा विरिडे का प्रयोग करें। तेज हवा में छिड़काव न करें।'
        );
      }
      return (
        'For Wheat Yellow Rust (Puccinia striiformis), immediately spray Propiconazole 25% EC @ 1 ml/L of water (200 ml/acre in 200L water) or Tebuconazole 25.9% EC. ' +
        'For biological management, apply 5% Neem seed kernel extract (NSKE). Avoid spraying during high winds or rain.'
      );
    }
    if (q.includes('zinc') || q.includes('जिंक') || q.includes('micronutrient') || q.includes('सूक्ष्म पोषक')) {
      if (isHindi) {
        return (
          'गेहूं में जिंक की कमी होने पर बुवाई के समय जिंक सल्फेट (21%) @ 10-12 किग्रा प्रति एकड़ या जिंक सल्फेट (33%) @ 6-8 किग्रा प्रति एकड़ मिट्टी में डालें। ' +
          'खड़ी फसल में कल्ले फूटते समय 0.5% जिंक सल्फेट + 2.5% यूरिया (1 किग्रा जिंक सल्फेट + 5 किग्रा यूरिया प्रति 200 लीटर पानी प्रति एकड़) का पर्णीय छिड़काव करें।'
        );
      }
      return (
        'For Wheat in zinc-deficient soils, apply Zinc Sulphate heptahydrate (21% Zn) @ 10-12 kg/acre at soil preparation, or Zinc Sulphate monohydrate (33% Zn) @ 6-8 kg/acre. ' +
        'In standing crop, apply a foliar spray of 0.5% Zinc Sulphate + 2.5% Urea (1 kg Zinc Sulphate + 5 kg Urea in 200 liters of water per acre) at tillering stage.'
      );
    }
    if (isHindi) {
      return (
        'गेहूं में पहली सिंचाई (CRI चरण - क्राउन रूट इनिशिएशन) बुवाई के 20-25 दिन बाद सबसे महत्वपूर्ण होती है। ' +
        'इस समय प्रति एकड़ 60 किग्रा यूरिया का पहला टॉप ड्रेसिंग दें। ' +
        'हल्की सिंचाई करें ताकि जड़ें अच्छी तरह स्थापित हो सकें और पीलापन न आए। खेत में जलभराव से बचें।'
      );
    }
    return (
      'First irrigation for wheat is critical at Crown Root Initiation (CRI), typically 20-25 days after sowing. ' +
      'Apply first top-dressing of Urea at 60 kg/acre immediately following irrigation. ' +
      'Ensure light irrigation to promote healthy root establishment and prevent nitrogen leaching or waterlogging.'
    );
  }

  // 2. Rice / Paddy (धान)
  if (q.includes('rice') || q.includes('paddy') || q.includes('धान') || q.includes('dhan') || q.includes('chawal')) {
    if (q.includes('borer') || q.includes('कीड़ा') || q.includes('तना छेदक')) {
      if (isHindi) {
        return (
          'धान में तना छेदक (Stem Borer / Dead Heart) के नियंत्रण हेतु क्लोरेंट्रानिलिप्रोल 18.5% SC (कोराजन) @ 0.4 मिली/लीटर या कार्टाप हाइड्रोक्लोराइड 50% SP @ 2 ग्राम/लीटर का छिड़काव करें। ' +
          'खेत से 2-3 दिन के लिए अतिरिक्त पानी निकाल दें और फेरोमोन ट्रैप 5 प्रति एकड़ लगाएं।'
        );
      }
      return (
        'For Paddy Stem Borer (Scirpophaga incertulas), apply Chlorantraniliprole 18.5% SC @ 0.4 ml/L (60 ml/acre) or Cartap Hydrochloride 50% SP @ 2 g/L. ' +
        'Drain excess standing water for 2-3 days and install 5 pheromone traps per acre for vector monitoring.'
      );
    }
    if (q.includes('blight') || q.includes('झुलसा') || q.includes('blb')) {
      if (isHindi) {
        return (
          'धान में जीवाणु झुलसा (Bacterial Leaf Blight) के लिए कॉपर ऑक्सीक्लोराइड 50% WP @ 2.5 ग्राम/लीटर + स्ट्रेप्टोसाइक्लिन 100 ppm (6 ग्राम प्रति 50 लीटर पानी) का छिड़काव करें। ' +
          'यूरिया का अतिरिक्त प्रयोग तुरंत रोकें।'
        );
      }
      return (
        'For Rice Bacterial Leaf Blight (Xanthomonas oryzae), spray Copper Oxychloride 50% WP @ 2.5 g/L combined with Streptocycline @ 100 ppm (6 g / 50L water). ' +
        'Immediately withhold additional nitrogen top-dressing to prevent disease flare-up.'
      );
    }
    if (isHindi) {
      return (
        'धान की फसल में कल्ले फूटने (Tillering) की अवस्था में खेत में 2-3 सेमी पानी बनाए रखें। ' +
        'इस समय प्रति एकड़ 30-35 किग्रा यूरिया और 5 किग्रा जिंक सल्फेट की टॉप ड्रेसिंग दें।'
      );
    }
    return (
      'During active tillering in rice, maintain 2-3 cm shallow standing water. ' +
      'Apply second split dose of Nitrogen (30-35 kg Urea/acre) alongside 5 kg Zinc Sulfate 21% per acre if deficient.'
    );
  }

  // 3. Mustard (सरसों)
  if (q.includes('mustard') || q.includes('सरसों') || q.includes('sarso') || q.includes('sarson')) {
    if (q.includes('white rust') || q.includes('सफेद रतुआ') || q.includes('blister')) {
      if (isHindi) {
        return (
          'सरसों में सफेद रतुआ (White Rust) की रोकथाम हेतु मेटालेक्सिल 8% + मैंकोजेब 64% WP (रिडोमिल गोल्ड) @ 2 ग्राम/लीटर का पर्णीय छिड़काव करें। ' +
          'जैविक उपचार: नीम का तेल 10,000 ppm @ 3 मिली/लीटर।'
        );
      }
      return (
        'For Mustard White Rust (Albugo candida), spray Metalaxyl 8% + Mancozeb 64% WP @ 2 g/L (400 g/acre in 200L water). ' +
        'Organic alternative: 10,000 ppm Neem Oil formulation @ 3 ml/L.'
      );
    }
    if (isHindi) {
      return (
        'सरसों में पहली सिंचाई फूल आने से पहले (बुवाई के 30-35 दिन बाद) करें। ' +
        'तेल की मात्रा बढ़ाने हेतु बुवाई के समय 20 किग्रा बेंटोनाइट सल्फर प्रति एकड़ अवश्य डालें। माहू कीट की निगरानी रखें।'
      );
    }
    return (
      'For Mustard (Brassica juncea), apply first irrigation prior to flowering (30-35 days after sowing). ' +
      'Ensure 20 kg Bentonite Sulfur per acre was incorporated to optimize seed oil synthesis. Monitor weekly for aphid infestation.'
    );
  }

  // 4. Tomato (टमाटर)
  if (q.includes('tomato') || q.includes('टमाटर') || q.includes('tamatar')) {
    if (q.includes('curl') || q.includes('yellow') || q.includes('पत्ता मरोड़')) {
      if (isHindi) {
        return (
          'टमाटर में पत्ता मरोड़ (Leaf Curl Virus) सफेद मक्खी द्वारा फैलता है। ' +
          'रोकथाम: इमिडाक्लोप्रिड 17.8% SL (0.3 मिली/लीटर) या एसिटामिप्रिड 20% SP (0.5 ग्राम/लीटर) का छिड़काव करें। ' +
          'खेत में 15 पीले चिपचिपे ट्रैप प्रति एकड़ लगाएं और ग्रसित पौधों को तुरंत नष्ट करें।'
        );
      }
      return (
        'Tomato Leaf Curl Virus (ToLCV) is transmitted by whiteflies (Bemisia tabaci). ' +
        'Management: Spray Imidacloprid 17.8% SL @ 0.3 ml/L or Acetamiprid 20% SP @ 0.5 g/L. ' +
        'Deploy 15 yellow sticky traps per acre to suppress vector population and rogue out severely infected plants.'
      );
    }
    if (isHindi) {
      return (
        'टमाटर में अगेती झुलसा (Early Blight) से बचाव के लिए मैंकोजेब 75% WP @ 2.5 ग्राम/लीटर या एजोक्सीस्ट्रोबिन 23% SC @ 1 मिली/लीटर का छिड़काव करें। ' +
        'पौधों के आधार पर मल्चिंग करें ताकि मिट्टी के फफूंद पत्तों पर न उछलें।'
      );
    }
    return (
      'For Tomato early blight (Alternaria solani), apply prophylactic Mancozeb 75% WP @ 2.5 g/L or Azoxystrobin 23% SC @ 1 ml/L. ' +
      'Maintain surface mulching to prevent rain-splash inoculum dispersal onto lower foliar canopy.'
    );
  }

  // 5. Potato (आलू)
  if (q.includes('potato') || q.includes('आलू') || q.includes('aloo') || q.includes('aalu')) {
    if (isHindi) {
      return (
        'आलू में पछेती झुलसा (Late Blight) की रोकथाम के लिए मौसम में नमी बढ़ते ही मैंकोजेब 75% WP @ 2.5 ग्राम/लीटर का सुरक्षात्मक छिड़काव करें। ' +
        'रोग फैलने पर साइमोक्सानिल 8% + मैंकोजेब 64% WP @ 3 ग्राम/लीटर का उपचारात्मक छिड़काव करें। मिट्टी चढ़ाते समय कंदों को खुला न छोड़ें।'
      );
    }
    return (
      'For Potato Late Blight (Phytophthora infestans), apply prophylactic Mancozeb 75% WP @ 2.5 g/L ahead of foggy/humid weather. ' +
      'For curative control, spray Cymoxanil 8% + Mancozeb 64% WP @ 3 g/L or Dimethomorph 50% WP @ 1 g/L. Ensure complete earthing up.'
    );
  }

  // 6. Cotton (कपास)
  if (q.includes('cotton') || q.includes('कपास') || q.includes('kapas')) {
    if (isHindi) {
      return (
        'कपास में गुलाबी सुंडी (Pink Bollworm) के नियंत्रण हेतु इमामेक्टिन बेंजोएट 5% SG @ 0.5 ग्राम/लीटर या प्रोफेनोफोस 50% EC @ 2 मिली/लीटर का छिड़काव करें। ' +
        'फेरोमोन ट्रैप 8 प्रति एकड़ लगाएं। फूल व गूलर अवस्था में गहरी निगरानी रखें।'
      );
    }
    return (
      'For Cotton Pink Bollworm (Pectinophora gossypiella), spray Emamectin Benzoate 5% SG @ 0.5 g/L or Profenofos 50% EC @ 2 ml/L. ' +
      'Install 8 pheromone traps per acre and inspect flowering rosettes and young bolls weekly.'
    );
  }

  // 7. Soil Health & pH (मिट्टी व उर्वरक)
  if (q.includes('soil') || q.includes('ph') || q.includes('मिट्टी') || q.includes('alkaline') || q.includes('acidic') || q.includes('npk')) {
    if (isHindi) {
      return (
        'मृदा स्वास्थ्य प्रबंधन: ' +
        '1. क्षारीय मिट्टी (pH > 7.5): जिप्सम (1-2 टन/एकड़) + जिंक सल्फेट 21% (10 किग्रा/एकड़) का प्रयोग करें और हरी खाद (ढैंचा) मिलाएं। ' +
        '2. अम्लीय मिट्टी (pH < 6.5): बुवाई से 15 दिन पूर्व बुझा चूना या डोलोमाइट (1 टन/हेक्टेयर) डालें। ' +
        '3. उर्वरक प्रयोग: मिट्टी जांच के आधार पर NPK 4:2:1 अनुपात में दें और यूरिया की आधी मात्रा ही बुवाई पर डालें।'
      );
    }
    return (
      'Soil Health & Nutrient Management: ' +
      '1. Alkaline Soil (pH > 7.5): Apply Gypsum @ 1-2 tons/acre along with Zinc Sulfate 21% @ 10 kg/acre and incorporate green manure (Dhaincha). ' +
      '2. Acidic Soil (pH < 6.5): Apply Agricultural Lime or Dolomite @ 1 ton/ha 15 days before sowing. ' +
      '3. Fertilizer Split: Use balanced NPK in a 4:2:1 ratio; apply only 1/3 to 1/2 of Nitrogen at sowing to prevent volatilization.'
    );
  }

  // 8. Weather & Spray (मौसम व स्प्रे)
  if (q.includes('weather') || q.includes('rain') || q.includes('मौसम') || q.includes('barish') || q.includes('spray') || q.includes('छिड़काव')) {
    if (isHindi) {
      return (
        'मौसम व छिड़काव दिशा-निर्देश: ' +
        'छिड़काव केवल तभी करें जब हवा की गति 15 किमी/घंटा से कम हो और अगले 24 घंटे में बारिश की संभावना 25% से कम हो। ' +
        'दोपहर की तेज धूप (35°C से अधिक) में स्प्रे करने से बचें। हमेशा मास्क व दस्ताने पहनें।'
      );
    }
    return (
      'Weather & Spray Safety Window: ' +
      'Safe spraying requires wind speeds under 15 km/h and rain probability below 25% for at least 6 hours post-application. ' +
      'Avoid midday spraying during high temperatures (>35°C). Always wear protective gloves and an N95 mask.'
    );
  }

  // 9. Mandi Prices (मंडी भाव)
  if (q.includes('market') || q.includes('price') || q.includes('mandi') || q.includes('bhav') || q.includes('मंडी') || q.includes('भाव')) {
    if (isHindi) {
      return (
        'कृषि उपज मंडी व न्यूनतम समर्थन मूल्य (MSP) स्थिति: ' +
        'भारत सरकार द्वारा निर्धारित रबी/खरीफ MSP बेंचमार्क: गेहूं ₹2,275/क्विंटल, धान ₹2,300/क्विंटल, सरसों ₹5,650/क्विंटल, चना ₹5,440/क्विंटल। ' +
        'अपनी स्थानीय APMC मंडी के लाइव दैनिक भाव जानने के लिए Mandi Market पृष्ठ देखें।'
      );
    }
    return (
      'APMC Mandi & GoI Minimum Support Price (MSP) Advisory: ' +
      'Official Government procurement benchmarks: Wheat ₹2,275/Qtl, Paddy ₹2,300/Qtl, Mustard ₹5,650/Qtl, Chickpea ₹5,440/Qtl. ' +
      'Consult the Mandi Market tab for live arrivals, modal rates, and district APMC trends.'
    );
  }

  if (isHindi) {
    return (
      'ऑफ़लाइन सलाह: ' +
      '1. सिंचाई: फसल के महत्वपूर्ण वृद्धि चरणों पर ही संतुलित सिंचाई करें। ' +
      '2. पोषण: मिट्टी परीक्षण के अनुसार NPK खाद का 4:2:1 अनुपात में विभाजित प्रयोग करें। ' +
      '3. पादप सुरक्षा: किसी भी कीट या रोग का लक्षण दिखने पर अनुशंसित रासायनिक दवा के साथ जैविक नीम अर्क का प्रयोग करें।'
    );
  }

  return (
    'Offline Advisory: ' +
    '1. Irrigation: Provide balanced irrigation aligned with crop critical growth stages. ' +
    '2. Nutrition: Apply balanced NPK fertilizers in split doses as per your soil test. ' +
    '3. Crop Protection: Upon symptom detection, apply the recommended formulation paired with organic neem-based botanicals.'
  );
}

function cleanRepetitiveSentences(text: string): string {
  const lines = text.split('\n');
  const cleaned: string[] = [];
  const seenLines = new Set<string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      cleaned.push(line);
      continue;
    }
    const normalized = trimmed.replace(/^[\d.*•\-–—)\s]+/, '').toLowerCase();
    if (normalized.length > 8) {
      if (seenLines.has(normalized)) {
        continue;
      }
      seenLines.add(normalized);
    }
    cleaned.push(line);
  }
  return cleaned.join('\n');
}

export class LocalQ4Provider
  implements AIProvider
{
  name = 'local-q4';

  tier = 'local' as const;

  isAvailable(): boolean {
    return true;
  }

  async generate(
    request: ProviderRequest,
  ): Promise<ProviderResponse> {
    const controller =
      new AbortController();

    const timeout =
      setTimeout(
        () =>
          controller.abort(),
        TIMEOUT,
      );

    const model = await resolveOllamaModel();
    const systemPrompt = request.systemPrompt;

    try {
      const response =
        await fetch(
          `${LOCAL_URL}/api/chat`,
          {
            method: 'POST',

            headers: {
              'Content-Type':
                'application/json',
            },

            signal:
              controller.signal,

            body: JSON.stringify({
              model,

              stream: false,

              messages: [
                {
                  role: 'system',

                  content:
                    systemPrompt,
                },

                ...request.messages
                  .filter(
                    (message) =>
                      message.role !==
                      'system',
                  )
                  .map(
                    (message) => ({
                      role:
                        message.role,

                      content:
                        message.content,
                    }),
                  ),
              ],

              options: {
                temperature:
                  request.temperature ??
                  0.1,
                top_p: 0.85,
                repeat_penalty: 1.2,
                repeat_last_n: 64,
                num_predict:
                  request.maxOutputTokens ??
                  768,
              },
            }),
          },
        );

      if (!response.ok) {
        throw new Error(
          `Local model HTTP ${response.status}`,
        );
      }

      const payload =
        (await response.json()) as OllamaResponse;

      const rawText =
        payload.message?.content?.trim();

      if (!rawText) {
        throw new Error(
          'Local Q4 returned an empty response.',
        );
      }

      const text = cleanRepetitiveSentences(rawText);

      return {
        text,

        provider:
          this.name,

        model,

        inputTokens:
          payload.prompt_eval_count,

        outputTokens:
          payload.eval_count,

        metadata: {
          totalDuration:
            payload.total_duration,
          ollamaModel: model,
        },
      };
    } catch (error) {
      console.warn('[AI/LocalQ4] Ollama call failed, using offline fallback:', error);
      const conversationContext = request.messages
        .map((m) => m.content)
        .join(' ');
      const fallbackText = generateLocalAgronomyFallback(conversationContext || 'farming advisory', request.language, request.farmContext);

      return {
        text: fallbackText,
        provider: this.name,
        model: `${model}-offline`,
        inputTokens: 40,
        outputTokens: 100,
        metadata: {
          offlineFallback: true,
          error: error instanceof Error ? error.message : 'Local model offline',
        },
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async generateStream(
    request: ProviderRequest,
    onToken: (token: string) => void,
    signal?: AbortSignal,
  ): Promise<ProviderResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT);
    const combinedSignal = signal || controller.signal;

    const model = await resolveOllamaModel();
    const systemPrompt = request.systemPrompt;

    try {
      const response = await fetch(`${LOCAL_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: combinedSignal,
        body: JSON.stringify({
          model,
          stream: true,
          messages: [
            { role: 'system', content: systemPrompt },
            ...request.messages
              .filter((message) => message.role !== 'system')
              .map((message) => ({ role: message.role, content: message.content })),
          ],
          options: {
            temperature: request.temperature ?? 0.1,
            top_p: 0.85,
            repeat_penalty: 1.2,
            repeat_last_n: 64,
            num_predict: request.maxOutputTokens ?? 768,
          },
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Local model HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedText = '';
      let buffer = '';
      let promptTokens = 0;
      let evalTokens = 0;
      let totalDuration = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            const chunk = parsed.message?.content || '';
            if (chunk) {
              accumulatedText += chunk;
              onToken(chunk);
            }
            if (parsed.done) {
              promptTokens = parsed.prompt_eval_count || 0;
              evalTokens = parsed.eval_count || 0;
              totalDuration = parsed.total_duration || 0;
            }
          } catch {}
        }
      }

      if (buffer.trim()) {
        try {
          const parsed = JSON.parse(buffer);
          const chunk = parsed.message?.content || '';
          if (chunk) {
            accumulatedText += chunk;
            onToken(chunk);
          }
        } catch {}
      }

      const text = accumulatedText.trim();
      if (!text) {
        throw new Error('Local Q4 stream returned empty response.');
      }

      return {
        text,
        provider: this.name,
        model,
        inputTokens: promptTokens,
        outputTokens: evalTokens,
        metadata: {
          totalDuration,
          ollamaModel: model,
          stream: true,
        },
      };
    } catch (error) {
      console.warn('[AI/LocalQ4] Streaming failed, using offline fallback:', error);
      const conversationContext = request.messages.map((m) => m.content).join(' ');
      const fallbackText = generateLocalAgronomyFallback(conversationContext || 'farming advisory', request.language, request.farmContext);
      onToken(fallbackText);

      return {
        text: fallbackText,
        provider: this.name,
        model: `${model}-offline`,
        inputTokens: 40,
        outputTokens: 100,
        metadata: {
          offlineFallback: true,
          error: error instanceof Error ? error.message : 'Local model offline',
        },
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const localQ4Provider =
  new LocalQ4Provider();