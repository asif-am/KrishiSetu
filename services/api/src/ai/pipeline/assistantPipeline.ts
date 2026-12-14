import type {
  AssistantRequest,
  AssistantResponse,
  RagSource,
  SupportedLanguage,
} from '../types.js';

import { detectLanguage } from '../multilingual/index.js';
import { classifyIntent } from '../intent/index.js';
import { getFarmContext } from '../context/index.js';
import { evaluateSafety } from '../safety/index.js';
import { selectModel } from '../router/index.js';
import { retrieveKnowledge, formatRagContext } from '../rag/index.js';
import { analyzeCropImage, formatVisionContext } from '../vision/index.js';
import { executeModel, executeModelStream } from '../providers/index.js';
import { finalizeAnswer } from '../response/index.js';
import { distillationStore } from '../distillation/distillationStore.js';
import { executeFarmActionFromMessage, type FarmActionResult } from '../actions/actionExecutor.js';
import { logAiRequest, recordActionExecution, recordActionProposal, recordRequest, recordSafetyBlock, recordStageTimings, type StageTimings } from '../observability.js';
import { fetchOpenMeteoWeather } from '../../services/weatherService.js';
import { db } from '../../services/store.js';

const INDIC_CROP_TO_ENGLISH: Record<string, string> = {
  wheat: 'wheat', gehu: 'wheat', gehun: 'wheat', 'गेंहू': 'wheat', 'गेहूं': 'wheat',
  rice: 'rice', paddy: 'rice', dhan: 'rice', chawal: 'rice', 'धान': 'rice', 'चावल': 'rice',
  mustard: 'mustard', sarso: 'mustard', sarson: 'mustard', 'सरसों': 'mustard',
  cotton: 'cotton', kapas: 'cotton', 'कपास': 'cotton',
  sugarcane: 'sugarcane', ganna: 'sugarcane', 'गन्ना': 'sugarcane',
  potato: 'potato', aalu: 'potato', aloo: 'potato', 'आलू': 'potato',
  tomato: 'tomato', tamatar: 'tomato', 'टमाटर': 'tomato',
  maize: 'maize', makka: 'maize', 'मक्का': 'maize',
  chickpea: 'chickpea', chana: 'chickpea', 'चना': 'chickpea',
  onion: 'onion', pyaz: 'onion', 'प्याज': 'onion',
  cucumber: 'cucumber', kheera: 'cucumber', 'खीरा': 'cucumber',
  brinjal: 'brinjal', baingan: 'brinjal', 'बैंगन': 'brinjal',
  okra: 'okra', bhindi: 'okra', 'भिंडी': 'okra',
};

function detectCropInMessage(message: string): string | undefined {
  const lower = message.toLowerCase();
  for (const [indic, english] of Object.entries(INDIC_CROP_TO_ENGLISH)) {
    if (lower.includes(indic)) return english;
  }
  return undefined;
}

const weatherMemCache = new Map<string, { data: any; expiresAt: number }>();

async function getCachedOrFetchWeather(lat: number, lon: number, lang: string) {
  const key = `${lat.toFixed(2)}_${lon.toFixed(2)}_${lang}`;
  const now = Date.now();
  const cached = weatherMemCache.get(key);
  if (cached && cached.expiresAt > now) return cached.data;
  try {
    const data = await fetchOpenMeteoWeather(lat, lon, lang);
    weatherMemCache.set(key, { data, expiresAt: now + 10 * 60 * 1000 });
    return data;
  } catch (err) {
    if (cached) return cached.data;
    throw err;
  }
}

async function buildUnifiedFarmContext(
  request: AssistantRequest,
  dbFarmContext: any,
  language: SupportedLanguage,
  needsWeather: boolean,
) {
  // Phase 0 trust rule: farm facts come from the database only.
  // Client-supplied farmContext is ignored here. It was trusted before,
  // so any client could invent soil, location or price values.
  const hasDbFarm = Boolean(dbFarmContext?.farm);
  const farm = hasDbFarm ? dbFarmContext.farm : null;
  const allCrops: any[] = Array.isArray(dbFarmContext.crops) ? dbFarmContext.crops : [];
  // The farmer can pick one crop on screen. Put that crop first and keep it
  // as the focus, so advice is about the crop the farmer meant.
  const focusCrop = request.cropId
    ? allCrops.find((c: any) => String(c.id) === String(request.cropId)) || null
    : null;
  const crops = focusCrop ? [focusCrop, ...allCrops.filter((c: any) => c !== focusCrop)] : allCrops;
  const soilTests = Array.isArray(dbFarmContext.soilTests) ? dbFarmContext.soilTests : [];
  const fields = Array.isArray(dbFarmContext.fields) ? dbFarmContext.fields : [];
  const activities = Array.isArray(dbFarmContext.activities) ? dbFarmContext.activities : [];
  const openRecommendations = Array.isArray(dbFarmContext.openRecommendations) ? dbFarmContext.openRecommendations : [];

  let weather: any = null;
  let weatherMs = 0;
  const tWeather = Date.now();
  if (needsWeather && farm) {
    const farmLat = Number(farm.latitude);
    const farmLon = Number(farm.longitude);
    if (Number.isFinite(farmLat) && Number.isFinite(farmLon)) {
      try {
        weather = await getCachedOrFetchWeather(farmLat, farmLon, language);
      } catch (weatherErr) {
        console.warn('[Pipeline] Live weather resolution fallback:', weatherErr);
      }
    }
    // No saved coordinates -> no weather line. The old Delhi default is gone.
  }

  weatherMs = Date.now() - tWeather;
  return {
    __weatherMs: weatherMs,
    farmer: hasDbFarm
      ? {
          name: farm.ownerName || farm.name,
          village: farm.village,
          district: farm.district,
          state: farm.state,
        }
      : undefined,
    farm,
    fields,
    crops,
    focusCrop,
    soilTests,
    activities,
    openRecommendations,
    weather,
    mandiPrices: [] as any[],
  };
}

function locationAnswerFromContext(context: any, language: SupportedLanguage): string {
  const isHindi = language === 'hi';
  const farm = context?.farm || {};
  const parts = [farm.village, farm.district, farm.state].filter(
    (v: any) => typeof v === 'string' && v.trim().length > 0 && v !== 'Not Specified',
  );
  const lat = Number(farm.latitude);
  const lon = Number(farm.longitude);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
  if (parts.length > 0) {
    return isHindi
      ? `आपका खेत ${parts.join(', ')} में दर्ज है। ${hasCoords ? `स्थान निर्देशांक: ${lat.toFixed(4)}°, ${lon.toFixed(4)}°। ` : ''}मैं केवल आपके प्रोफ़ाइल में सुरक्षित स्थान बता सकता हूँ; लाइव GPS स्थान मैं नहीं देख सकता।`
      : `Your saved farm location is ${parts.join(', ')}. ${hasCoords ? `Coordinates: ${lat.toFixed(4)}°, ${lon.toFixed(4)}°. ` : ''}I can only use the location saved in your profile. I cannot see your live GPS position.`;
  }
  return isHindi
    ? 'आपके प्रोफ़ाइल में अभी कोई खेत स्थान दर्ज नहीं है। कृपया मेरा खेत पृष्ठ पर अपना खेत जोड़ें और सही पिन लगाएं।'
    : 'You have not added a farm location yet. Please add your farm on the My Farm page and set the exact pin.';
}

function farmContextToPrompt(
  context: any,
  intent: string = 'general_question',
  hasHistory: boolean = false,
  language: SupportedLanguage = 'en',
  isLocal: boolean = false,
): string {
  const isHindi = language === 'hi';
  const farm = context.farm || null;
  const farmer = context.farmer || null;
  const crops = Array.isArray(context.crops) ? context.crops : [];
  const soilTests = Array.isArray(context.soilTests) ? context.soilTests : [];
  const weather = context.weather || null;
  const mandiPrices = Array.isArray(context.mandiPrices) ? context.mandiPrices : [];

  const hasFarmData = Boolean(farm || farmer?.name || crops.length > 0 || soilTests.length > 0);
  if (intent === 'general_question' && !hasHistory && !hasFarmData) {
    return '';
  }

  const lines: string[] = [];

  // 1. Farmer & Holding Profile
  const rawFarmerName = farmer?.name || farm?.ownerName || farm?.name || '';
  const farmerName = rawFarmerName.replace(/['’]s Farm$/i, '') || 'Farmer';
  const locationParts = [farm?.village || farmer?.village, farm?.district || farmer?.district, farm?.state || farmer?.state].filter(Boolean);
  // Missing values stay missing. The model is told to say "not provided"
  // instead of guessing a location, soil type or farm size.
  const notProvided = isHindi ? 'दिया नहीं गया' : 'not provided';
  const locationStr = locationParts.length > 0 ? locationParts.join(', ') : notProvided;
  const acreage = farm?.totalAreaAcres || farm?.landAreaAcres || farmer?.landAreaAcres || notProvided;
  const soilType = farm?.soilType || farmer?.soilType || notProvided;
  const irrigation = farm?.irrigationSource || farmer?.irrigationSource || farm?.irrigationType || notProvided;

  lines.push(isHindi
    ? `- किसान व जोत: ${farmerName} | स्थान: ${locationStr} | रकबा: ${acreage} एकड़ | मिट्टी: ${soilType} | सिंचाई: ${irrigation}`
    : `- Farmer & Holding: ${farmerName} | Location: ${locationStr} | Area: ${acreage} Acres | Soil: ${soilType} | Irrigation: ${irrigation}`);

  // 2. Active Crops. Age comes from the saved planting date only.
  // No growth stage is invented from the date. The model is told to
  // estimate the stage from age and to say when it is not sure.
  if (crops.length > 0) {
    const cropDesc = crops.map((c: any) => {
      const name = c.name || '';
      const parts: string[] = [];
      if (name) parts.push(name);
      if (c.variety) parts.push(isHindi ? `किस्म: ${c.variety}` : `Variety: ${c.variety}`);
      if (c.stage) parts.push(isHindi ? `अवस्था (दर्ज): ${c.stage}` : `Stage (saved): ${c.stage}`);
      const pd = c.plantingDate ? Date.parse(c.plantingDate) : NaN;
      if (Number.isFinite(pd)) {
        const age = Math.floor((Date.now() - pd) / 86_400_000);
        if (age >= 0) parts.push(isHindi ? `बुवाई से ${age} दिन` : `${age} days after sowing`);
      }
      if (c.expectedHarvestDate) parts.push(isHindi ? `अपेक्षित कटाई: ${c.expectedHarvestDate}` : `Expected harvest: ${c.expectedHarvestDate}`);
      if (Number(c.areaAcres) > 0) parts.push(isHindi ? `रकबा: ${c.areaAcres} एकड़` : `Area: ${c.areaAcres} acres`);
      return parts.filter(Boolean).join(' - ');
    }).join(' | ');
    lines.push(isHindi ? `- सक्रिय फसलें: ${cropDesc}` : `- Active Crops: ${cropDesc}`);
  }

  // 2b. The crop the farmer selected on the screen. It is a strong signal:
  // personalise the answer for this crop unless the question names another.
  const focus = context.focusCrop;
  if (focus && focus.name) {
    const focusBits = [focus.name];
    if (focus.variety) focusBits.push(isHindi ? `किस्म: ${focus.variety}` : `Variety: ${focus.variety}`);
    if (focus.stage) focusBits.push(isHindi ? `अवस्था: ${focus.stage}` : `Stage: ${focus.stage}`);
    const focusPd = focus.plantingDate ? Date.parse(focus.plantingDate) : NaN;
    if (Number.isFinite(focusPd)) {
      const age = Math.floor((Date.now() - focusPd) / 86_400_000);
      if (age >= 0) focusBits.push(isHindi ? `बुवाई से ${age} दिन` : `${age} days after sowing`);
    }
    const area = Number(focus.areaAcres);
    if (area > 0) focusBits.push(isHindi ? `रकबा: ${area} एकड़` : `Area: ${area} acres`);
    const totalArea = Number(farm?.totalAreaAcres);
    if (area > 0 && totalArea > 0) {
      focusBits.push(isHindi ? `कुल खेत का ${totalArea} एकड़` : `of ${totalArea} acres in the farm`);
    }
    lines.push(
      isHindi
        ? `- चुनी हुई फसल: ${focusBits.join(' - ')} | किसान इसी फसल के लिए सलाह चाहता है। जवाब इसी फसल के लिए दें, जब तक सवाल में दूसरी फसल का नाम न हो।`
        : `- Selected crop: ${focusBits.join(' - ')} | The farmer picked this crop. Answer for this crop, unless the question names a different crop.`,
    );
  }

  // 3. Soil Health Card (Gated: only relevant for fertilizer, soil health, and crop management)
  const isSoilRelevant = ['fertilizer', 'soil', 'crop_advice'].includes(intent);
  if (isSoilRelevant && soilTests.length > 0) {
    // Only real test values are shown. Invented defaults were removed:
    // a missing value is simply left out of the line.
    const s = soilTests.find((t: any) => t && (t.ph !== undefined || t.n !== undefined || t.p !== undefined || t.k !== undefined)) || soilTests[0];
    const numOrNull = (v: any) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
    const seg = (labelEn: string, labelHi: string, value: number | null, rating: string | null) =>
      value === null ? null : `${isHindi ? labelHi : labelEn} ${value}${rating ? ` (${rating})` : ''}`;
    const pH = numOrNull(s.ph);
    const nV = numOrNull(s.n);
    const pV = numOrNull(s.p);
    const kV = numOrNull(s.k);
    const ocV = numOrNull(s.organicCarbon);
    const rate = (v: number | null, lo: number, hi: number, loLabel: string, hiLabel: string, midLabel: string) =>
      v === null ? null : v < lo ? loLabel : v > hi ? hiLabel : midLabel;
    const parts = [
      seg('pH', 'pH', pH, pH === null ? null : pH < 6.5 ? (isHindi ? 'अम्लीय' : 'Acidic') : pH > 7.5 ? (isHindi ? 'क्षारीय' : 'Alkaline') : (isHindi ? 'सामान्य/उदासीन' : 'Neutral/Optimal')),
      seg('Nitrogen (N) kg/ha:', 'नाइट्रोजन (N) kg/ha:', nV, rate(nV, 280, 560, isHindi ? 'कम/न्यून' : 'Low/Deficient', isHindi ? 'अधिक' : 'High', isHindi ? 'मध्यम' : 'Medium')),
      seg('Phosphorus (P) kg/ha:', 'फास्फोरस (P) kg/ha:', pV, rate(pV, 11, 25, isHindi ? 'कम' : 'Low', isHindi ? 'अधिक' : 'High', isHindi ? 'मध्यम' : 'Medium')),
      seg('Potassium (K) kg/ha:', 'पोटाश (K) kg/ha:', kV, rate(kV, 140, 280, isHindi ? 'कम' : 'Low', isHindi ? 'अधिक' : 'High', isHindi ? 'मध्यम' : 'Medium')),
      seg('Organic Carbon (OC)%:', 'जैविक कार्बन %:', ocV, rate(ocV, 0.5, 0.75, isHindi ? 'कम' : 'Low', isHindi ? 'अच्छा' : 'High', isHindi ? 'मध्यम' : 'Medium')),
    ].filter(Boolean);
    if (parts.length > 0) {
      lines.push(isHindi ? `- मृदा स्वास्थ्य कार्ड: ${parts.join(', ')}` : `- Soil Health Card: ${parts.join(', ')}`);
    }
  }

  // 4. Weather (Gated: only relevant for weather, spray decisions, disease risks, and irrigation)
  const isWeatherRelevant = ['weather', 'spray_decision', 'irrigation', 'pest_alert', 'disease_detection', 'crop_advice'].includes(intent);
  if (isWeatherRelevant && weather) {
    const cur = weather.current || weather;
    const temp = cur.temp ?? cur.temperature;
    const humidity = cur.humidity ?? cur.relativeHumidity;
    const rainProb = cur.rainProb ?? cur.rainProbability ?? cur.rainMm ?? 0;
    const condition = cur.condition ?? 'Fair';
    const windSpeed = cur.windSpeed ?? cur.wind_speed_10m ?? 8;
    const daily = Array.isArray(weather.daily) ? weather.daily : [];
    const tomorrow = daily.length > 1 ? daily[1] : null;
    const spraySafe = Number(rainProb) < 25 && Number(windSpeed) < 15;

    const weatherBits = [
      temp !== undefined && temp !== null ? (isHindi ? `आज ${temp}°C` : `Today ${temp}°C`) : null,
      condition,
      humidity !== undefined && humidity !== null ? (isHindi ? `नमी ${humidity}%` : `Humidity ${humidity}%`) : null,
      `${isHindi ? 'बारिश' : 'Rain'} ${rainProb}%`,
      `${isHindi ? 'हवा' : 'Wind'} ${windSpeed} km/h`,
    ].filter(Boolean).join(', ');
    let wStr = isHindi ? `- मौसम व स्प्रे: ${weatherBits}` : `- Weather & Spray: ${weatherBits}`;
    if (tomorrow && tomorrow.tempMax !== undefined && tomorrow.rainProb !== undefined) {
      wStr += isHindi
        ? ` | कल: अधिकतम ${tomorrow.tempMax}°C, न्यूनतम ${tomorrow.tempMin}°C, बारिश ${tomorrow.rainProb}%`
        : ` | Tomorrow: High ${tomorrow.tempMax}°C, Low ${tomorrow.tempMin}°C, Rain ${tomorrow.rainProb}%`;
    }
    wStr += isHindi
      ? ` | स्प्रे विंडो: ${spraySafe ? 'छिड़काव के लिए सुरक्षित' : 'छिड़काव न करें (असुरक्षित)'}`
      : ` | Spray Window: ${spraySafe ? 'SAFE' : 'UNSAFE'}`;
    lines.push(wStr);
  }

  // 5. Recent activity + open recommendations (gated: only farming decisions).
  // Only saved records are shown. The model must not invent a fertilizer,
  // spray, or irrigation record that is not written here.
  const isActivityRelevant = ['irrigation', 'fertilizer_advice', 'crop_advice', 'pest_control', 'disease_detection'].includes(intent);
  if (isActivityRelevant) {
    const acts = (Array.isArray(context.activities) ? context.activities : []).slice(0, 6);
    if (acts.length > 0) {
      const actDesc = acts.map((a: any) => {
        const bits: string[] = [];
        if (a.type) bits.push(String(a.type));
        if (a.occurredOn) bits.push(String(a.occurredOn));
        if (a.quantity !== undefined && a.quantity !== null) bits.push(`${a.quantity}${a.unit ? ` ${a.unit}` : ''}`);
        if (a.notes) bits.push(String(a.notes));
        return bits.join(' - ');
      }).filter(Boolean).join(' | ');
      if (actDesc) lines.push(isHindi ? `- हालिया खेत गतिविधि (दर्ज): ${actDesc}` : `- Recent farm activity (saved): ${actDesc}`);
    }
    const recs = (Array.isArray(context.openRecommendations) ? context.openRecommendations : []).slice(0, 5);
    if (recs.length > 0) {
      const recDesc = recs.map((r: any) => {
        const bits: string[] = [];
        if (r.source) bits.push(String(r.source));
        if (r.summary) bits.push(String(r.summary));
        return bits.join(' - ');
      }).filter(Boolean).join(' | ');
      if (recDesc) lines.push(isHindi ? `- लंबित पूर्व सलाह (खुली): ${recDesc}` : `- Open earlier recommendations: ${recDesc}`);
    }
  }

  // 5b. Saved crop scans. Always shown, because a past disease on the
  // picked crop is a real fact, even for a general question.
  const allActs = Array.isArray(context.activities) ? context.activities : [];
  const scanActs = allActs
    .filter((a: any) => String(a.notes || '').startsWith('Scan:'))
    .filter((a: any) => !context.focusCrop?.id || String(a.cropId) === String(context.focusCrop.id))
    .slice(0, 2);
  if (scanActs.length > 0) {
    const scanDesc = scanActs
      .map((a: any) => `${a.occurredOn || ''} ${String(a.notes).replace(/^Scan:\s*/, '')}`.trim())
      .join(' | ');
    lines.push(isHindi ? `- पिछली फसल जाँच (दर्ज): ${scanDesc}` : `- Past crop scans (saved): ${scanDesc}`);
  }

  // 6. Mandi Rates
  if (intent === 'market_price' && mandiPrices.length > 0) {
    const mandiInfo = mandiPrices.slice(0, 3).map((r: any) => `${r.commodity || r.crop}: ₹${r.modalPrice ?? r.price}/Qtl`).join(' | ');
    lines.push(isHindi ? `- मंडी भाव: ${mandiInfo}` : `- Mandi Rates: ${mandiInfo}`);
  }

  if (isLocal) {
    return lines.join('\n').trim();
  }
  const header = isHindi ? '[किसान व खेत का विवरण]' : '[FARM & FIELD DOSSIER]';
  return `${header}\n${lines.join('\n')}`.trim();
}

function buildSystemPrompt(
  language: SupportedLanguage,
  intent: string = 'general_question',
  hasHistory: boolean = false,
  isLocal: boolean = false,
): string {
  // One shared template. Only the mode block and the language line change.
  // This keeps the safety and "do not invent farm facts" rules in one place.
  const isHindi = language === 'hi';

  if (isLocal) {
    return isHindi
      ? 'आप Farm AI हैं, भारतीय किसानों के मुख्य कृषि वैज्ञानिक। किसान के प्रश्न का सीधा, व्यावहारिक व स्वाभाविक उत्तर हिंदी या हिंग्लिश में दें। रासायनिक दवा के नाम, सटीक खुराक (उदा. 1 मिली/लीटर) और जैविक विकल्प अवश्य बताएं। सुरक्षा नियमों का पालन करें; सही खुराक लेबल पर लिखी मात्रा से अधिक न बताएं।'
      : 'You are Farm AI, an expert agronomist for Indian farmers. Answer directly, concisely, and practically with exact dosages and precautions. Speak in the farmer language (English or Hinglish). Follow label doses; never suggest an unsafe chemical mix.';
  }

  const languageLine = isHindi
    ? 'महत्वपूर्ण भाषा नियम: उत्तर केवल हिंदी (देवनागरी लिपि) में दें। अंग्रेजी या लैटिन लिपि का प्रयोग न करें।'
    : 'CRITICAL LANGUAGE: Respond strictly and only in clear, natural English. Do not use Hindi words or Devanagari script.';

  const modeBlock = hasHistory
    ? (isHindi
      ? [
        'सतत बातचीत निर्देश:',
        '- दोबारा अपना परिचय न दें और अपनी सेवाओं की सूची न दोहराएं।',
        '- [किसान व खेत का विवरण] हेडर या रॉ बुलेट पॉइंट्स को उत्तर में न दोहराएं; सीधे किसान से बात करें।',
        '- मौसम पूछा जाए तो दिए गए डेटा से आज/कल का तापमान, बारिश और छिड़काव की स्थिति पूर्ण वाक्यों में बताएं।',
      ].join('\n')
      : [
        'CONTINUOUS CONVERSATION:',
        '- Do not re-introduce yourself and do not repeat your capabilities.',
        '- Do not echo the [FARM & FIELD DOSSIER] header or raw bullets; talk directly to the farmer.',
        '- If asked about weather, state today/tomorrow temperature, rain, and spray safety from the given data in complete sentences.',
      ].join('\n'))
    : intent === 'general_question'
      ? (isHindi
        ? [
          'निर्देश:',
          '- अभिवादन या "आप क्या कर सकते हैं" पर Farm AI के रूप में परिचय दें और 5 मुख्य सेवाओं (रोग पहचान, मृदा व खाद, मौसम व स्प्रे, मंडी भाव, खेत प्रबंधन) का संक्षेप में उल्लेख करें।',
          '- खेत, फसल या आज के काम पर पूछा जाए तो दिए गए खेत विवरण से सीधा मार्गदर्शन दें।',
          '- [किसान व खेत का विवरण] हेडर को उत्तर में न दोहराएं; स्पष्ट अगला कदम बताएं।',
        ].join('\n')
        : [
          'INSTRUCTIONS:',
          '- For a greeting or "what can you do", introduce yourself as Farm AI and briefly list core services (Crop Scanner, Soil & Fertilizer, Weather, Mandi Rates, Farm Tracking).',
          '- For farm/crop/today questions, answer directly from the farm details given.',
          '- Do not echo the [FARM & FIELD DOSSIER] header or raw bullets; finish with a clear next step.',
        ].join('\n'))
      : (isHindi
        ? [
          'कृषि दिशा-निर्देश:',
          '1. व्यावहारिक कदम पहले: स्पष्ट, क्रमांकित कदम दें।',
          '2. खेत विवरण से जुड़ाव: दिए गए वास्तविक मान (pH, NPK, जैविक कार्बन, फसल अवस्था, मौसम) पर सलाह दें। फसल की आयु से अवस्था का अनुमान लगाएं; यदि निश्चित नहीं हैं तो कहें कि जानकारी कम है। काल्पनिक अनुमान न लगाएं।',
          '3. [किसान व खेत का विवरण] हेडर या रॉ बुलेट उत्तर में न दोहराएं।',
          '4. सटीक खुराक: दवा का नाम, फॉर्मूलेशन और प्रति लीटर/प्रति एकड़ मात्रा लेबल के अनुसार बताएं।',
          '5. जैविक विकल्प: रासायनिक दवा के साथ जैविक विकल्प (जैसे नीम तेल, ट्राइकोडर्मा) भी दें।',
          '6. मौसम व छिड़काव: बारिश या तेज हवा में छिड़काव टालने की सलाह दें।',
          'अंत में लिखें: मेरी सलाह: [मुख्य व्यावहारिक सलाह व खुराक]',
        ].join('\n')
        : [
          'AGRONOMIC PRINCIPLES:',
          '1. Practical steps first: clear numbered actions before background.',
          '2. Ground in the farm dossier: use only the real values given (pH, NPK, OC, crop stage, weather). Estimate the crop stage from days after sowing when no stage is saved; say when you are not sure. Never use hypothetical conditionals when real values exist.',
          '3. Do not echo the [FARM & FIELD DOSSIER] header or raw bullets.',
          '4. Exact dosages: active ingredient, % formulation, and dose per litre/acre as on the label.',
          '5. Biological alternative: offer a neem/Trichoderma option beside any chemical option.',
          '6. Weather & spray: cross-check rain and wind before recommending a spray window.',
          'End with: Agronomist Advice: [key practical recommendation and dosage]',
        ].join('\n'));

  const sharedRules = isHindi
    ? [
      'सुरक्षा नियम:',
      '- खतरनाक रासायनिक मिश्रण की सलाह न दें।',
      '- छिड़काव में मास्क व दस्ताने (PPE) और सुरक्षा प्रतीक्षा अवधि (PHI) का पालन कराएं।',
      '- कोई मान "दिया नहीं गया" लिखा हो तो उसे बनाया हुआ मान न बताएं; किसान से पूछें या सामान्य सलाह दें। स्थान, मिट्टी, रकबा या मिट्टी-जांच का मान कभी न बनाएं।',
    ].join('\n')
    : [
      'SAFETY RULES:',
      '- Never invent unsafe chemical combinations.',
      '- Require PPE (mask, gloves) and the label PHI (pre-harvest interval).',
      '- When a value says "not provided", say it is not provided and ask the farmer, or give general advice. Never invent a location, soil type, farm size, or soil-test number.',
    ].join('\n');

  const identity = isHindi
    ? 'आप Farm AI हैं, भारतीय किसानों के मुख्य कृषि वैज्ञानिक।'
    : 'You are Farm AI, an expert agronomist for Indian farmers.';

  return [identity, languageLine, modeBlock, sharedRules].join('\n\n').trim();
}

const INTENT_ACTIONS: Record<string, Array<{ type: string; label: string }>> = {
  weather: [{ type: 'open_weather', label: 'View weather' }],
  market_price: [{ type: 'open_market', label: 'View market prices' }],
  soil_analysis: [{ type: 'open_soil', label: 'View soil health' }],
  disease_detection: [{ type: 'open_scanner', label: 'Open crop scanner' }],
  crop_advice: [{ type: 'open_crops', label: 'View crops' }],
};

function createActions(intent: string) {
  return INTENT_ACTIONS[intent] || [];
}

/* ========================================================
   UNIFIED PIPELINE STAGES
   ======================================================== */
interface PipelinePreparedContext {
  hasHistory: boolean;
  detected: ReturnType<typeof detectLanguage>;
  language: SupportedLanguage;
  intent: ReturnType<typeof classifyIntent>;
  farmContext: any;
  sources: RagSource[];
  vision: any;
  safety: ReturnType<typeof evaluateSafety>;
  selection: ReturnType<typeof selectModel>;
  effectiveSources: RagSource[];
  userPrompt: string;
  effectiveConversation: any[];
  timings: StageTimings;
  /** True when the farmer needs crop timing but no crop is known. */
  cropMissing: boolean;
  /** Crop name for display when known. */
  knownCrop?: string;
  /** Crops found in the saved farm profile. */
  profileCrops: string[];
}

const CROP_TIMING_INTENTS = ['irrigation', 'fertilizer_advice', 'crop_advice'];

function displayCropName(en: string, language: SupportedLanguage): string {
  if (language === 'hi') {
    const hi: Record<string, string> = {
      wheat: 'गेहूं', rice: 'धान', mustard: 'सरसों', cotton: 'कपास',
      sugarcane: 'गन्ना', potato: 'आलू', tomato: 'टमाटर', maize: 'मक्का',
      chickpea: 'चना', onion: 'प्याज', cucumber: 'खीरा', brinjal: 'बैंगन', okra: 'भिंडी',
    };
    if (hi[en]) return hi[en];
  }
  return en.charAt(0).toUpperCase() + en.slice(1);
}

function cropAskAnswer(language: SupportedLanguage, profileCrops: string[], sources: RagSource[]): string {
  const isHindi = language === 'hi';
  const sourceCrop = sources[0]?.crop?.trim() ? displayCropName(sources[0].crop!.trim().toLowerCase(), language) : '';
  const cropList = sourceCrop ? ` ${sourceCrop}` : ' wheat';
  if (isHindi) {
    const hasProfile = profileCrops.length > 0;
    const head = hasProfile
      ? `आपके प्रोफ़ाइल में फसलें दर्ज हैं (${profileCrops.join(', ')})। आप किस फसल के लिए सिंचाई का समय पूछ रहे हैं? सही फसल बताएं तो मैं उसी के लिए सही समय दूंगा।`
      : 'आपने कोई फसल नहीं बताई है। सिंचाई का सही समय फसल पर निर्भर करता है, इसलिए मैं अंदाज़ा नहीं लगाऊंगा। कृपया फसल का नाम बताएं (जैसे गेहूं, धान, सरसों)।';
    const example = `उदाहरण के लिए,${cropList} के लिए मिले मार्गदर्शक समय ये हैं — ये आपकी फसल के लिए नहीं हैं: CRI 20-25 दिन (बुवाई के बाद), कल्ले 40-45 दिन, गांठ 60-65 दिन, फूल 80-85 दिन, दाना भरते समय 100-105 दिन। अपनी फसल बताएं, मैं उसी के लिए सही समय दूंगा।`;
    return `${head}\n\n${example}`;
  }
  const hasProfile = profileCrops.length > 0;
  const head = hasProfile
    ? `You have crops in your profile (${profileCrops.join(', ')}). Which crop do you mean? Tell me the crop and I will give timings for that crop.`
    : 'You did not name a crop. Irrigation timing depends on the crop, so I will not guess. Please tell me the crop name (for example wheat, rice, or mustard).';
  const example = `As an example only, the guide I found is for${cropList}. Its timings are not your answer: CRI at 20-25 days after sowing, tillering 40-45, jointing 60-65, flowering 80-85, grain filling 100-105 days. Tell me your crop and I will give the right timings.`;
  return `${head}\n\n${example}`;
}

async function preparePipelineContext(request: AssistantRequest): Promise<PipelinePreparedContext> {
  const startedAt = Date.now();
  const timings: StageTimings = { dbContextMs: 0, weatherMs: 0, ragMs: 0, visionMs: 0, modelMs: 0, totalMs: 0 };
  const hasHistory = Array.isArray(request.conversation) && request.conversation.length > 0;
  const isDevanagari = /[\u0900-\u097F]/.test(request.message);
  const detected = detectLanguage(request.message, request.language);
  const language: SupportedLanguage = isDevanagari ? 'hi' : detected.language;

  const intent = classifyIntent(request.message, request.conversation);
  if (request.image) {
    intent.requiresVision = true;
    if (intent.intent === 'general_question') intent.intent = 'disease_detection';
  }
  recordRequest(intent.intent);

  const tDb = Date.now();
  const dbFarmContext = await getFarmContext(request.farmId, request.fieldId, request.ownerId);
  timings.dbContextMs = Date.now() - tDb;

  const needsWeather = ['weather', 'spray_decision', 'irrigation', 'disease_detection', 'crop_advice'].includes(intent.intent);
  const farmForRag = (dbFarmContext as any).farm as Record<string, unknown> | null;
  const firstCrop = (dbFarmContext as any).crops?.[0] as Record<string, unknown> | undefined;
  const detectedCrop = detectCropInMessage(request.message);
  const targetCrop = detectedCrop || (typeof firstCrop?.name === 'string' ? firstCrop.name : undefined);
  const profileCropNames = (((dbFarmContext as any).crops ?? []) as any[])
    .map((c) => (typeof c?.name === 'string' ? c.name.trim() : ''))
    .filter(Boolean) as string[];
  const allText = [request.message, ...(request.conversation ?? []).map((m) => m.content)]
    .join(' ')
    .toLowerCase();
  const cropInHistory = [...Object.keys(INDIC_CROP_TO_ENGLISH)].some((k) => allText.includes(k.toLowerCase()));
  const cropMissing =
    CROP_TIMING_INTENTS.includes(intent.intent) &&
    !detectedCrop &&
    profileCropNames.length === 0 &&
    !cropInHistory;

  // Database context is ready. Weather, guide lookup and image reading now
  // run together instead of one after another.
  const tParallel = Date.now();
  const [farmContext, sources, vision] = await Promise.all([
    buildUnifiedFarmContext(request, dbFarmContext, language, needsWeather),
    intent.requiresRag
      ? retrieveKnowledge({
          query: request.message,
          intent: intent.intent,
          language,
          state: typeof farmForRag?.state === 'string' ? farmForRag.state : undefined,
          crop: targetCrop,
          limit: 5,
        }).then((rows) => {
          timings.ragMs = Date.now() - tParallel;
          return rows;
        }).catch((err) => {
          console.warn('[Pipeline] RAG failed:', err);
          timings.ragMs = Date.now() - tParallel;
          return [] as RagSource[];
        })
      : Promise.resolve([] as RagSource[]),
    request.image
      ? analyzeCropImage(request.image, { query: request.message, cropHint: (dbFarmContext as any).crops?.[0]?.name })
          .then((result) => {
            timings.visionMs = Date.now() - tParallel;
            return result;
          })
          .catch((err) => {
            console.warn('[Pipeline] Vision failed:', err);
            timings.visionMs = Date.now() - tParallel;
            return undefined;
          })
      : Promise.resolve(undefined),
  ]);
  timings.weatherMs = Number((farmContext as any).__weatherMs ?? 0) || 0;
  delete (farmContext as any).__weatherMs;

  const safety = evaluateSafety(request.message, intent.intent);

  const selection = request.preferredModel
    ? { tier: request.preferredModel, reason: 'Model tier explicitly requested.' }
    : selectModel({
        intent: intent.intent,
        requiresVision: intent.requiresVision,
        requiresFarmData: intent.requiresFarmData,
        requiresRag: intent.requiresRag,
        messageLength: request.message.length,
      });

  const effectiveSources = selection.tier === 'local' ? sources.slice(0, 2) : sources;

  const cropLabel = cropMissing
    ? (language === 'hi'
        ? 'ध्यान दें: किसान ने फसल का नाम नहीं बताया है और प्रोफ़ाइल में भी कोई फसल दर्ज नहीं है।'
        : 'Note: the farmer did not name a crop and no crop is saved in the profile.')
    : null;

  const userPrompt = [
    farmContextToPrompt(farmContext, intent.intent, hasHistory, language, selection.tier === 'local'),
    formatRagContext(effectiveSources, selection.tier === 'local'),
    formatVisionContext(vision),
    cropLabel,
    `FARMER QUESTION\n===============\n\n${request.message}`.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');

  const effectiveConversation = (request.conversation ?? []).slice(-4);

  return {
    hasHistory,
    detected,
    language,
    intent,
    farmContext,
    sources: effectiveSources,
    vision,
    safety,
    selection,
    effectiveSources,
    userPrompt,
    effectiveConversation,
    timings,
    cropMissing,
    knownCrop: targetCrop ? displayCropName(targetCrop, language) : undefined,
    profileCrops: profileCropNames,
  };
}

function getSafetyBlockResponse(
  ctx: PipelinePreparedContext,
): AssistantResponse {
  const isHindi = ctx.language === 'hi';
  const safetyMsg = isHindi
    ? '⚠️ सुरक्षा चेतावनी: खतरनाक रसायनों या असुरक्षित कीटनाशक मिश्रण के जोखिम के कारण यह अनुरोध रोका गया है। कृपया स्थानीय कृषि विशेषज्ञ से सलाह लें।'
    : '⚠️ Safety Warning: This request was blocked due to dangerous chemical hazard or prohibited pesticide mixing. Please consult your local agriculture expert.';

  return {
    answer: safetyMsg,
    language: ctx.language,
    intent: ctx.intent.intent,
    intentConfidence: ctx.intent.confidence,
    model: { tier: 'local', reason: 'Request blocked by safety engine.' },
    provider: 'safety-engine',
    safety: ctx.safety,
    sources: ctx.sources,
    vision: ctx.vision,
    actions: [],
  };
}

async function finalizePipelineResponse(
  request: AssistantRequest,
  ctx: PipelinePreparedContext,
  generated: { text: string; provider: string; model: string; inputTokens?: number; outputTokens?: number; metadata?: any },
  onToken?: (token: string) => void,
): Promise<AssistantResponse> {
  const rawAnswer = finalizeAnswer(generated.text, ctx.language, ctx.intent.intent, ctx.safety);

  let actionResult: FarmActionResult = { executed: false, actionType: 'none', entityName: undefined, receiptMessage: undefined };
  try {
    const confirmed = request.confirmAction === true;
    let sourceMessage = request.message;
    let sourceIntent = ctx.intent.intent;
    if (confirmed) {
      const prevUser = [...(request.conversation ?? [])].reverse().find((m) => m.role === 'user')?.content;
      if (prevUser) {
        sourceMessage = prevUser;
        sourceIntent = classifyIntent(prevUser).intent;
      }
    }
    actionResult = await executeFarmActionFromMessage(sourceMessage, {
      farmId: request.farmId,
      fieldId: request.fieldId,
      language: ctx.language,
      intent: sourceIntent,
      ownerId: request.ownerId,
      confirmed,
    });
    if (actionResult.proposedAction) recordActionProposal();
    if (actionResult.executed) recordActionExecution();
    if (actionResult.executed && actionResult.receiptMessage && onToken) {
      onToken(actionResult.receiptMessage);
    }
  } catch (actErr) {
    console.warn('[Pipeline] Action execution error:', actErr);
  }

  const answer = actionResult.executed && actionResult.receiptMessage
    ? `${rawAnswer}${actionResult.receiptMessage}`
    : rawAnswer;

  // Record the advice as an open recommendation. Only farmer feedback can
  // close it; silence never counts as applied or rejected. Best-effort.
  if (ctx.safety.allowed && request.ownerId && ctx.farmContext?.farm?.id && answer.trim().length >= 10) {
    try {
      await db.recommendations.create({
        farmId: String(ctx.farmContext.farm.id),
        source: 'chat',
        summary: request.message.slice(0, 200),
        excerpt: answer.slice(0, 500),
        status: 'open',
      }, request.ownerId);
    } catch (recErr) {
      console.warn('[Pipeline] Recommendation record skipped:', recErr);
    }
  }

  if (ctx.safety.allowed && (generated.provider === 'gemini' || ctx.selection.tier === 'cloud' || ctx.selection.tier === 'hybrid')) {
    const crop = ctx.farmContext.crops[0] as Record<string, unknown> | undefined;
    try {
      distillationStore.logGoldenPair({
        prompt: request.message,
        language: ctx.language,
        intent: ctx.intent.intent,
        crop: typeof crop?.name === 'string' ? crop.name : undefined,
        cloudResponse: answer,
        sourcesSummary: ctx.sources.map((s) => s.title).join('; '),
      });
    } catch (e) {
      console.warn('[Pipeline] Distillation pair log error:', e);
    }
  }

  const timings = ctx.timings;
  if (!timings.totalMs) {
    timings.totalMs = (timings.dbContextMs ?? 0) + (timings.ragMs ?? 0) + (timings.visionMs ?? 0) + (timings.modelMs ?? 0);
  }
  try { recordStageTimings(timings); } catch {}
  try {
    logAiRequest({
      intent: ctx.intent.intent, language: ctx.language, provider: generated.provider,
      tier: ctx.selection.tier, model: generated.model,
      inputTokens: generated.inputTokens, outputTokens: generated.outputTokens,
      timings, actionType: actionResult.actionType, executed: actionResult.executed,
      proposed: Boolean(actionResult.proposedAction),
    });
  } catch {}

  return {
    answer,
    language: ctx.language,
    intent: ctx.intent.intent,
    intentConfidence: ctx.intent.confidence,
    model: ctx.selection,
    provider: generated.provider,
    safety: ctx.safety,
    sources: ctx.sources,
    vision: ctx.vision,
    proposedAction: actionResult.proposedAction,
    actions: [
      ...createActions(ctx.intent.intent),
      ...(actionResult.executed
        ? [{ type: 'farm_data_updated', label: 'Farm Database Updated', payload: { action: actionResult.actionType, entity: actionResult.entityName } }]
        : []),
    ],
    metadata: {
      model: generated.model,
      inputTokens: generated.inputTokens,
      outputTokens: generated.outputTokens,
      detectedLanguage: ctx.detected.language,
      languageConfidence: ctx.detected.confidence,
      inputMode: request.inputMode ?? 'text',
      providerMetadata: generated.metadata,
      timings,
    },
  };
}

/* ========================================================
   PUBLIC EXPORTS
   ======================================================== */
export async function runAssistantPipeline(
  request: AssistantRequest,
): Promise<AssistantResponse> {
  const ctx = await preparePipelineContext(request);
  if (!ctx.safety.allowed) {
    recordSafetyBlock();
    return getSafetyBlockResponse(ctx);
  }
  if (ctx.cropMissing) {
    try { recordStageTimings(ctx.timings); } catch {}
    return {
      answer: cropAskAnswer(ctx.language, ctx.profileCrops, ctx.sources),
      language: ctx.language,
      intent: ctx.intent.intent,
      intentConfidence: ctx.intent.confidence,
      model: { tier: 'local', reason: 'Crop not stated. Asking which crop before giving timing.' },
      provider: 'local-q4',
      safety: ctx.safety,
      sources: ctx.sources,
      vision: ctx.vision,
      actions: [],
      metadata: { timings: ctx.timings, cropMissing: true },
    };
  }
  if (ctx.intent.intent === 'location_query') {
    try { recordStageTimings(ctx.timings); } catch {}
    return {
      answer: locationAnswerFromContext(ctx.farmContext, ctx.language),
      language: ctx.language,
      intent: ctx.intent.intent,
      intentConfidence: ctx.intent.confidence,
      model: { tier: 'local', reason: 'Location answers come from the saved farm profile only.' },
      provider: 'local-q4',
      safety: ctx.safety,
      sources: [],
      vision: ctx.vision,
      actions: [],
      metadata: { timings: ctx.timings },
    };
  }

  const tModel = Date.now();
  const generated = await executeModel(ctx.selection.tier, {
    systemPrompt: buildSystemPrompt(ctx.language, ctx.intent.intent, ctx.hasHistory, ctx.selection.tier === 'local'),
    messages: [
      ...ctx.effectiveConversation,
      { role: 'user', content: ctx.userPrompt },
    ],
    temperature: ctx.selection.tier === 'local' ? 0.1 : 0.2,
    maxOutputTokens: 1024,
    image: request.image,
    language: ctx.language,
    farmContext: ctx.farmContext,
  });
  ctx.timings.modelMs = Date.now() - tModel;
  ctx.timings.totalMs = (ctx.timings.dbContextMs ?? 0) + (ctx.timings.ragMs ?? 0) + ctx.timings.modelMs;

  return finalizePipelineResponse(request, ctx, generated);
}

export async function runAssistantPipelineStream(
  request: AssistantRequest,
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<AssistantResponse> {
  const ctx = await preparePipelineContext(request);
  if (!ctx.safety.allowed) {
    recordSafetyBlock();
    const blocked = getSafetyBlockResponse(ctx);
    onToken(blocked.answer);
    return blocked;
  }
  if (ctx.cropMissing) {
    const answer = cropAskAnswer(ctx.language, ctx.profileCrops, ctx.sources);
    onToken(answer);
    return {
      answer,
      language: ctx.language,
      intent: ctx.intent.intent,
      intentConfidence: ctx.intent.confidence,
      model: { tier: 'local', reason: 'Crop not stated. Asking which crop before giving timing.' },
      provider: 'local-q4',
      safety: ctx.safety,
      sources: ctx.sources,
      vision: ctx.vision,
      actions: [],
      metadata: { timings: ctx.timings, cropMissing: true },
    };
  }
  if (ctx.intent.intent === 'location_query') {
    const answer = locationAnswerFromContext(ctx.farmContext, ctx.language);
    onToken(answer);
    return {
      answer,
      language: ctx.language,
      intent: ctx.intent.intent,
      intentConfidence: ctx.intent.confidence,
      model: { tier: 'local', reason: 'Location answers come from the saved farm profile only.' },
      provider: 'local-q4',
      safety: ctx.safety,
      sources: [],
      vision: ctx.vision,
      actions: [],
      metadata: { timings: ctx.timings },
    };
  }

  const tModel = Date.now();
  const generated = await executeModelStream(
    ctx.selection.tier,
    {
      systemPrompt: buildSystemPrompt(ctx.language, ctx.intent.intent, ctx.hasHistory, ctx.selection.tier === 'local'),
      messages: [
        ...ctx.effectiveConversation,
        { role: 'user', content: ctx.userPrompt },
      ],
      temperature: ctx.selection.tier === 'local' ? 0.1 : 0.2,
      maxOutputTokens: 1024,
      image: request.image,
      language: ctx.language,
      farmContext: ctx.farmContext,
    },
    onToken,
    signal,
  );
  ctx.timings.modelMs = Date.now() - tModel;

  return finalizePipelineResponse(request, ctx, generated, onToken);
}

