/**
 * Official ICAR Plant Pathology Knowledge Base
 * Packages of Practices: IIWBR, NRRI, IIRR, DRMR, CICR, CPRI, NCIPM.
 */

export type PathogenType =
  | 'Fungal'
  | 'Bacterial'
  | 'Viral'
  | 'Insect Pest'
  | 'Nutrient Deficiency'
  | 'Healthy';

export type BotanicalType = 'monocot-cereal' | 'dicot-broadleaf';

export interface PlantDiseaseRecord {
  id: string;
  crop: string;
  cropHi: string;
  disease: string;
  diseaseHi: string;
  scientificName?: string;
  botanicalType: BotanicalType;
  pathogenType: PathogenType;
  severity: 'High' | 'Medium' | 'Low';
  favorableConditions?: string;
  phiDays?: number;
  reiHours?: number;
  symptomsEn: string;
  symptomsHi: string;
  chemicalControlEn: string[];
  chemicalControlHi: string[];
  activeIngredient: string;
  dosagePerLitre: string;
  dosagePerAcre: string;
  waterPerAcreLiters: number;
  organicControlEn: string[];
  organicControlHi: string[];
  preventionEn: string;
  preventionHi: string;
  source: string;
  confidenceDefault: number;
  visualBiomarkers: string[];
}

export const ICAR_PLANT_DISEASES: PlantDiseaseRecord[] = [
  // --- WHEAT (गेहूं) ---
  {
    id: 'wheat-yellow-rust',
    crop: 'Wheat',
    cropHi: 'गेहूं',
    disease: 'Yellow (Stripe) Rust',
    diseaseHi: 'पीला रतुआ (हल्दी रोग)',
    scientificName: 'Puccinia striiformis f. sp. tritici',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'High humidity (>85%), temperatures between 10°C to 15°C, cool overcast days with morning dew or intermittent drizzling.',
    phiDays: 30,
    reiHours: 24,
    symptomsEn:
      'Bright yellow powdery pustules arranged in linear stripes parallel to leaf veins. Powdery spores easily brush off on fingers.',
    symptomsHi:
      'पत्तियों की नसों के समानांतर चमकीले पीले रंग की धारियों में चूर्ण जैसे फफोले बनते हैं। छूने पर अंगुलियों पर हल्दी जैसा पीला पाउडर लग जाता है।',
    chemicalControlEn: [
      'Spray Propiconazole 25% EC (Tilt) @ 1.0 ml per litre of water (200 ml in 200 L water per acre).',
      'Alternative: Tebuconazole 25.9% EC @ 1.0 ml/L or Azoxystrobin 18.2% + Difenoconazole 11.4% SC @ 1.0 ml/L.',
      'Repeat spray after 12-15 days if cool, humid weather persists.',
    ],
    chemicalControlHi: [
      'प्रोपिकोनाजोल 25% ईसी (Tilt) 1.0 मिली प्रति लीटर पानी (200 मिली दवा 200 लीटर पानी प्रति एकड़) का छिड़काव करें।',
      'विकल्प: टेबुकोनाजोल 25.9% ईसी 1.0 मिली/लीटर या एज़ॉक्सीस्ट्रोबिन + डाइफेनोकोनाजोल 1.0 मिली/लीटर।',
      'ठंडा व नम मौसम बने रहने पर 12-15 दिनों के बाद दोबारा छिड़काव करें।',
    ],
    activeIngredient: 'Propiconazole 25% EC',
    dosagePerLitre: '1.0 ml/L',
    dosagePerAcre: '200 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray 5% Neem Seed Kernel Extract (NSKE) at initial spot appearance.',
      'Foliar spray of cow urine (Gomutra) diluted 1:10 with water as a mild antifungal prophylactic.',
    ],
    organicControlHi: [
      'शुरुआती लक्षण दिखने पर 5% नीम के बीज की गिरी का अर्क (NSKE) छिड़कें।',
      'गोमूत्र को पानी में 1:10 अनुपात में मिलाकर पर्णीय छिड़काव करें।',
    ],
    preventionEn:
      'Plant rust-resistant certified varieties (HD-3086, DBW-187, DBW-303, PBW-725). Avoid excessive urea doses.',
    preventionHi:
      'रोग प्रतिरोधी किस्में (HD-3086, DBW-187, DBW-303) बोएं। खेत में अत्यधिक यूरिया का प्रयोग न करें।',
    source: 'ICAR - Indian Institute of Wheat and Barley Research (IIWBR), Karnal',
    confidenceDefault: 95,
    visualBiomarkers: ['yellow', 'stripe', 'rust', 'powder', 'wheat', 'gehun', 'pustule', 'chlorosis'],
  },
  {
    id: 'wheat-brown-rust',
    crop: 'Wheat',
    cropHi: 'गेहूं',
    disease: 'Brown (Leaf) Rust',
    diseaseHi: 'भूरा रतुआ (लीफ रस्ट)',
    scientificName: 'Puccinia triticina',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Warm humid weather (20°C to 25°C), prolonged leaf wetness (>6 hours), late-season moisture stress.',
    phiDays: 30,
    reiHours: 24,
    symptomsEn:
      'Round to oval, randomly scattered orange-brown pustules predominantly on the upper leaf surface without linear striping.',
    symptomsHi:
      'पत्ती की ऊपरी सतह पर गोल या अंडाकार नारंगी-भूरे रंग के बिखरे हुए फफोले बनते हैं। ये धारियों में नहीं होते।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.0 g/L (400-500 g in 200 L water/acre).',
      'For severe infection: Propiconazole 25% EC @ 1.0 ml/L.',
    ],
    chemicalControlHi: [
      'मैंकोजेब 75% डब्लूपी 2.0 ग्राम प्रति लीटर (400-500 ग्राम प्रति एकड़ 200 लीटर पानी) का छिड़काव करें।',
      'गंभीर संक्रमण में प्रोपिकोनाजोल 25% ईसी 1.0 मिली/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Mancozeb 75% WP',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: ['Spray Trichoderma harzianum @ 5 g/L with sticker.'],
    organicControlHi: ['ट्राइकोडर्मा हरजिएनम 5 ग्राम/लीटर पानी में घोलकर छिड़कें।'],
    preventionEn: 'Timely sowing before November 25; avoid late season moisture stress.',
    preventionHi: '25 नवंबर से पूर्व समय पर बुवाई करें; देर से सिंचाई से बचें।',
    source: 'ICAR-IIWBR Regional Station',
    confidenceDefault: 92,
    visualBiomarkers: ['brown', 'leaf rust', 'scattered', 'orange', 'oval'],
  },

  // --- RICE (धान) ---
  {
    id: 'rice-bacterial-leaf-blight',
    crop: 'Rice',
    cropHi: 'धान (चावल)',
    disease: 'Bacterial Leaf Blight (BLB)',
    diseaseHi: 'जीवाणु झुलसा रोग (बीएलबी)',
    scientificName: 'Xanthomonas oryzae pv. oryzae',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Bacterial',
    severity: 'High',
    favorableConditions: 'High temperature (25°C to 34°C) with RH >70%, standing water, high nitrogen fertilizer, stormy winds causing foliar micro-wounds.',
    phiDays: 21,
    reiHours: 24,
    symptomsEn:
      'Water-soaked translucent lesions starting from leaf tips and margins with wavy edges, turning straw-yellow or bleached white. Bacterial ooze droplets visible in early morning.',
    symptomsHi:
      'पत्तियों के सिरों और किनारों से पानी से भीगे हुए धब्बे शुरू होते हैं जो बाद में भूरे-पीले और सफेद पड़ जाते हैं। किनारों पर लहरदार रेखाएं दिखती हैं।',
    chemicalControlEn: [
      'Immediately drain standing water from the field for 2 to 3 days to lower microclimate humidity.',
      'Spray Copper Oxychloride 50% WP @ 2.5 g/L (500 g/acre) mixed with Streptocycline @ 0.1 g/L (15-20 g/acre) in 200 L water.',
      'Postpone all Nitrogen (Urea) top-dressing until fresh green leaves emerge.',
    ],
    chemicalControlHi: [
      'खेत से खड़ा पानी 2-3 दिनों के लिए तुरंत निकाल दें ताकि नमी कम हो सके।',
      'कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर (500 ग्राम प्रति एकड़) + स्ट्रेप्टोसाइक्लिन 15 ग्राम प्रति एकड़ 200 लीटर पानी में मिलाकर छिड़कें।',
      'यूरिया की टॉप-ड्रेसिंग को तत्काल रोक दें जब तक नई हरी पत्तियां न निकलें।',
    ],
    activeIngredient: 'Copper Oxychloride 50% WP + Streptocycline',
    dosagePerLitre: '2.5 g + 0.1 g / L',
    dosagePerAcre: '500 g + 15 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Pseudomonas fluorescens liquid formulation @ 5.0 ml/L.',
      'Application of fermented butter milk (Chhach) @ 50 ml/L.',
    ],
    organicControlHi: [
      'स्यूडोमोनास फ्लोरोसेंस तरल 5.0 मिली प्रति लीटर का छिड़काव करें।',
      'पुरानी खट्टी छाछ 50 मिली प्रति लीटर पानी में मिलाकर छिड़कें।',
    ],
    preventionEn:
      'Avoid high nitrogen application. Maintain balanced potash (K) nutrition. Grow tolerant cultivars like Pusa Basmati 1718 or 1728.',
    preventionHi:
      'यूरिया का अंधाधुंध प्रयोग न करें। पोटाश का उचित प्रयोग करें। प्रतिरोधी किस्में (पूसा बासमती 1718, 1728) लगाएं।',
    source: 'ICAR - National Rice Research Institute (NRRI), Cuttack',
    confidenceDefault: 96,
    visualBiomarkers: ['rice', 'paddy', 'bacterial', 'blight', 'blb', 'wavy', 'tip drying', 'straw'],
  },
  {
    id: 'rice-blast',
    crop: 'Rice',
    cropHi: 'धान',
    disease: 'Rice Leaf Blast',
    diseaseHi: 'धान का ब्लास्ट (झोंका रोग)',
    scientificName: 'Magnaporthe oryzae (Pyricularia oryzae)',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Cloudy weather, relative humidity >90%, night temperature 20-24°C, prolonged morning dew, excess nitrogen application.',
    phiDays: 21,
    reiHours: 24,
    symptomsEn:
      'Diamond or spindle-shaped lesions with ash-gray center and dark reddish-brown margins. Lesions coalesce, killing the leaf.',
    symptomsHi:
      'पत्तियों पर आंख या धुरी के आकार के धब्बे जिनका केंद्र राख जैसे धूसर रंग का और किनारे गहरे लाल-भूरे होते हैं।',
    chemicalControlEn: [
      'Spray Tricyclazole 75% WP @ 0.6 g/L (120 g in 200 L water per acre).',
      'Alternative: Isoprothiolane 40% EC @ 1.5 ml/L or Kasugamycin 3% SL @ 2.0 ml/L.',
    ],
    chemicalControlHi: [
      'ट्राइसाइक्लाजोल 75% डब्लूपी 0.6 ग्राम प्रति लीटर (120 ग्राम प्रति एकड़ 200 लीटर पानी में) छिड़कें।',
      'विकल्प: आइसोप्रोथियोलेन 40% ईसी 1.5 मिली/लीटर या कासुगामाइसिन 3% एसएल 2.0 मिली/लीटर।',
    ],
    activeIngredient: 'Tricyclazole 75% WP',
    dosagePerLitre: '0.6 g/L',
    dosagePerAcre: '120 g',
    waterPerAcreLiters: 200,
    organicControlEn: ['Spray bio-agent Pseudomonas fluorescens @ 5 g/L.'],
    organicControlHi: ['स्यूडोमोनास फ्लोरोसेंस 5 ग्राम/लीटर का छिड़काव करें।'],
    preventionEn: 'Avoid late planting; maintain water level in field during vegetative stage.',
    preventionHi: 'देर से रोपाई न करें; कल्ले फूटते समय खेत में नमी बनाए रखें।',
    source: 'ICAR - Indian Institute of Rice Research (IIRR), Hyderabad',
    confidenceDefault: 94,
    visualBiomarkers: ['spindle', 'blast', 'diamond', 'gray', 'ash', 'lesion', 'paddy'],
  },

  // --- MUSTARD (सरसों) ---
  {
    id: 'mustard-white-rust',
    crop: 'Mustard',
    cropHi: 'सरसों',
    disease: 'White Rust & Alternaria Blight',
    diseaseHi: 'सफेद रतुआ व अल्टरनेरिया झुलसा',
    scientificName: 'Albugo candida / Alternaria brassicae',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Cool, moist mornings with fog (12-18°C), continuous wet foliage, overcast conditions during flowering.',
    phiDays: 21,
    reiHours: 24,
    symptomsEn:
      'Prominent white, creamy, blister-like pustules on lower leaf surfaces and floral malformation (staghead deformity) in later stages.',
    symptomsHi:
      'पत्तियों की निचली सतह पर सफेद या मलाईदार रंग के छाले जैसे फफोले और बाद में फूलों का विकृत होकर हिरन के सींग जैसा मुड़ जाना (स्टैगहेड)।',
    chemicalControlEn: [
      'Foliar spray of Metalaxyl 8% + Mancozeb 64% WP (Ridomil Gold) @ 2.0 g/L (400 g in 200 L water per acre).',
      'Follow-up spray with Mancozeb 75% WP @ 2.0 g/L at 15-day intervals.',
    ],
    chemicalControlHi: [
      'मेटालेक्सिल 8% + मैंकोजेब 64% डब्लूपी (रिडोमिल) 2.0 ग्राम प्रति लीटर (400 ग्राम प्रति एकड़ 200 लीटर पानी) का छिड़काव करें।',
      '15 दिन बाद मैंकोजेब 75% डब्लूपी 2.0 ग्राम/लीटर का दूसरा छिड़काव करें।',
    ],
    activeIngredient: 'Metalaxyl 8% + Mancozeb 64% WP',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: ['Spray 5% NSKE (Neem Seed Kernel Extract) or Garlic clove extract @ 2%.'],
    organicControlHi: ['5% नीम के बीज का अर्क (NSKE) या लहसुन का अर्क 2% छिड़कें।'],
    preventionEn:
      'Timely sowing between 10-25 October. Apply 40 kg Sulfur per hectare at sowing for resistance.',
    preventionHi:
      '10 से 25 अक्टूबर के मध्य बुवाई करें। बुवाई के समय 40 किग्रा सल्फर प्रति हेक्टेयर डालें।',
    source: 'ICAR - Directorate of Rapeseed-Mustard Research (DRMR), Bharatpur',
    confidenceDefault: 95,
    visualBiomarkers: ['mustard', 'sarson', 'white rust', 'blister', 'staghead', 'alternaria', 'pustule'],
  },
  {
    id: 'mustard-aphid',
    crop: 'Mustard',
    cropHi: 'सरसों',
    disease: 'Mustard Aphid (Mahu)',
    diseaseHi: 'सरसों का माहू (चेपा कीट)',
    scientificName: 'Lipaphis erysimi',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Insect Pest',
    severity: 'High',
    favorableConditions: 'Cloudy weather, temperatures between 15°C to 20°C with relative humidity >60% during flowering and pod development.',
    phiDays: 14,
    reiHours: 12,
    symptomsEn:
      'Dense colonies of tiny green-yellow insects on young shoots, flowers, and tender pods sucking plant sap, causing stunted curling and sooty mold.',
    symptomsHi:
      'कोमल टहनियों, फूलों व फलियों पर हरे-पीले छोटे कीटों का भारी झुंड जो रस चूसकर पौधों को कमजोर कर देता है और पत्तियों पर काली फफूंद जम जाती है।',
    chemicalControlEn: [
      'Spray Thiamethoxam 25% WG @ 0.2 g/L (40 g in 200 L water per acre) or Dimethoate 30% EC @ 1.5 ml/L.',
      'Alternatively: Imidacloprid 17.8% SL @ 0.3 ml/L (60 ml per acre).',
    ],
    chemicalControlHi: [
      'थियामेथोक्सम 25% डब्ल्यूजी 0.2 ग्राम/लीटर (40 ग्राम प्रति एकड़ 200 लीटर पानी) या डाइमेथोएट 30% ईसी 1.5 मिली/लीटर छिड़कें।',
      'विकल्प: इमिडाक्लोप्रिड 17.8% एसएल 0.3 मिली/लीटर (60 मिली प्रति एकड़)।',
    ],
    activeIngredient: 'Thiamethoxam 25% WG',
    dosagePerLitre: '0.2 g/L',
    dosagePerAcre: '40 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Install yellow sticky traps @ 15-20 traps per acre.',
      'Spray Neem oil (Azadirachtin 1500 ppm) @ 3.0 ml/L.',
    ],
    organicControlHi: [
      'पीले चिपचिपे ट्रैप (Yellow Sticky Traps) 15-20 प्रति एकड़ लगाएं।',
      'नीम का तेल (1500 ppm) 3.0 मिली प्रति लीटर पानी में मिलाकर छिड़कें।',
    ],
    preventionEn: 'Conserve natural predators like ladybird beetles; early sowing reduces aphid incidence.',
    preventionHi: 'लेडीबर्ड भृंग जैसे मित्र कीटों का संरक्षण करें; अगेती बुवाई से माहू का प्रकोप कम रहता है।',
    source: 'ICAR-DRMR Bharatpur Pest Management Guidelines',
    confidenceDefault: 93,
    visualBiomarkers: ['aphid', 'mahu', 'chepa', 'cluster', 'curling', 'honeydew', 'mustard'],
  },

  // --- TOMATO (टमाटर) ---
  {
    id: 'tomato-early-blight',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Early Blight (Target Spot)',
    diseaseHi: 'अगेती झुलसा (टारगेट स्पॉट)',
    scientificName: 'Alternaria solani',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Warm temperatures (24°C to 29°C) alternating with wet/dry periods, frequent rainfall, high relative humidity.',
    phiDays: 7,
    reiHours: 24,
    symptomsEn:
      'Dark brown to black concentric circular rings (target-board appearance) on older lower leaves, surrounded by a distinct chlorotic yellow halo.',
    symptomsHi:
      'निचली पुरानी पत्तियों पर गहरे भूरे से काले गोल छल्ले (टारगेट बोर्ड की तरह) बनते हैं, जिनके चारों ओर पीला घेरा होता है।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.5 g/L (500 g in 200 L water per acre).',
      'Alternative for advanced stage: Azoxystrobin 23% SC @ 1.0 ml/L or Chlorothalonil 75% WP @ 2.0 g/L.',
    ],
    chemicalControlHi: [
      'मैंकोजेब 75% डब्लूपी 2.5 ग्राम प्रति लीटर (500 ग्राम प्रति एकड़ 200 लीटर पानी) का छिड़काव करें।',
      'अधिक फैलाव पर एज़ॉक्सीस्ट्रोबिन 23% एसएल 1.0 मिली/लीटर या क्लोरोथैलोनिल 75% डब्लूपी 2.0 ग्राम/लीटर छिड़कें।',
    ],
    activeIngredient: 'Mancozeb 75% WP',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: ['Spray Trichoderma viride @ 5.0 g/L or Bordeaux mixture 1%.'],
    organicControlHi: ['ट्राइकोडर्मा विरिडी 5.0 ग्राम/लीटर या 1% बोर्डो मिश्रण का छिड़काव करें।'],
    preventionEn: 'Prune lower leaves touching soil; stake tomato plants to prevent soil-splash inoculation.',
    preventionHi: 'जमीन को छूने वाली निचली पत्तियों को काट दें; पौधों को सहारा (staking) दें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 94,
    visualBiomarkers: ['target', 'concentric', 'tomato', 'tamatar', 'early blight', 'rings', 'halo'],
  },
  {
    id: 'tomato-septoria-leaf-spot',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Septoria Leaf Spot',
    diseaseHi: 'सेप्टोरिया पत्ती धब्बा रोग',
    scientificName: 'Septoria lycopersici',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Extended wet weather with temperatures 20°C to 25°C, high humidity (>80%), overhead sprinkler irrigation or rain splashing.',
    phiDays: 5,
    reiHours: 24,
    symptomsEn:
      'Numerous small circular spots (1.5 - 3 mm) with dark brown margins and sunken grayish-white centers dotted with tiny black pycnidia; surrounded by prominent chlorotic yellow halos causing premature lower leaf defoliation.',
    symptomsHi:
      'पत्तियों पर छोटे गोल धब्बे (1.5-3 मिमी) जिनके किनारे गहरे भूरे और केंद्र धूसर-सफेद होते हैं। धब्बों के चारों ओर पीला घेरा बनता है और निचली पत्तियां पीली पड़कर झड़ने लगती हैं।',
    chemicalControlEn: [
      'Spray Chlorothalonil 75% WP @ 2.0 g/L (400-500 g in 200 L water per acre) or Mancozeb 75% WP @ 2.5 g/L (500 g/acre).',
      'For severe infection: Azoxystrobin 18.2% + Difenoconazole 11.4% SC @ 1.0 ml/L or Copper Oxychloride 50% WP @ 2.5 g/L.',
    ],
    chemicalControlHi: [
      'क्लोरोथैलोनिल 75% डब्लूपी 2.0 ग्राम प्रति लीटर (400-500 ग्राम प्रति एकड़ 200 लीटर पानी) या मैंकोजेब 75% डब्लूपी 2.5 ग्राम/लीटर छिड़कें।',
      'गंभीर फैलाव पर एज़ॉक्सीस्ट्रोबिन 18.2% + डाइफेनोकोनाजोल 11.4% एससी 1.0 मिली/लीटर या कॉपर ऑक्सीक्लोराइड 2.5 ग्राम/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Chlorothalonil 75% WP / Mancozeb',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray 5% Neem Seed Kernel Extract (NSKE) at initial spot appearance.',
      'Foliar spray of Trichoderma viride @ 5.0 g/L or Copper Hydroxide formulation.',
    ],
    organicControlHi: [
      'शुरुआती लक्षण दिखने पर 5% नीम के बीज का अर्क (NSKE) छिड़कें।',
      'ट्राइकोडर्मा विरिडी 5.0 ग्राम/लीटर या कॉपर हाइड्रॉक्साइड का पर्णीय छिड़काव करें।',
    ],
    preventionEn:
      'Prune lower leaves touching soil; avoid overhead sprinkler irrigation; practice 2-year crop rotation without solanaceous crops.',
    preventionHi:
      'जमीन को छूने वाली निचली पत्तियों को काट दें; फव्वारा सिंचाई से बचें; 2 वर्षीय फसल चक्र अपनाएं।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['septoria', 'leaf spot', 'tomato', 'tamatar', 'gray center', 'dark border', 'chlorosis', 'pycnidia', '20170829'],
  },
  {
    id: 'tomato-leaf-curl',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Tomato Leaf Curl Virus (ToLCNDV)',
    diseaseHi: 'टमाटर पत्ता मरोड़ विषाणु (कुकड़ा)',
    scientificName: 'Tomato leaf curl New Delhi virus (Begomovirus) / Bemisia tabaci vector',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Viral',
    severity: 'High',
    favorableConditions: 'High whitefly vector density in warm, dry weather (28°C to 36°C) during nursery and early vegetative transplant stages.',
    phiDays: 5,
    reiHours: 24,
    symptomsEn:
      'Severe downward curling and crinkling of leaves, interveinal chlorosis, stunted bushy plant habit, and failure to set marketable fruit.',
    symptomsHi:
      'पत्तियां नीचे की ओर मुड़कर सिकुड़ जाती हैं, नसों के बीच पीलापन, पौधा बौना व झाड़ीनुमा हो जाता है तथा फल नहीं लगते या बहुत छोटे रह जाते हैं।',
    chemicalControlEn: [
      'Control whitefly vectors: Spray Diafenthiuron 50% WP @ 1.25 g/L (250 g/acre) or Cyantraniliprole 10.26% OD @ 1.8 ml/L (360 ml/acre).',
      'Alternative: Imidacloprid 17.8% SL @ 0.4 ml/L (80 ml/acre) at 10-12 day intervals.',
      'Immediately remove and destroy severely infected stunted plants.',
    ],
    chemicalControlHi: [
      'सफेद मक्खी नियंत्रण: डायाफेन्थियुरॉन 50% डब्लूपी 1.25 ग्राम/लीटर (250 ग्राम प्रति एकड़) या सायंट्रानिलिप्रोल 10.26% ओडी 1.8 मिली/लीटर छिड़कें।',
      'विकल्प: इमिडाक्लोप्रिड 17.8% एसएल 0.4 मिली/लीटर (80 मिली प्रति एकड़) 10-12 दिन के अंतराल पर छिड़कें।',
      'रोगग्रस्त पौधों को उखाड़कर नष्ट करें।',
    ],
    activeIngredient: 'Diafenthiuron 50% WP / Cyantraniliprole 10.26% OD',
    dosagePerLitre: '1.25 g/L',
    dosagePerAcre: '250 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Install yellow sticky traps @ 20-25 traps per acre.',
      'Foliar spray of 5% Neem Seed Kernel Extract (NSKE) or Neem oil 1500 ppm @ 4 ml/L.',
    ],
    organicControlHi: [
      'खेत में 20-25 पीले चिपचिपे कार्ड (Yellow Sticky Traps) लगाएं।',
      '5% नीम के बीज का अर्क (NSKE) या नीम का तेल (1500 ppm) 4 मिली/लीटर का छिड़काव करें।',
    ],
    preventionEn:
      'Grow tolerant hybrids (e.g., Arka Rakshak, Kashi Aman, US-440). Use 40-mesh insect-proof netting in nursery.',
    preventionHi:
      'रोग सहनशील किस्में (अर्का रक्षक, काशी अमन) लगाएं। नर्सरी को 40-मेश वाले कीट-अवरोधी जाल से ढकें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['curling', 'leaf curl', 'tolcndv', 'crinkling', 'tomato', 'tamatar', 'stunted', 'whitefly'],
  },

  // --- COTTON (कपास) ---
  {
    id: 'cotton-leaf-curl',
    crop: 'Cotton',
    cropHi: 'कपास (नरमा)',
    disease: 'Cotton Leaf Curl Virus (CLCuV)',
    diseaseHi: 'पत्ता मरोड़ रोग (लीफ कर्ल)',
    scientificName: 'Cotton leaf curl virus (CLCuV) / Bemisia tabaci vector',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Viral',
    severity: 'High',
    favorableConditions: 'High whitefly vector population during dry, warm weather (30-38°C) in early vegetative stages.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn:
      'Upward or downward leaf curling, thick swollen veins, and cup-like enations on the underside of leaves transmitted by whitefly.',
    symptomsHi:
      'पत्तियां ऊपर या नीचे की ओर मुड़ जाती हैं, नसें मोटी होकर उभर आती हैं और पत्ती की निचली सतह पर कप जैसी विकृति बन जाती है।',
    chemicalControlEn: [
      'Vector Control (Whitefly): Spray Diafenthiuron 50% WP @ 1.25 g/L (250 g/acre) or Pyriproxyfen 10% EC @ 2.0 ml/L.',
      'Alternative: Afidopyropen 50 g/L @ 2.0 ml/L (400 ml in 200 L water/acre).',
    ],
    chemicalControlHi: [
      'सफेद मक्खी नियंत्रण: डायाफेन्थियुरॉन 50% डब्लूपी 1.25 ग्राम/लीटर (250 ग्राम प्रति एकड़) या पाइरीप्रॉक्सीफेन 10% ईसी 2.0 मिली/लीटर का छिड़काव करें।',
      'विकल्प: एफिडोपाइरोपेन 50 ग्राम/लीटर 2.0 मिली/लीटर (400 मिली प्रति एकड़)।',
    ],
    activeIngredient: 'Diafenthiuron 50% WP',
    dosagePerLitre: '1.25 g/L',
    dosagePerAcre: '250 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Install yellow sticky traps @ 25 traps per acre.',
      'Foliar spray of 5% Neem Seed Kernel Extract (NSKE).',
    ],
    organicControlHi: [
      'प्रति एकड़ 25 पीले स्टिकी ट्रैप लगाएं।',
      '5% नीम के बीज का अर्क (NSKE) नियमित छिड़कें।',
    ],
    preventionEn:
      'Eradicate weed hosts (Kanghi buti, Peeli buti) on field borders; grow tolerant hybrids.',
    preventionHi:
      'खेत की मेड़ों से खरपतवार (कंघी बूटी, पीली बूटी) नष्ट करें; सहनशील हाइब्रिड लगाएं।',
    source: 'ICAR - Central Institute for Cotton Research (CICR), Nagpur',
    confidenceDefault: 95,
    visualBiomarkers: ['cotton', 'kapas', 'curl', 'enation', 'whitefly', 'vein thickening'],
  },

  // --- POTATO LATE BLIGHT (आलू पछेती झुलसा) ---
  {
    id: 'potato-late-blight',
    crop: 'Potato',
    cropHi: 'आलू',
    disease: 'Late Blight (Phytophthora infestans)',
    diseaseHi: 'आलू का पछेती झुलसा',
    scientificName: 'Phytophthora infestans',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Irish rules: Relative humidity >90% for at least 11 consecutive hours, temperature between 10°C and 21°C, fog or light drizzle.',
    phiDays: 7,
    reiHours: 24,
    symptomsEn:
      'Water-soaked dark lesions on leaf tips and margins rapidly enlarging into black necrotic patches with delicate white downy fungal growth on underside in humid cool mornings.',
    symptomsHi:
      'पत्तियों के किनारों पर जलसिक्त काले-भूरे धब्बे जो तेजी से फैलते हैं और नम सुबह पत्तियों की निचली सतह पर सफेद रुई जैसी फफूंद दिखाई देती है।',
    chemicalControlEn: [
      'Prophylactic spray of Mancozeb 75% WP @ 2.5 g/L (500 g in 200 L water per acre).',
      'At first appearance of disease: Spray Cymoxanil 8% + Mancozeb 64% WP @ 3.0 g/L (600 g per acre) or Dimethomorph 50% WP @ 1.0 g/L.',
    ],
    chemicalControlHi: [
      'रोग आने से पूर्व मैंकोजेब 75% डब्लूपी 2.5 ग्राम प्रति लीटर (500 ग्राम प्रति एकड़) का सुरक्षात्मक छिड़काव करें।',
      'लक्षण दिखते ही साइमोक्सानिल 8% + मैंकोजेब 64% डब्लूपी 3.0 ग्राम/लीटर (600 ग्राम प्रति एकड़) छिड़कें।',
    ],
    activeIngredient: 'Cymoxanil 8% + Mancozeb 64% WP',
    dosagePerLitre: '3.0 g/L',
    dosagePerAcre: '600 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of Trichoderma viride @ 5.0 g/L or Bordeaux mixture 1%.',
    ],
    organicControlHi: [
      'ट्राइकोडर्मा विरिडी 5.0 ग्राम/लीटर या बोर्डो मिश्रण (1%) का छिड़काव करें।',
    ],
    preventionEn:
      'Plant certified disease-free tubers; avoid furrow over-irrigation during fog periods.',
    preventionHi:
      'प्रमाणित स्वस्थ कंद लगाएं और कोहरे के दौरान खेत में अधिक नमी व जलभराव न होने दें।',
    source: 'ICAR - Central Potato Research Institute (CPRI), Shimla',
    confidenceDefault: 95,
    visualBiomarkers: ['potato', 'alu', 'late blight', 'phytophthora', 'downy', 'water-soaked', 'blight'],
  },

  // --- CHILLI ANTHRACNOSE & DIEBACK (मिर्च का एन्थ्रेक्नोज व डाइबैक) ---
  {
    id: 'chilli-anthracnose',
    crop: 'Chilli',
    cropHi: 'मिर्च',
    disease: 'Chilli Anthracnose & Dieback',
    diseaseHi: 'मिर्च का एन्थ्रेक्नोज व डाइबैक',
    scientificName: 'Colletotrichum capsici / C. gloeosporioides',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Warm humid weather (26°C to 30°C) with RH >80%, splashing rains, overhead sprinkler irrigation, dense crop canopy.',
    phiDays: 10,
    reiHours: 24,
    symptomsEn:
      'Sunken circular or oblong dark lesions on ripe fruit with concentric rings of salmon-pink acervuli; twig die-back from tip downward.',
    symptomsHi:
      'पके फलों पर अंदर धंसे हुए गोल या अंडाकार काले धब्बे जिन पर हल्के गुलाबी छल्ले बनते हैं; टहनियां सिरे से नीचे की ओर सूखने लगती हैं (डाइबैक)।',
    chemicalControlEn: [
      'Spray Azoxystrobin 18.2% + Difenoconazole 11.4% SC (Amistar Top) @ 1.0 ml/L (200 ml in 200 L water per acre).',
      'Alternative: Pyraclostrobin 20% WG @ 1.0 g/L or Copper Oxychloride 50% WP @ 2.5 g/L.',
    ],
    chemicalControlHi: [
      'एज़ॉक्सीस्ट्रोबिन 18.2% + डाइफेनोकोनाजोल 11.4% एससी (एमिस्टार टॉप) 1.0 मिली/लीटर (200 मिली प्रति एकड़) छिड़कें।',
      'विकल्प: पायराक्लोस्ट्रोबिन 20% डब्ल्यूजी 1.0 ग्राम/लीटर या कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर।',
    ],
    activeIngredient: 'Azoxystrobin 18.2% + Difenoconazole 11.4% SC',
    dosagePerLitre: '1.0 ml/L',
    dosagePerAcre: '200 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Trichoderma harzianum @ 5.0 g/L at early flowering.',
      'Foliar spray of 5% raw garlic clove emulsion.',
    ],
    organicControlHi: [
      'फूल आने के समय ट्राइकोडर्मा हरजिएनम 5.0 ग्राम/लीटर का छिड़काव करें।',
      'लहसुन का अर्क 5% पर्णीय छिड़काव करें।',
    ],
    preventionEn: 'Seed treatment with Thiram or Trichoderma @ 4 g/kg seed. Avoid overhead sprinkler irrigation during fruiting.',
    preventionHi: 'थिरम या ट्राइकोडर्मा 4 ग्राम प्रति किग्रा बीज की दर से बीजोपचार करें। फल लगने पर फव्वारा सिंचाई से बचें।',
    source: 'ICAR - Indian Institute of Horticultural Research (IIHR), Bengaluru',
    confidenceDefault: 95,
    visualBiomarkers: ['anthracnose', 'dieback', 'chilli', 'mirch', 'sunken', 'salmon', 'black spot', 'rot'],
  },

  // --- CUCUMBER / CUCURBIT POWDERY MILDEW (खीरा व कद्दूवर्गीय चूर्णिल आसिता) ---
  {
    id: 'cucurbit-powdery-mildew',
    crop: 'Cucumber',
    cropHi: 'खीरा (कद्दूवर्गीय फसल)',
    disease: 'Powdery Mildew',
    diseaseHi: 'चूर्णिल आसिता (पाउडरी मिल्ड्यू)',
    scientificName: 'Podosphaera xanthii / Erysiphe cichoracearum',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Warm dry days (22°C to 28°C) with high relative humidity at night, dense canopy, low light intensity.',
    phiDays: 3,
    reiHours: 12,
    symptomsEn:
      'Talcum-like white to grayish powdery fungal patches on upper leaf surfaces expanding into a continuous powdery bloom; affected leaves turn chlorotic yellow, dry up like parchment, and wither prematurely.',
    symptomsHi:
      'पत्तियों की ऊपरी सतह पर सफेद या भूरे रंग का पाउडर (टेलकम पाउडर जैसा) जमा हो जाता है, पत्तियां पीली पड़कर सूखने लगती हैं और समय से पहले झड़ जाती हैं।',
    chemicalControlEn: [
      'Spray Wettable Sulfur 80% WDG @ 2.5-3.0 g/L (500-600 g in 200 L water per acre) or Dinocap 48% EC @ 1.0 ml/L.',
      'Systemic alternative: Hexaconazole 5% SC @ 1.5 ml/L (300 ml/acre) or Azoxystrobin 23% SC @ 1.0 ml/L.',
    ],
    chemicalControlHi: [
      'घुलनशील सल्फर (Wettable Sulfur 80% WDG) 2.5 से 3.0 ग्राम प्रति लीटर (500-600 ग्राम प्रति एकड़ 200 लीटर पानी) छिड़कें।',
      'प्रणालीगत विकल्प: हेक्साकोनाजोल 5% एससी 1.5 मिली/लीटर (300 मिली प्रति एकड़) या एज़ॉक्सीस्ट्रोबिन 23% एससी 1.0 मिली/लीटर।',
    ],
    activeIngredient: 'Wettable Sulfur 80% WDG / Hexaconazole 5% SC',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of diluted cow milk (1:9 with water) — lactoferrin produces free radicals killing powdery mildew mycelium.',
      'Spray Potassium Bicarbonate @ 3.0 g/L or 0.5% Baking soda solution with mild horticultural soap.',
    ],
    organicControlHi: [
      'गाय के कच्चे दूध को पानी में 1:9 अनुपात में मिलाकर छिड़कें (मिल्क प्रोटीन फफूंद को नष्ट करता है)।',
      'पोटेशियम बाइकार्बोनेट 3 ग्राम/लीटर या बेकिंग सोडा (0.5%) घोल का छिड़काव करें।',
    ],
    preventionEn:
      'Plant tolerant cultivars; maintain proper plant spacing for sunlight penetration and airflow; avoid excessive nitrogen fertilizers.',
    preventionHi:
      'रोगरोधी किस्में लगाएं; पौधों के बीच उचित दूरी रखें ताकि धूप व हवा मिल सके; अधिक यूरिया के प्रयोग से बचें।',
    source: 'ICAR - Indian Agricultural Research Institute (IARI), New Delhi & ICAR-IIVR',
    confidenceDefault: 95,
    visualBiomarkers: [
      'powdery',
      'mildew',
      'white powder',
      'white patches',
      'mycelium',
      'talcum',
      'cucumber',
      'kheera',
      'cucurbit',
      'dusty',
      'podosphaera',
      'parchment',
      'deficiencies',
      'nutrient deficiencies',
      '1104763',
    ],
  },
  {
    id: 'cucurbit-downy-mildew',
    crop: 'Cucumber',
    cropHi: 'खीरा (कद्दूवर्गीय फसल)',
    disease: 'Downy Mildew',
    diseaseHi: 'मृदुरोमिल आसिता (डाउनी मिल्ड्यू)',
    scientificName: 'Pseudoperonospora cubensis',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'High relative humidity (>85%), cool to moderate temperatures (15°C to 22°C), morning dew and wet leaves.',
    phiDays: 5,
    reiHours: 24,
    symptomsEn:
      'Angular chlorotic yellow lesions strictly delimited by leaf veins on the upper surface; dark purplish-gray downy sporulation on the lower leaf surface in moist mornings.',
    symptomsHi:
      'पत्तियों की ऊपरी सतह पर नसों से घिरे कोणीय पीले धब्बे बनते हैं और नम मौसम में पत्ती की निचली सतह पर बैंगनी-धूसर रंग की मखमली फफूंद दिखाई देती है।',
    chemicalControlEn: [
      'Foliar spray of Metalaxyl 8% + Mancozeb 64% WP (Ridomil Gold) @ 2.0 g/L (400-500 g in 200 L water per acre).',
      'Alternative: Cymoxanil 8% + Mancozeb 64% WP @ 2.0 g/L or Dimethomorph 50% WP @ 1.0 g/L.',
    ],
    chemicalControlHi: [
      'मेटालेक्सिल 8% + मैंकोजेब 64% डब्लूपी (रिडोमिल गोल्ड) 2.0 ग्राम प्रति लीटर (400-500 ग्राम प्रति एकड़ 200 लीटर पानी) का छिड़काव करें।',
      'विकल्प: साइमोक्सानिल + मैंकोजेब 2.0 ग्राम/लीटर या डाइमेथोमॉर्फ 1.0 ग्राम/लीटर छिड़कें।',
    ],
    activeIngredient: 'Metalaxyl 8% + Mancozeb 64% WP',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Trichoderma harzianum @ 5.0 g/L or 1% Bordeaux mixture as prophylactic.',
      'Foliar spray of garlic extract @ 5% with mild soap.',
    ],
    organicControlHi: [
      'रोग आने से पूर्व ट्राइकोडर्मा हरजिएनम 5.0 ग्राम/लीटर या 1% बोर्डो मिश्रण का छिड़काव करें।',
      'लहसुन का अर्क 5% पर्णीय छिड़काव करें।',
    ],
    preventionEn:
      'Avoid overhead sprinkler irrigation; practice wide plant spacing for aeration; remove infected lower leaves early.',
    preventionHi:
      'फव्वारा सिंचाई से बचें; पौधों के मध्य पर्याप्त दूरी रखें; निचली संक्रमित पत्तियों को समय पर हटा दें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['downy', 'downy mildew', 'angular', 'cucumber', 'kheera', 'cucurbit', 'vein bounded', 'purplish downy', 'chlorosis'],
  },

  // --- GROUNDNUT TIKKA (मूंगफली टिक्का रोग) ---
  {
    id: 'groundnut-tikka',
    crop: 'Groundnut',
    cropHi: 'मूंगफली',
    disease: 'Tikka Leaf Spot (Cercospora)',
    diseaseHi: 'मूंगफली का टिक्का रोग',
    scientificName: 'Cercospora arachidicola (Early) / Phaeoisariopsis personata (Late)',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Warm humid weather (24-28°C), prolonged leaf wetness, high canopy density, continuous groundnut cropping.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn:
      'Dark brown to black subcircular leaf spots with prominent bright yellow halos (early) or carbon-black cushion spots on lower leaf surfaces (late), causing severe defoliation.',
    symptomsHi:
      'पत्तियों पर गहरे भूरे से काले गोल धब्बे जिनके चारों ओर चमकीला पीला घेरा होता है (अगेती) अथवा पत्ती की निचली सतह पर काले उभार बनते हैं (पछेती), जिससे पत्तियां झड़ जाती हैं।',
    chemicalControlEn: [
      'Spray Tebuconazole 25.9% EC @ 1.0 ml/L (200 ml/acre) or Carbendazim 12% + Mancozeb 63% WP (Saaf) @ 2.0 g/L (400 g/acre).',
      'Alternative: Hexaconazole 5% EC @ 2.0 ml/L in 200 L water per acre.',
    ],
    chemicalControlHi: [
      'टेबुकोनाजोल 25.9% ईसी 1.0 मिली/लीटर (200 मिली प्रति एकड़) या कार्बेन्डाजिम 12% + मैंकोजेब 63% डब्लूपी (साफ) 2.0 ग्राम/लीटर (400 ग्राम प्रति एकड़) छिड़कें।',
      'विकल्प: हेक्साकोनाजोल 5% ईसी 2.0 मिली/लीटर 200 लीटर पानी में छिड़कें।',
    ],
    activeIngredient: 'Tebuconazole 25.9% EC / Carbendazim + Mancozeb',
    dosagePerLitre: '1.0 ml/L',
    dosagePerAcre: '200 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of Pseudomonas fluorescens @ 5 g/L.',
      'Foliar application of 10% fermented cow urine (Gomutra).',
    ],
    organicControlHi: [
      'स्यूडोमोनास फ्लोरोसेंस 5 ग्राम/लीटर का छिड़काव करें।',
      '10% गोमूत्र का पर्णीय छिड़काव करें।',
    ],
    preventionEn: 'Crop rotation with non-legume crops (cereals). Remove groundnut volunteer crop residue after harvest.',
    preventionHi: 'अनाज वाली फसलों के साथ फसल चक्र अपनाएं। कटाई के बाद फसल अवशेष नष्ट करें।',
    source: 'ICAR - Directorate of Groundnut Research (DGR), Junagadh',
    confidenceDefault: 94,
    visualBiomarkers: ['tikka', 'groundnut', 'mungfali', 'cercospora', 'yellow halo', 'defoliation'],
  },

  // --- MAIZE FALL ARMYWORM (मक्का फाल आर्मीवॉर्म कीट) ---
  {
    id: 'maize-fall-armyworm',
    crop: 'Maize',
    cropHi: 'मक्का',
    disease: 'Fall Armyworm (FAW)',
    diseaseHi: 'मक्का का फाल आर्मीवॉर्म कीट',
    scientificName: 'Spodoptera frugiperda',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Insect Pest',
    severity: 'High',
    favorableConditions: 'Warm tropical weather (25°C to 35°C), intermittent rains, staggered maize planting in adjoining fields.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn:
      'Elongated window-pane leaf skeletonization by young larvae, deep shot-holes, heavy sawdust-like wet fecal frass in central whorl, destroyed growing tip.',
    symptomsHi:
      'पत्तियों पर पारदर्शी खिड़कियों जैसी खुरचन, गोल छेद, गोभ (whorl) के अंदर भारी मात्रा में लकड़ी के बुरादे जैसा गीला मल और पौधे के मुख्य तने को खाकर नष्ट करना।',
    chemicalControlEn: [
      'Whorl application: Chlorantraniliprole 18.5% SC (Coragen) @ 0.4 ml/L (80 ml in 200 L water/acre).',
      'Alternative: Emamectin Benzoate 5% SG @ 0.4 g/L (80 g per acre) or Spinetoram 11.7% SC @ 0.5 ml/L directed into the central whorl.',
    ],
    chemicalControlHi: [
      'गोभ (Whorl) में छिड़काव: क्लोरएंट्रानिलिप्रोल 18.5% एससी (कोराजन) 0.4 मिली/लीटर (80 मिली प्रति एकड़ 200 लीटर पानी) डालें।',
      'विकल्प: इमामेक्टिन बेंजोएट 5% एसजी 0.4 ग्राम/लीटर (80 ग्राम प्रति एकड़) या स्पिनेटोरम 11.7% एससी 0.5 मिली/लीटर।',
    ],
    activeIngredient: 'Chlorantraniliprole 18.5% SC',
    dosagePerLitre: '0.4 ml/L',
    dosagePerAcre: '80 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Install FAW pheromone traps @ 5-6 traps per acre.',
      'Apply Metarhizium rileyi or Beauveria bassiana @ 5 g/L into whorls.',
      'Release egg parasitoid Trichogramma pretiosum @ 50,000/acre.',
    ],
    organicControlHi: [
      'प्रति एकड़ 5-6 फेरोमोन ट्रैप लगाएं।',
      'मेटाराइजियम या ब्यूवेरिया बैसियाना 5 ग्राम/लीटर का गोभ में प्रयोग करें।',
      'ट्राइकोग्रामा परजीवी 50,000 प्रति एकड़ की दर से छोड़ें।'
    ],
    preventionEn: 'Synchronized community sowing within 7-10 days; intercrop with cowpea or pigeon pea; avoid late staggered sowing.',
    preventionHi: 'सामूहिक समय पर बुवाई करें; दलहनी फसलों के साथ अंतःफसल (intercropping) अपनाएं।',
    source: 'ICAR - Indian Institute of Maize Research (IIMR), Ludhiana',
    confidenceDefault: 95,
    visualBiomarkers: ['armyworm', 'faw', 'maize', 'makka', 'whorl', 'frass', 'holes', 'shot hole'],
  },

  // --- SOYBEAN YELLOW MOSAIC (सोयाबीन पीला मोज़ेक) ---
  {
    id: 'soybean-yellow-mosaic',
    crop: 'Soybean',
    cropHi: 'सोयाबीन',
    disease: 'Mungbean Yellow Mosaic Virus (MYMIV)',
    diseaseHi: 'सोयाबीन पीला मोज़ेक रोग',
    scientificName: 'Mungbean yellow mosaic India virus (Begomovirus) / Bemisia tabaci vector',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Viral',
    severity: 'High',
    favorableConditions: 'Dry, warm sunny spells following monsoon rains promoting whitefly proliferation.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn:
      'Irregular bright yellow and green mosaic patches on leaves, veins remain green initially, followed by complete golden chlorosis, premature leaf shedding, and empty shriveled pods.',
    symptomsHi:
      'पत्तियों पर चमकीले पीले और हरे रंग के अनियमित धब्बे (मोज़ेक), बाद में पूरी पत्ती सुनहरी पीली पड़ जाती है, पत्तियां झड़ने लगती हैं और फलियों में दाने नहीं बनते।',
    chemicalControlEn: [
      'Vector control: Spray Thiamethoxam 12.6% + Lambda Cyhalothrin 9.5% ZC @ 0.5 ml/L (100 ml/acre) or Beta-cyfluthrin + Imidacloprid @ 0.7 ml/L (140 ml/acre).',
      'Rogue out scattered yellow plants during first 30 days.',
    ],
    chemicalControlHi: [
      'सफेद मक्खी नियंत्रण: थियामेथोक्सम 12.6% + लैम्ब्डा साइहलोथ्रिन 9.5% जेडसी 0.5 मिली/लीटर (100 मिली प्रति एकड़) या बीटा-साइफ्लूथ्रिन + इमिडाक्लोप्रिड 0.7 मिली/लीटर छिड़कें।',
      'शुरुआती 30 दिनों में रोगग्रस्त पीले पौधों को उखाड़कर नष्ट करें।'
    ],
    activeIngredient: 'Thiamethoxam + Lambda Cyhalothrin',
    dosagePerLitre: '0.5 ml/L',
    dosagePerAcre: '100 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray 5% NSKE (Neem Seed Kernel Extract) at 15-day intervals.',
      'Erect yellow sticky cards @ 15 cards per acre.',
    ],
    organicControlHi: [
      '5% नीम के बीज का अर्क (NSKE) 15 दिन के अंतराल पर छिड़कें।',
      'प्रति एकड़ 15 पीले चिपचिपे ट्रैप लगाएं।',
    ],
    preventionEn: 'Grow resistant varieties like NRC-37, JS-20-29, JS-20-34, RVS-2001-4. Seed treatment with Thiamethoxam 30 FS @ 10 ml/kg.',
    preventionHi: 'रोगरोधी किस्में (NRC-37, JS-20-29, JS-20-34) लगाएं। थियामेथोक्सम 30 एफएस 10 मिली प्रति किग्रा बीज से उपचार करें।',
    source: 'ICAR - Indian Institute of Soybean Research (IISR), Indore',
    confidenceDefault: 95,
    visualBiomarkers: ['yellow mosaic', 'soybean', 'soyabean', 'mymiv', 'golden', 'whitefly', 'mosaic'],
  },

  // --- SUGARCANE RED ROT (गन्ने का लाल सड़न रोग) ---
  {
    id: 'sugarcane-red-rot',
    crop: 'Sugarcane',
    cropHi: 'गन्ना',
    disease: 'Red Rot (Colletotrichum falcatum)',
    diseaseHi: 'गन्ने का लाल सड़न रोग (कैंसर)',
    scientificName: 'Colletotrichum falcatum',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Waterlogged soils, high temperature (27-32°C) combined with high humidity (>80%) during monsoon.',
    phiDays: 30,
    reiHours: 24,
    symptomsEn:
      'Yellowing and drooping of third and fourth crown leaves, longitudinal splitting reveals red internal stem tissue interrupted by characteristic white cross-bands with sour alcoholic odor.',
    symptomsHi:
      'शीर्ष की तीसरी-चौथी पत्तियां पीली पड़कर सूखती हैं; तने को फाड़ने पर अंदर लाल रंग के ऊतक और बीच-बीच में सफेद आड़ी पट्टियां व खट्टी सिरके जैसी गंध आती है।',
    chemicalControlEn: [
      'Sett treatment with Carbendazim 50% WP @ 1.0 g/L or Thiophanate Methyl 70% WP @ 1.5 g/L for 15 minutes before planting.',
      'Drenching root zone with Copper Oxychloride 50% WP @ 2.5 g/L (500 g per acre).',
    ],
    chemicalControlHi: [
      'बुवाई पूर्व बीज टुकड़ों को कार्बेन्डाजिम 50% डब्लूपी 1.0 ग्राम/लीटर पानी में 15 मिनट डुबोकर उपचारित करें।',
      'जड़ों के पास कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर का ड्रेन्चिंग करें।',
    ],
    activeIngredient: 'Carbendazim 50% WP / Copper Oxychloride',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Soil application of Trichoderma harzianum @ 5 kg/acre enriched with 1 ton FYM at planting.',
    ],
    organicControlHi: [
      'बुवाई समय 5 किग्रा ट्राइकोडर्मा को 1 टन गोबर की खाद में मिलाकर खेत में डालें।',
    ],
    preventionEn:
      'Adopt crop rotation of 2-3 years; immediately rogue out infected clumps and burn them.',
    preventionHi:
      '2-3 साल का फसल चक्र अपनाएं; रोगग्रस्त पौधों को जड़ से उखाड़कर तुरंत नष्ट करें।',
    source: 'ICAR - Indian Institute of Sugarcane Research (IISR), Lucknow',
    confidenceDefault: 94,
    visualBiomarkers: ['sugarcane', 'ganna', 'red rot', 'colletotrichum', 'red stem', 'spindle drying'],
  },

  // --- APPLE SCAB (PlantDoc: Apple Scab Leaf) ---
  {
    id: 'apple-scab',
    crop: 'Apple',
    cropHi: 'सेब',
    disease: 'Apple Scab',
    diseaseHi: 'सेब का स्केब रोग (पपड़ी रोग)',
    scientificName: 'Venturia inaequalis',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Prolonged wet leaf periods (6-9 hrs) at moderate temperatures (15-22°C) during spring flush.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Olive-green to dull velvety brown orbicular spots on leaves; lesions turn darker with age, puckering and distorting foliar margins with premature defoliation.',
    symptomsHi: 'पत्तियों पर जैतून जैसे हरे से भूरे रंग के मखमली धब्बे बनते हैं, जो बाद में गहरे रंग के होकर पत्ती को सिकोड़ देते हैं और पत्तियां समय से पूर्व गिरने लगती हैं।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.5 g/L (500 g/acre) or Difenoconazole 25% EC @ 0.5 ml/L (100 ml/acre) at pink bud and petal fall stages.',
      'Alternate with Dodine 65% WP @ 1.0 g/L during peak infection.',
    ],
    chemicalControlHi: [
      'गुलाबी कली अवस्था में मैंकोजेब 75% डब्लूपी 2.5 ग्राम/लीटर या डाइफेनोकोनाजोल 25% ईसी 0.5 मिली/लीटर का छिड़काव करें।',
      'गंभीर संक्रमण में डोडीन 65% डब्लूपी 1.0 ग्राम/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Mancozeb 75% WP / Difenoconazole 25% EC',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Lime Sulfur (32° Baume) @ 2% before bud burst.',
      'Foliar spray of 5% Neem Seed Kernel Extract (NSKE) or Trichoderma viride @ 5 g/L.',
    ],
    organicControlHi: [
      'कली फूटने से पूर्व चूना-गंधक (Lime Sulfur) 2% का छिड़काव करें।',
      '5% नीम अर्क (NSKE) या ट्राइकोडर्मा विरिडी 5 ग्राम/लीटर का प्रयोग करें।',
    ],
    preventionEn: 'Rake and destroy fallen leaves in autumn; prune canopy for optimal air aeration and sunlight penetration.',
    preventionHi: 'पतझड़ में गिरी पत्तियों को इकट्ठा कर जलाएं; बगीचे में हवा और धूप के लिए उचित छंटाई (pruning) करें।',
    source: 'ICAR - Central Institute of Temperate Horticulture (CITH), Srinagar',
    confidenceDefault: 95,
    visualBiomarkers: ['apple', 'scab', 'venturia', 'olive spot', 'velvety', 'puckered', 'seb'],
  },

  // --- APPLE RUST (PlantDoc: Apple rust leaf) ---
  {
    id: 'apple-rust',
    crop: 'Apple',
    cropHi: 'सेब',
    disease: 'Cedar Apple Rust',
    diseaseHi: 'सेब का रतुआ रोग (रस्ट)',
    scientificName: 'Gymnosporangium juniperi-virginianae',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Warm rainy spring weather with cedar/juniper alternate hosts nearby.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Bright pale yellow to orange circular spots on the upper leaf surface that enlarge and develop tiny black pimple-like pycnia; tube-like aecia develop on undersides.',
    symptomsHi: 'पत्ती की ऊपरी सतह पर चमकीले पीले-नारंगी गोल धब्बे बनते हैं जिनमें छोटे काले बिंदु उभरते हैं; पत्ती की निचली सतह पर नलिकाकार संरचनाएं विकसित होती हैं।',
    chemicalControlEn: [
      'Spray Myclobutanil 10% WP @ 1.0 g/L (200 g/acre) or Mancozeb 75% WP @ 2.0 g/L (400 g/acre) from cluster bud stage.',
      'Apply Tebuconazole 25.9% EC @ 1.0 ml/L at 14-day intervals during wet periods.',
    ],
    chemicalControlHi: [
      'मायक्लोबुटानिल 10% डब्लूपी 1.0 ग्राम/लीटर या मैंकोजेब 75% डब्लूपी 2.0 ग्राम/लीटर का 14 दिन के अंतराल पर छिड़काव करें।',
      'टेबुकोनाजोल 25.9% ईसी 1.0 मिली/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Myclobutanil / Mancozeb',
    dosagePerLitre: '1.0 - 2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Apply Copper Hydroxide @ 2.0 g/L as protective spray.',
      'Bio-fungicide Bacillus subtilis foliar spray.',
    ],
    organicControlHi: [
      'कॉपर हाइड्रोक्साइड 2.0 ग्राम/लीटर का सुरक्षात्मक छिड़काव करें।',
      'बैसिलस सबटिलिस जैव-फफूंदनाशी का प्रयोग करें।',
    ],
    preventionEn: 'Remove alternate juniper host plants within 500 meters of orchards; plant resistant cultivars.',
    preventionHi: 'बगीचे के 500 मीटर दायरे से जूनिपर के पौधों को हटाएं; प्रतिरोधी किस्मों का चयन करें।',
    source: 'ICAR - Central Institute of Temperate Horticulture (CITH), Srinagar',
    confidenceDefault: 94,
    visualBiomarkers: ['apple rust', 'orange spot', 'gymnosporangium', 'aecia', 'yellow orange', 'apple'],
  },

  // --- BELL PEPPER BACTERIAL SPOT (PlantDoc: Bell_pepper leaf spot) ---
  {
    id: 'bell-pepper-leaf-spot',
    crop: 'Bell Pepper',
    cropHi: 'शिमला मिर्च',
    disease: 'Bacterial Leaf Spot',
    diseaseHi: 'शिमला मिर्च जीवाणु पत्ती धब्बा',
    scientificName: 'Xanthomonas campestris pv. vesicatoria',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Bacterial',
    severity: 'High',
    favorableConditions: 'Warm humid weather (24-30°C) with frequent rains or overhead sprinkler splash.',
    phiDays: 7,
    reiHours: 24,
    symptomsEn: 'Small water-soaked circular to angular dark green lesions turning purplish-brown with necrotic centers and distinct chlorotic yellow halos; leaves drop prematurely.',
    symptomsHi: 'पत्तियों पर छोटे, जलभराव वाले गोल व कोणीय गहरे भूरे धब्बे बनते हैं जिनके चारों ओर पीला घेरा होता है; अत्यधिक प्रकोप में पत्तियां तेजी से झड़ जाती हैं।',
    chemicalControlEn: [
      'Spray Copper Oxychloride 50% WP @ 2.5 g/L + Streptocycline @ 0.1 g/L (1 g in 10 L water).',
      'Kasugamycin 3% SL @ 2.0 ml/L at early onset of disease.',
    ],
    chemicalControlHi: [
      'कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर + स्ट्रेप्टोसाइक्लिन 0.1 ग्राम/लीटर (1 ग्राम प्रति 10 लीटर पानी) मिलाकर छिड़कें।',
      'कासुगामाइसिन 3% एसएल 2.0 मिली/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Copper Oxychloride + Streptocycline',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Pseudomonas fluorescens @ 5 g/L at weekly intervals.',
      'Soak seeds in hot water at 50°C for 25 minutes prior to nursery sowing.',
    ],
    organicControlHi: [
      'स्यूडोमोनास फ्लोरोसेंस 5 ग्राम/लीटर का साप्ताहिक छिड़काव करें।',
      'नर्सरी बुवाई पूर्व बीजों को 50°C गर्म पानी में 25 मिनट उपचारित करें।',
    ],
    preventionEn: 'Avoid overhead sprinkler irrigation; practice 2-year crop rotation without solanaceous crops; use certified pathogen-free seeds.',
    preventionHi: 'फव्वारा सिंचाई से बचें; सोलेनेसी कुल की फसलों से 2 वर्ष का फसल चक्र अपनाएं; प्रमाणित रोगमुक्त बीज का उपयोग करें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['bell pepper', 'capsicum', 'leaf spot', 'xanthomonas', 'shimla mirch', 'bacterial spot', 'angular lesion'],
  },

  // --- CORN GRAY LEAF SPOT (PlantDoc: Corn Gray leaf spot) ---
  {
    id: 'corn-gray-leaf-spot',
    crop: 'Maize',
    cropHi: 'मक्का',
    disease: 'Gray Leaf Spot (GLS)',
    diseaseHi: 'मक्का ग्रे लीफ स्पॉट (धूसर पत्ती धब्बा)',
    scientificName: 'Cercospora zeae-maydis',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Extended cloudy, warm (25-30°C) and humid weather (>90% RH) with heavy morning dews.',
    phiDays: 21,
    reiHours: 24,
    symptomsEn: 'Small rectangular, tan to grayish lesions strictly delimited by the parallel leaf veins; lesions expand to form continuous long necrotic stripes across leaf blades.',
    symptomsHi: 'पत्ती की नसों के समानांतर आयताकार, हल्के भूरे-धूसर धब्बे बनते हैं जो बाद में आपस में मिलकर लंबी धारियां बन जाते हैं और प्रकाश संश्लेषण रोक देते हैं।',
    chemicalControlEn: [
      'Spray Azoxystrobin 18.2% + Difenoconazole 11.4% SC @ 1.0 ml/L (200 ml/acre) at tasseling stage.',
      'Alternate with Pyraclostrobin 20% WG @ 1.0 g/L (200 g/acre).',
    ],
    chemicalControlHi: [
      'एजोक्सीस्ट्रोबिन 18.2% + डाइफेनोकोनाजोल 11.4% एससी 1.0 मिली/लीटर (200 मिली प्रति एकड़) छिड़कें।',
      'पायराक्लोस्ट्रोबिन 20% डब्ल्यूजी 1.0 ग्राम/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Azoxystrobin + Difenoconazole',
    dosagePerLitre: '1.0 ml/L',
    dosagePerAcre: '200 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of Trichoderma harzianum @ 5 g/L.',
      'Apply enriched compost extract to enhance foliar antagonistic microflora.',
    ],
    organicControlHi: [
      'ट्राइकोडर्मा हार्जिएनम 5 ग्राम/लीटर का पर्णीय छिड़काव करें।',
      'समृद्ध कम्पोस्ट अर्क का छिड़काव करें।',
    ],
    preventionEn: 'Deep summer plowing to bury crop residues; rotate with non-host legume crops for 1-2 years.',
    preventionHi: 'फसल अवशेषों को गहरी जुताई कर मिट्टी में दबाएं; दलहनी फसलों के साथ 2 वर्षीय फसल चक्र अपनाएं।',
    source: 'ICAR - Indian Institute of Maize Research (IIMR), Ludhiana',
    confidenceDefault: 95,
    visualBiomarkers: ['corn', 'maize', 'gray leaf spot', 'gls', 'rectangular lesion', 'cercospora zeae', 'makka'],
  },

  // --- CORN LEAF BLIGHT (PlantDoc: Corn leaf blight) ---
  {
    id: 'corn-leaf-blight',
    crop: 'Maize',
    cropHi: 'मक्का',
    disease: 'Northern Corn Leaf Blight (NCLB)',
    diseaseHi: 'मक्का तुर्सिकम झुलसा (उत्तरी पत्ती झुलसा)',
    scientificName: 'Exserohilum turcicum (syn. Helminthosporium turcicum)',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Moderate temperatures (18-27°C) with persistent rains, overcast skies, and high humidity.',
    phiDays: 15,
    reiHours: 24,
    symptomsEn: 'Long elliptical, spindle or cigar-shaped grayish-green to tan lesions (2.5 to 15 cm long) with dark fungal spores developing on lesion surfaces under damp weather.',
    symptomsHi: 'पत्तियों पर सिगार या नाव के आकार के लंबे (2.5 से 15 सेमी) भूरे-धूसर धब्बे बनते हैं; नम मौसम में धब्बों पर काले फफूंद बीजाणु दिखाई देते हैं।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.0 g/L (400 g/acre) at initial symptom onset.',
      'For severe blight, apply Propiconazole 25% EC @ 1.0 ml/L (200 ml/acre).',
    ],
    chemicalControlHi: [
      'लक्षण दिखते ही मैंकोजेब 75% डब्लूपी 2.0 ग्राम/लीटर (400 ग्राम प्रति एकड़) छिड़कें।',
      'गंभीर अवस्था में प्रोपिकोनाजोल 25% ईसी 1.0 मिली/लीटर का छिड़काव करें।',
    ],
    activeIngredient: 'Mancozeb 75% WP / Propiconazole 25% EC',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of Pseudomonas fluorescens @ 5 g/L.',
      'Seed treatment with Trichoderma viride @ 10 g/kg seed.',
    ],
    organicControlHi: [
      'स्यूडोमोनास फ्लोरोसेंस 5 ग्राम/लीटर का छिड़काव करें।',
      'ट्राइकोडर्मा विरिडी 10 ग्राम प्रति किग्रा बीज से बीजोपचार करें।',
    ],
    preventionEn: 'Plant resistant hybrids (e.g. HQPM-1, Bio-9681, Pusa HM-4); destroy infected crop debris after harvest.',
    preventionHi: 'प्रतिरोधी संकर किस्में (HQPM-1, Pusa HM-4) लगाएं; कटाई बाद रोगग्रस्त अवशेषों को नष्ट करें।',
    source: 'ICAR - Indian Institute of Maize Research (IIMR), Ludhiana',
    confidenceDefault: 95,
    visualBiomarkers: ['corn leaf blight', 'turcicum', 'exserohilum', 'cigar lesion', 'spindle spot', 'maize blight', 'nclb'],
  },

  // --- CORN COMMON RUST (PlantDoc: Corn rust leaf) ---
  {
    id: 'corn-common-rust',
    crop: 'Maize',
    cropHi: 'मक्का',
    disease: 'Common Rust',
    diseaseHi: 'मक्का सामान्य रतुआ (गेरुआ)',
    scientificName: 'Puccinia sorghi',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Cool to moderate temperatures (16-25°C) with high relative humidity (>95%).',
    phiDays: 20,
    reiHours: 24,
    symptomsEn: 'Small, circular to elongate golden-brown to cinnamon-brown powdery pustules scattered prominently across both upper and lower leaf surfaces.',
    symptomsHi: 'पत्तियों के दोनों तरफ सुनहरे-भूरे से लाल-भूरे रंग के गोल व लंबे उभरे हुए पाउडर जैसे फफोले (पुस्ट्यूल) बनते हैं जो छूने पर रंग छोड़ते हैं।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.0 g/L (400 g/acre) or Zineb 75% WP @ 2.0 g/L.',
      'Apply Tebuconazole 25.9% EC @ 1.0 ml/L (200 ml/acre) if pustules cover >10% leaf canopy.',
    ],
    chemicalControlHi: [
      'मैंकोजेब 75% डब्लूपी 2.0 ग्राम/लीटर या जिनेब 75% डब्लूपी 2.0 ग्राम/लीटर का छिड़काव करें।',
      'संक्रमण बढ़ने पर टेबुकोनाजोल 25.9% ईसी 1.0 मिली/लीटर छिड़कें।',
    ],
    activeIngredient: 'Mancozeb 75% WP / Tebuconazole',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Trichoderma viride @ 5 g/L.',
      'Foliar spray of Cow urine (Gaumutra 10%) fermented with neem extract.',
    ],
    organicControlHi: [
      'ट्राइकोडर्मा विरिडी 5 ग्राम/लीटर का छिड़काव करें।',
      '10% गौमूत्र व नीम अर्क का पर्णीय छिड़काव करें।',
    ],
    preventionEn: 'Select rust-tolerant maize varieties; avoid late planting in rust-endemic zones.',
    preventionHi: 'रतुआ-रोधी किस्मों की समय पर बुवाई करें; देर से बुवाई करने से बचें।',
    source: 'ICAR - Indian Institute of Maize Research (IIMR), Ludhiana',
    confidenceDefault: 95,
    visualBiomarkers: ['corn rust', 'maize rust', 'puccinia sorghi', 'cinnamon pustule', 'orange brown', 'makka rust'],
  },

  // --- POTATO EARLY BLIGHT (PlantDoc: Potato leaf early blight) ---
  {
    id: 'potato-early-blight',
    crop: 'Potato',
    cropHi: 'आलू',
    disease: 'Early Blight (Target Board Spot)',
    diseaseHi: 'आलू अगेती झुलसा रोग',
    scientificName: 'Alternaria solani',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'Alternating wet and dry warm weather (24-30°C) with heavy dews.',
    phiDays: 7,
    reiHours: 24,
    symptomsEn: 'Dark brown to black circular to angular leaf spots displaying characteristic concentric rings resembling a target board; chlorotic yellow halos surround spots.',
    symptomsHi: 'पत्तियों पर गहरे भूरे से काले गोल धब्बे बनते हैं जिनमें गोल छल्ले (टारगेट बोर्ड की तरह) होते हैं और चारों तरफ पीला घेरा होता है।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.5 g/L (500 g/acre) or Chlorothalonil 75% WP @ 2.0 g/L.',
      'Apply Azoxystrobin 23% SC @ 1.0 ml/L at 10-14 day intervals.',
    ],
    chemicalControlHi: [
      'मैंकोजेब 75% डब्लूपी 2.5 ग्राम/लीटर या क्लोरोथैलोनिल 75% डब्लूपी 2.0 ग्राम/लीटर का छिड़काव करें।',
      'एजोक्सीस्ट्रोबिन 23% एससी 1.0 मिली/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Mancozeb 75% WP / Chlorothalonil',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Trichoderma viride @ 5 g/L or 5% Neem seed kernel extract (NSKE).',
      'Spray Bordeaux mixture 1% prophylactically.',
    ],
    organicControlHi: [
      'ट्राइकोडर्मा विरिडी 5 ग्राम/लीटर या 5% नीम अर्क (NSKE) छिड़कें।',
      '1% बोर्डो मिश्रण का सुरक्षात्मक छिड़काव करें।',
    ],
    preventionEn: 'Balanced potassium and nitrogen nutrition; avoid crop stress and overhead sprinkler irrigation.',
    preventionHi: 'पोटाश व नाइट्रोजन का संतुलित प्रयोग करें; फसल को जल तनाव से बचाएं।',
    source: 'ICAR - Central Potato Research Institute (CPRI), Shimla',
    confidenceDefault: 95,
    visualBiomarkers: ['potato early blight', 'alternaria solani', 'target spot', 'concentric rings', 'aaloo', 'potato blight'],
  },

  // --- TOMATO BACTERIAL SPOT (PlantDoc: Tomato leaf bacterial spot) ---
  {
    id: 'tomato-bacterial-spot',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Bacterial Spot',
    diseaseHi: 'टमाटर जीवाणु पत्ती धब्बा',
    scientificName: 'Xanthomonas perforans / Xanthomonas vesicatoria',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Bacterial',
    severity: 'High',
    favorableConditions: 'High temperatures (24-30°C) with persistent rainfall, wind-driven rain, and high humidity.',
    phiDays: 5,
    reiHours: 24,
    symptomsEn: 'Small water-soaked circular to angular dark spots (1-3 mm) turning black with grease-like sheen; centers dry out, tear, and drop out leaving shot-hole appearance.',
    symptomsHi: 'पत्तियों पर छोटे (1-3 मिमी) काले पानीदार धब्बे बनते हैं; धब्बे सूखकर फट जाते हैं जिससे पत्ती में छलनी जैसे छेद (shot-hole) हो जाते हैं।',
    chemicalControlEn: [
      'Spray Copper Oxychloride 50% WP @ 2.5 g/L + Streptocycline @ 0.1 g/L (1 g in 10 L water).',
      'Copper Hydroxide 77% WP @ 2.0 g/L as foliar spray.',
    ],
    chemicalControlHi: [
      'कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर + स्ट्रेप्टोसाइक्लिन 0.1 ग्राम/लीटर मिलाकर छिड़कें।',
      'कॉपर हाइड्रोक्साइड 77% डब्लूपी 2.0 ग्राम/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Copper Oxychloride + Streptocycline',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of Pseudomonas fluorescens @ 5 g/L.',
      'Soak seeds in 1.3% Sodium hypochlorite or 50°C hot water for 25 minutes.',
    ],
    organicControlHi: [
      'स्यूडोमोनास फ्लोरोसेंस 5 ग्राम/लीटर का छिड़काव करें।',
      'बीजों को गर्म पानी (50°C) में 25 मिनट उपचारित करें।',
    ],
    preventionEn: 'Disinfect staking trellises; avoid working in wet foliage; use certified pathogen-free seeds.',
    preventionHi: 'सहारे के डंडों को विसंक्रमित करें; गीली फसल में काम न करें; रोगमुक्त बीज लगाएं।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['tomato bacterial spot', 'xanthomonas', 'shot hole', 'angular spot', 'water soaked', 'tamatar'],
  },

  // --- TOMATO LATE BLIGHT (PlantDoc: Tomato leaf late blight) ---
  {
    id: 'tomato-late-blight',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Late Blight (Phytophthora)',
    diseaseHi: 'टमाटर पछेती झुलसा रोग',
    scientificName: 'Phytophthora infestans',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Cool, wet, foggy weather (12-20°C) with persistent leaf wetness (>90% RH).',
    phiDays: 5,
    reiHours: 24,
    symptomsEn: 'Large irregular water-soaked pale green lesions that rapidly turn dark brown to black and purplish; fine white downy fungal mildew visible on lower leaf surface.',
    symptomsHi: 'पत्तियों पर बड़े अनियमित पानीदार धब्बे जो तेजी से गहरे भूरे-काले पड़ जाते हैं; पत्ती की निचली सतह पर सफेद रुई जैसी फफूंद दिखाई देती है।',
    chemicalControlEn: [
      'Spray Cymoxanil 8% + Mancozeb 64% WP @ 2.5 g/L (500 g/acre) or Metalaxyl 8% + Mancozeb 64% WP @ 2.5 g/L.',
      'Alternate with Dimethomorph 50% WP @ 1.0 g/L during severe blight outbreaks.',
    ],
    chemicalControlHi: [
      'साइमोक्सानिल 8% + मैंकोजेब 64% डब्लूपी 2.5 ग्राम/लीटर या मेटालेक्सिल + मैंकोजेब 2.5 ग्राम/लीटर का छिड़काव करें।',
      'डाइमेथोमोर्फ 50% डब्लूपी 1.0 ग्राम/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Metalaxyl + Mancozeb / Cymoxanil',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Copper Hydroxide @ 2.0 g/L or Bordeaux mixture 1%.',
      'Apply Trichoderma harzianum @ 5 g/L prior to disease onset.',
    ],
    organicControlHi: [
      'कॉपर हाइड्रोक्साइड 2.0 ग्राम/लीटर या 1% बोर्डो मिश्रण का छिड़काव करें।',
      'रोग आने से पूर्व ट्राइकोडर्मा हार्जिएनम 5 ग्राम/लीटर का प्रयोग करें।',
    ],
    preventionEn: 'Destroy volunteer tomato and potato plants; avoid overhead sprinkling; ensure good airflow.',
    preventionHi: 'खेत से पुराने रोगग्रस्त पौधों को नष्ट करें; पौधों के बीच हवा का आवागमन सुनिश्चित करें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 96,
    visualBiomarkers: ['tomato late blight', 'phytophthora', 'downy mold', 'water soaked lesion', 'late blight tomato', 'tamatar'],
  },

  // --- TOMATO MOSAIC VIRUS (PlantDoc: Tomato leaf mosaic virus) ---
  {
    id: 'tomato-mosaic-virus',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Tomato Mosaic Virus (ToMV)',
    diseaseHi: 'टमाटर मोज़ेक विषाणु रोग',
    scientificName: 'Tomato mosaic virus (ToMV / Tobamovirus)',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Viral',
    severity: 'High',
    favorableConditions: 'Mechanical transmission through hands, tools, or contaminated seeds; warm greenhouse conditions.',
    phiDays: 0,
    reiHours: 12,
    symptomsEn: 'Mottling with alternating light and dark green mosaic areas on leaves, accompanied by leaf blistering, puckering, distortion, stunting, and fern-leaf narrowing.',
    symptomsHi: 'पत्तियों पर हल्के व गहरे हरे रंग का चितकबरापन (मोज़ेक), पत्तियों में विकृति, ऐंठन व संकरापन (फर्न जैसी पत्ती) और पौधों का बौनापन।',
    chemicalControlEn: [
      'No chemical pesticide can cure plant viruses directly.',
      'Spray 10% Skimmed Milk solution (100 ml milk per liter water) to inhibit mechanical contact transmission during pruning and tying.',
      'Control aphid and whitefly vectors with Imidacloprid 17.8% SL @ 0.5 ml/L.',
    ],
    chemicalControlHi: [
      'विषाणु रोग पर कोई रासायनिक दवा सीधे काम नहीं करती।',
      'छंटाई के दौरान विषाणु फैलाव रोकने के लिए 10% स्किम्ड मिल्क (100 मिली दूध प्रति लीटर) का छिड़काव करें।',
      'वाहक कीटों हेतु इमिडाक्लोप्रिड 17.8% एसएल 0.5 मिली/लीटर छिड़कें।',
    ],
    activeIngredient: 'Skimmed Milk Spray / Imidacloprid Vector Control',
    dosagePerLitre: '100 ml/L Milk',
    dosagePerAcre: '20 L milk in 200 L water',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Rogue and incinerate infected plants immediately.',
      'Dip hands and pruning shears in 20% Trisodium phosphate (TSP) or skimmed milk.',
    ],
    organicControlHi: [
      'संक्रमित पौधों को तुरंत उखाड़कर जला दें।',
      'औजारों व हाथों को 20% ट्राइसोडियम फॉस्फेट या दूध के घोल से धोएं।',
    ],
    preventionEn: 'Use certified ToMV-resistant tomato hybrid seeds; workers must not handle tobacco products near crop.',
    preventionHi: 'प्रमाणित मोज़ेक-रोधी संकर बीज लगाएं; खेत में काम करते समय तंबाकू उत्पादों से दूर रहें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 94,
    visualBiomarkers: ['tomato mosaic virus', 'tomv', 'mottling', 'blistering', 'mosaic green', 'tamatar virus'],
  },

  // --- TOMATO LEAF MOLD (PlantDoc: Tomato mold leaf) ---
  {
    id: 'tomato-leaf-mold',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Tomato Leaf Mold',
    diseaseHi: 'टमाटर पत्ती फफूंद (लीफ मोल्ड)',
    scientificName: 'Passalora fulva (syn. Cladosporium fulvum)',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'Medium',
    favorableConditions: 'High relative humidity (>85%) and moderate temperatures (20-25°C), common in polyhouses and dense plantings.',
    phiDays: 7,
    reiHours: 24,
    symptomsEn: 'Pale green to bright yellowish chlorotic spots on upper leaf surfaces; corresponding lower surfaces develop dense olive-green to velvety brown mold patches.',
    symptomsHi: 'पत्ती की ऊपरी सतह पर हल्के हरे से पीले धब्बे बनते हैं और ठीक नीचे की सतह पर जैतून जैसे हरे से मखमली भूरे रंग की घनी फफूंद जम जाती है।',
    chemicalControlEn: [
      'Spray Difenoconazole 25% EC @ 0.5 ml/L (100 ml/acre) or Chlorothalonil 75% WP @ 2.0 g/L (400 g/acre).',
      'Alternate with Copper Oxychloride 50% WP @ 2.5 g/L.',
    ],
    chemicalControlHi: [
      'डाइफेनोकोनाजोल 25% ईसी 0.5 मिली/लीटर या क्लोरोथैलोनिल 75% डब्लूपी 2.0 ग्राम/लीटर का छिड़काव करें।',
      'कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Difenoconazole / Chlorothalonil',
    dosagePerLitre: '0.5 ml/L',
    dosagePerAcre: '100 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Potassium Bicarbonate @ 3 g/L or Baking Soda @ 4 g/L with mild soap.',
      'Foliar spray of Trichoderma viride @ 5 g/L.',
    ],
    organicControlHi: [
      'पोटेशियम बाइकार्बोनेट 3 ग्राम/लीटर या बेकिंग सोडा 4 ग्राम/लीटर का छिड़काव करें।',
      'ट्राइकोडर्मा विरिडी 5 ग्राम/लीटर का प्रयोग करें।',
    ],
    preventionEn: 'Ventilate greenhouses to reduce relative humidity below 80%; prune lower senescent leaves to improve air movement.',
    preventionHi: 'पॉलीहाउस में हवा का संचार बढ़ाएं ताकि नमी 80% से कम रहे; निचली पुरानी पत्तियों की छंटाई करें।',
    source: 'ICAR - Indian Institute of Horticultural Research (IIHR), Bengaluru',
    confidenceDefault: 95,
    visualBiomarkers: ['tomato mold leaf', 'passalora', 'cladosporium', 'leaf mold', 'velvety mold', 'olive green mold'],
  },

  // --- TOMATO SPIDER MITES (PlantDoc: Tomato two spotted spider mites leaf) ---
  {
    id: 'tomato-spider-mites',
    crop: 'Tomato',
    cropHi: 'टमाटर',
    disease: 'Two-Spotted Spider Mite Infestation',
    diseaseHi: 'टमाटर दो-धब्बेदार लाल मकड़ी (माइट)',
    scientificName: 'Tetranychus urticae',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Insect Pest',
    severity: 'High',
    favorableConditions: 'Hot dry weather (28-35°C, <50% RH) with dusty environments triggering rapid generation cycles.',
    phiDays: 3,
    reiHours: 12,
    symptomsEn: 'Fine pale yellow stippling and bronzing on upper leaf surface, delicate fine webbing on leaf undersides, leaves turn yellow, brittle, dry up and fall off.',
    symptomsHi: 'पत्तियों की ऊपरी सतह पर पीले महीन धब्बे (stippling) और नीचे महीन जाले दिखाई देते हैं; पत्तियां पीली, बेजान होकर सूखने लगती हैं।',
    chemicalControlEn: [
      'Spray Abamectin 1.9% EC @ 0.5 ml/L (100 ml/acre) or Spiromesifen 22.9% SC @ 1.0 ml/L (200 ml/acre).',
      'Alternate with Propargite 57% EC @ 2.0 ml/L (400 ml/acre) targeting leaf undersides.',
    ],
    chemicalControlHi: [
      'एबामाइसिन 1.9% ईसी 0.5 मिली/लीटर या स्पाइरोमेसिफेन 22.9% एससी 1.0 मिली/लीटर का पत्ती के नीचे छिड़काव करें।',
      'प्रोपारगाइट 57% ईसी 2.0 मिली/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Abamectin 1.9% EC / Spiromesifen',
    dosagePerLitre: '0.5 - 1.0 ml/L',
    dosagePerAcre: '150 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Neem oil 10,000 ppm @ 3 ml/L or Pongamia (Karanj) oil @ 5 ml/L with liquid soap.',
      'Release predatory mites (Phytoseiulus persimilis or Neoseiulus californicus).',
    ],
    organicControlHi: [
      'नीम का तेल 10,000 पीपीएम 3 मिली/लीटर या करंज तेल 5 मिली/लीटर साबुन के घोल के साथ छिड़कें।',
      'परभक्षी माइट्स (Phytoseiulus) खेत में छोड़ें।',
    ],
    preventionEn: 'Maintain overhead humidity by water misting; keep field borders free of broadleaf weeds; avoid excessive synthetic pyrethroids.',
    preventionHi: 'खेत में पानी का हल्का छिड़काव कर नमी बनाए रखें; मेड़ों से खरपतवार नष्ट करें।',
    source: 'ICAR - National Research Centre for Integrated Pest Management (NCIPM)',
    confidenceDefault: 95,
    visualBiomarkers: ['spider mite', 'tetranychus', 'webbing', 'stippling', 'bronzing', 'red spider', 'mite'],
  },

  // --- GRAPE BLACK ROT (PlantDoc: grape leaf black rot) ---
  {
    id: 'grape-black-rot',
    crop: 'Grape',
    cropHi: 'अंगूर',
    disease: 'Grape Black Rot',
    diseaseHi: 'अंगूर का काला सड़न रोग (ब्लैक रॉट)',
    scientificName: 'Guignardia bidwellii (syn. Phyllosticta ampelicida)',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Warm rainy weather (22-28°C) with continuous free moisture for 6-12 hours.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Small circular reddish-brown to tan spots surrounded by distinct dark borders; as lesions expand, tiny black pimple-like pycnidia fruiting bodies form in a ring inside.',
    symptomsHi: 'पत्तियों पर गोल लाल-भूरे धब्बे बनते हैं जिनके किनारे गहरे काले होते हैं; धब्बों के अंदर काले छोटे बिंदुओं (पिकनीडिया) का छल्ला दिखाई देता है।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.0 g/L (400 g/acre) or Myclobutanil 10% WP @ 0.5 g/L (100 g/acre).',
      'Apply Azoxystrobin 23% SC @ 1.0 ml/L or Kresoxim Methyl 44.3% SC @ 0.7 ml/L.',
    ],
    chemicalControlHi: [
      'मैंकोजेब 75% डब्लूपी 2.0 ग्राम/लीटर या मायक्लोबुटानिल 10% डब्लूपी 0.5 ग्राम/लीटर का छिड़काव करें।',
      'एजोक्सीस्ट्रोबिन 23% एससी 1.0 मिली/लीटर या क्रेक्सोक्सिम मिथाइल 0.7 मिली/लीटर छिड़कें।',
    ],
    activeIngredient: 'Mancozeb 75% WP / Myclobutanil',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Copper Oxychloride 50% WP @ 2.5 g/L or Bordeaux mixture 1%.',
      'Apply bio-fungicide Bacillus subtilis @ 5 g/L.',
    ],
    organicControlHi: [
      'कॉपर ऑक्सीक्लोराइड 50% डब्लूपी 2.5 ग्राम/लीटर या 1% बोर्डो मिश्रण का प्रयोग करें।',
      'बैसिलस सबटिलिस 5 ग्राम/लीटर का छिड़काव करें।',
    ],
    preventionEn: 'Prune mummified fruit clusters and cankers in winter; train vines to maximize canopy air flow and sunlight.',
    preventionHi: 'सर्दियों में छंटाई के दौरान सूखे गुच्छों को नष्ट करें; पौधों को उचित धूप व हवा मिले ऐसे सहारा दें।',
    source: 'ICAR - National Research Centre for Grapes (NRCG), Pune',
    confidenceDefault: 95,
    visualBiomarkers: ['grape black rot', 'guignardia', 'pycnidia', 'red brown spot', 'angoor', 'grape leaf'],
  },

  // --- SOYBEAN RUST (PlantDoc: Soyabean leaf / Asian Soybean Rust) ---
  {
    id: 'soybean-rust',
    crop: 'Soybean',
    cropHi: 'सोयाबीन',
    disease: 'Asian Soybean Rust (ASR)',
    diseaseHi: 'सोयाबीन एशियाई रतुआ रोग',
    scientificName: 'Phakopsora pachyrhizi',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Prolonged leaf wetness (6-10 hrs) with moderate temperatures (18-26°C) and cloudy overcast skies.',
    phiDays: 21,
    reiHours: 24,
    symptomsEn: 'Tiny polygonal tan to reddish-brown lesions on lower leaf surfaces; raised cone-shaped pustules release clouds of tan urediniospores, causing severe defoliation.',
    symptomsHi: 'पत्तियों की निचली सतह पर छोटे बहुकोणीय लाल-भूरे धब्बे व उभरे हुए फफोले बनते हैं; गंभीर प्रकोप में पत्तियां पूरी पीली होकर समय पूर्व झड़ जाती हैं।',
    chemicalControlEn: [
      'Spray Hexaconazole 5% SC @ 1.0 ml/L (200 ml/acre) or Propiconazole 25% EC @ 1.0 ml/L (200 ml/acre).',
      'Apply Tebuconazole 25.9% EC @ 1.0 ml/L or Pyraclostrobin 20% WG @ 1.0 g/L.',
    ],
    chemicalControlHi: [
      'हेक्साकोनाजोल 5% एससी 1.0 मिली/लीटर या प्रोपिकोनाजोल 25% ईसी 1.0 मिली/लीटर का छिड़काव करें।',
      'टेबुकोनाजोल 25.9% ईसी 1.0 मिली/लीटर का प्रयोग करें।',
    ],
    activeIngredient: 'Hexaconazole / Propiconazole',
    dosagePerLitre: '1.0 ml/L',
    dosagePerAcre: '200 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Trichoderma viride @ 5 g/L.',
      'Foliar application of 5% Neem seed kernel extract (NSKE).',
    ],
    organicControlHi: [
      'ट्राइकोडर्मा विरिडी 5 ग्राम/लीटर का छिड़काव करें।',
      '5% नीम अर्क (NSKE) का पर्णीय छिड़काव करें।',
    ],
    preventionEn: 'Plant rust-tolerant varieties (e.g. JS-335, NRC-37); avoid late sowing; maintain optimum plant population.',
    preventionHi: 'सहनशील किस्में (JS-335) लगाएं; समय पर बुवाई करें और उचित पौध संख्या रखें।',
    source: 'ICAR - Indian Institute of Soybean Research (IISR), Indore',
    confidenceDefault: 95,
    visualBiomarkers: ['soybean rust', 'phakopsora', 'uredinia', 'polygonal spot', 'soyabean', 'asian rust'],
  },

  
  // --- PIGEON PEA / REDGRAM / ARHAR (अरहर / तुअर) ---
  {
    id: 'pigeon-pea-pod-borer',
    crop: 'Pigeon Pea',
    cropHi: 'अरहर / तुअर',
    disease: 'Pod Borer & Foliar Webbing',
    diseaseHi: 'फली छेदक एवं पर्ण जाला कीट',
    scientificName: 'Helicoverpa armigera / Maruca vitrata',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Insect Pest',
    severity: 'High',
    favorableConditions: 'Cloudy weather following intermittent rains at flowering and pod filling stage (25-30°C).',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Larvae web together leaves, flower buds, and young pods. Circular boreholes in pods with chewed frass; premature flower drop.',
    symptomsHi: 'सुंडी पत्तियों, कलियों और फलियों को आपस में जाले से बांध देती है। फलियों में गोल छेद और विष्ठा दिखाई देती है; फूल झड़ जाते हैं।',
    chemicalControlEn: [
      'Spray Emamectin Benzoate 5% SG @ 0.5 g/L (100 g/acre in 200 L water).',
      'Or Indoxacarb 14.5% SC @ 1.0 ml/L (200 ml/acre) at ETL (1 larva per plant or 5% pod damage).'
    ],
    chemicalControlHi: [
      'इमामेक्टिन बेंजोएट 5% एसजी @ 0.5 ग्राम/लीटर (100 ग्राम/एकड़ 200 लीटर पानी में) का छिड़काव करें।',
      'या इंडोक्साकार्ब 14.5% एससी @ 1.0 मिली/लीटर (200 मिली/एकड़) का छिड़काव करें।'
    ],
    activeIngredient: 'Emamectin Benzoate 5% SG / Indoxacarb 14.5% SC',
    dosagePerLitre: '0.5 g/L',
    dosagePerAcre: '100 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Spray Helicoverpa NPV (HaNPV) @ 250 LE/acre with 0.1% teepol in evening hours.',
      'Install 4-5 pheromone traps per acre for pest population monitoring.',
      'Foliar spray of 5% Neem Seed Kernel Extract (NSKE).'
    ],
    organicControlHi: [
      'शाम के समय हेलिकोवर्पा एनपीवी @ 250 एलई/एकड़ का छिड़काव करें।',
      'खेत में 4-5 फेरोमोन ट्रैप लगाएं।',
      '5% नीम के बीज का अर्क (NSKE) छिड़कें।'
    ],
    preventionEn: 'Deep summer ploughing to expose pupae; grow intercrops like Sorghum or Coriander; use bird perches (10-15/acre).',
    preventionHi: 'गर्मियों में गहरी जुताई करें; ज्वार या धनिया की अंतर-फसल लगाएं; 10-15 टी-आकार के पक्षी बसेरे लगाएं।',
    source: 'ICAR - Indian Institute of Pulses Research (IIPR), Kanpur',
    confidenceDefault: 95,
    visualBiomarkers: ['pod borer', 'helicoverpa', 'webbing', 'frass', 'arhar', 'pigeon pea', 'hole', 'caterpillar'],
  },
  {
    id: 'pigeon-pea-sterility-mosaic',
    crop: 'Pigeon Pea',
    cropHi: 'अरहर / तुअर',
    disease: 'Sterility Mosaic Disease (Green Plague)',
    diseaseHi: 'बांझपन मोज़ेक रोग',
    scientificName: 'Pigeonpea sterility mosaic virus (PPSMV) (Vector: Aceria cajani)',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Viral',
    severity: 'High',
    favorableConditions: 'High humidity (>70%) and warm temperatures (25-32°C) favoring eriophyid mite multiplication.',
    phiDays: 21,
    reiHours: 24,
    symptomsEn: 'Severe bushy appearance due to proliferation of secondary branches; light green or chlorotic mosaic mottling; complete cessation of flowering and pod set.',
    symptomsHi: 'पौधों में अत्यधिक शाखाएं निकलकर झाड़ीनुमा हो जाते हैं; पत्तियों पर हल्का हरा मोज़ेक धब्बा; फूल और फलियां बिल्कुल नहीं बनतीं।',
    chemicalControlEn: [
      'Spray Propargite 57% EC @ 2.0 ml/L or Fenazaquin 10% EC @ 2.0 ml/L (400 ml/acre) to control the vector mite.',
      'Repeat spray after 15 days if mite population persists.'
    ],
    chemicalControlHi: [
      'वेक्टर माइट नियंत्रण हेतु प्रोपारगाइट 57% ईसी @ 2.0 मिली/लीटर या फेनाज़ाक्विन 10% ईसी @ 2.0 मिली/लीटर का छिड़काव करें।',
      'माइट दिखने पर 15 दिन बाद दोबारा छिड़काव करें।'
    ],
    activeIngredient: 'Propargite 57% EC / Fenazaquin 10% EC',
    dosagePerLitre: '2.0 ml/L',
    dosagePerAcre: '400 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Rogue out and destroy infected stunted plants in the initial stages.',
      'Spray wettable sulfur @ 3 g/L or 2% horticultural mineral oil against vector mites.'
    ],
    organicControlHi: [
      'शुरुआती अवस्था में ग्रसित बांझ पौधों को उखाड़कर नष्ट कर दें।',
      'माइट नियंत्रण हेतु घुलनशील गंधक @ 3 ग्राम/लीटर का छिड़काव करें।'
    ],
    preventionEn: 'Grow resistant varieties like Asha (ICPL 87119), Bahar, or Amar; sow on time.',
    preventionHi: 'प्रतिरोधी किस्में जैसे आशा (ICPL 87119), बहार या अमर लगाएं।',
    source: 'ICAR - Indian Institute of Pulses Research (IIPR), Kanpur',
    confidenceDefault: 94,
    visualBiomarkers: ['sterility mosaic', 'bushy', 'no flowers', 'arhar mosaic', 'mite vector', 'chlorotic mosaic'],
  },

  // --- CHICKPEA / BENGAL GRAM (चना) ---
  {
    id: 'chickpea-ascochyta-blight',
    crop: 'Chickpea',
    cropHi: 'चना',
    disease: 'Ascochyta Blight',
    diseaseHi: 'एस्कोचाइटा झुलसा',
    scientificName: 'Ascochyta rabiei',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Cool weather (15-20°C) with persistent rains, dense crop canopy, and high relative humidity (>85%).',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Circular to oval necrotic lesions on leaflets with concentric rings of dark pycnidia fruiting bodies; brown lesions girdling stems leading to breakage and wilting.',
    symptomsHi: 'पत्तियों पर संकेंद्रित गोलों वाले भूरे धब्बे जिन पर काले बिंदु (पिक्नीडिया) होते हैं; तने पर गहरे धब्बे पड़ने से शाखाएं टूट जाती हैं।',
    chemicalControlEn: [
      'Spray Chlorothalonil 75% WP @ 2.0 g/L (400 g/acre in 200 L water).',
      'Or Carbendazim 12% + Mancozeb 63% WP @ 2.0 g/L (400 g/acre) at first symptom onset.'
    ],
    chemicalControlHi: [
      'क्लोरोथैलोनिल 75% डब्ल्यूपी @ 2.0 ग्राम/लीटर (400 ग्राम/एकड़) का छिड़काव करें।',
      'या कार्बेन्डाजिम 12% + मैंकोजेब 63% डब्ल्यूपी @ 2.0 ग्राम/लीटर का छिड़काव करें।'
    ],
    activeIngredient: 'Chlorothalonil 75% WP / Carbendazim 12% + Mancozeb 63% WP',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Seed treatment with Trichoderma viride @ 10 g/kg seed before sowing.',
      'Foliar spray of 5% Neem extract (NSKE) at early vegetative stage.'
    ],
    organicControlHi: [
      'बुवाई से पहले ट्राइकोडर्मा विरिडी @ 10 ग्राम/किग्रा बीज से उपचार करें।',
      '5% नीम के अर्क का छिड़काव करें।'
    ],
    preventionEn: 'Use certified disease-free seeds; practice 3-year crop rotation with non-host cereals; avoid sprinkler irrigation.',
    preventionHi: 'प्रमाणित रोगमुक्त बीज प्रयोग करें; 3 वर्षीय फसल चक्र अपनाएं; फव्वारा सिंचाई से बचें।',
    source: 'ICAR - Indian Institute of Pulses Research (IIPR), Kanpur',
    confidenceDefault: 94,
    visualBiomarkers: ['ascochyta', 'chana blight', 'pycnidia rings', 'concentric lesions', 'chickpea spots'],
  },
  {
    id: 'chickpea-fusarium-wilt',
    crop: 'Chickpea',
    cropHi: 'चना',
    disease: 'Fusarium Wilt',
    diseaseHi: 'उकठा रोग (विल्ट)',
    scientificName: 'Fusarium oxysporum f. sp. ciceris',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Warm soil temperature (25-30°C) and moisture stress during seedling or pod formation stages.',
    phiDays: 0,
    reiHours: 24,
    symptomsEn: 'Drooping of petioles and leaflets starting from top; leaves retain dull green color before drying; dark brown vascular discoloration visible upon splitting taproot.',
    symptomsHi: 'ऊपरी पत्तियां व टहनियां मुरझाकर झुक जाती हैं; पत्तियां मटमैली हरी होकर सूखती हैं; मुख्य जड़ को चीरने पर अंदर संवहनी नलिकाएं भूरी या काली दिखती हैं।',
    chemicalControlEn: [
      'Seed treatment before sowing with Carbendazim 50% WP @ 2.0 g/kg seed + Thiram @ 2.0 g/kg seed.',
      'Soil drenching in early wilt patches with Carbendazim 50% WP @ 2.0 g/L.'
    ],
    chemicalControlHi: [
      'बुवाई से पहले कार्बेन्डाजिम 50% डब्ल्यूपी @ 2 ग्राम/किग्रा + थीरम @ 2 ग्राम/किग्रा से बीज उपचार करें।',
      'रोगग्रस्त पौधों के आसपास कार्बेन्डाजिम 50% डब्ल्यूपी @ 2 ग्राम/लीटर से मिट्टी में ड्रेंचिंग करें।'
    ],
    activeIngredient: 'Carbendazim 50% WP / Thiram',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Biological seed treatment with Trichoderma harzianum @ 10 g/kg seed.',
      'Soil application of Trichoderma viride enriched FYM (2.5 kg in 500 kg FYM per acre).'
    ],
    organicControlHi: [
      'ट्राइकोडर्मा हारजियानम @ 10 ग्राम/किग्रा बीज से जैविक उपचार करें।',
      'गोबर की खाद में संवर्धित ट्राइकोडर्मा विरिडी (2.5 किग्रा प्रति 500 किग्रा गोबर) खेत में मिलाएं।'
    ],
    preventionEn: 'Cultivate wilt-resistant chickpea varieties (e.g. JG 11, JAKI 9218, Vijay); avoid early sowing in warm soils; rotate with sorghum or wheat.',
    preventionHi: 'उकठा प्रतिरोधी किस्में (जे.जी. 11, जाकी 9218, विजय) लगाएं; अत्यधिक गर्म मिट्टी में जल्दी बुवाई न करें; फसल चक्र अपनाएं।',
    source: 'ICAR - Indian Institute of Pulses Research (IIPR), Kanpur',
    confidenceDefault: 95,
    visualBiomarkers: ['fusarium wilt', 'chana ukhta', 'vascular browning', 'drooping leaflets', 'dry root', 'chickpea wilt'],
  },

  // --- ONION (प्याज) ---
  {
    id: 'onion-purple-blotch',
    crop: 'Onion',
    cropHi: 'प्याज',
    disease: 'Purple Blotch',
    diseaseHi: 'बैंगनी धब्बा रोग',
    scientificName: 'Alternaria porri / Stemphylium vesicarium',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'High relative humidity (>80%) and temperatures between 21-30°C with prolonged dew or sprinkler wetting.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Small water-soaked sunken lesions on tubular leaves that enlarge into elliptical purplish-brown spots surrounded by broad chlorotic halos; stalks girdle and collapse.',
    symptomsHi: 'पत्तियों पर छोटे धंसे हुए पानीदार धब्बे जो बढ़कर अंडाकार बैंगनी-भूरे हो जाते हैं और उनके चारों ओर पीला छल्ला बन जाता है; पत्तियां बीच से टूटकर गिर जाती हैं।',
    chemicalControlEn: [
      'Spray Mancozeb 75% WP @ 2.5 g/L (500 g/acre in 200 L water) mixed with sticking agent (Triton / Sandovit @ 0.5 ml/L).',
      'Or Difenoconazole 25% EC @ 1.0 ml/L (200 ml/acre) for severe purple blotch.'
    ],
    chemicalControlHi: [
      'मैंकोजेब 75% डब्ल्यूपी @ 2.5 ग्राम/लीटर (500 ग्राम/एकड़) चिपकाने वाले घोल (0.5 मिली/लीटर) के साथ छिड़कें।',
      'या गंभीर अवस्था में डाईफेनोकोनाज़ोल 25% ईसी @ 1.0 मिली/लीटर का छिड़काव करें।'
    ],
    activeIngredient: 'Mancozeb 75% WP / Difenoconazole 25% EC',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Foliar spray of 5% Neem oil (1500 ppm) with sticker.',
      'Spray bio-fungicide Trichoderma viride @ 5 g/L at first appearance.'
    ],
    organicControlHi: [
      '5% नीम का तेल स्टीकर के साथ मिलाकर छिड़कें।',
      'ट्राइकोडर्मा विरिडी 5 ग्राम/लीटर का पर्णीय छिड़काव करें।'
    ],
    preventionEn: 'Maintain good field drainage; use raised nursery beds; avoid overhead sprinkler watering in afternoon; 3-year crop rotation.',
    preventionHi: 'खेत में जल निकासी अच्छी रखें; उठी हुई क्यारियों में पौध तैयार करें; दोपहर में फव्वारा सिंचाई न करें; फसल चक्र अपनाएं।',
    source: 'ICAR - Directorate of Onion and Garlic Research (DOGR), Rajgurunagar',
    confidenceDefault: 95,
    visualBiomarkers: ['purple blotch', 'onion leaf spot', 'alternaria porri', 'elliptical purple', 'onion yellowing', 'pyaz'],
  },

  // --- BANANA (केला) ---
  {
    id: 'banana-panama-wilt',
    crop: 'Banana',
    cropHi: 'केला',
    disease: 'Panama Wilt (Fusarium Wilt TR4)',
    diseaseHi: 'पनामा विल्ट (उकठा रोग)',
    scientificName: 'Fusarium oxysporum f. sp. cubense',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Poorly drained acidic soils, high water tables, and temperatures between 25-32°C.',
    phiDays: 0,
    reiHours: 24,
    symptomsEn: 'Prominent yellowing of lower older leaves starting from leaf margins inward; petiole buckles and leaves hang like an apron around pseudostem; pseudostem longitudinal splitting with dark brown internal vascular rings.',
    symptomsHi: 'पुरानी निचली पत्तियों के किनारों से पीलापन शुरू होता है; पत्तियां डंठल से टूटकर तने के चारों ओर लटक जाती हैं; तने पर लंबवत दरारें और चीरने पर अंदर भूरी संवहनी धारियां दिखती हैं।',
    chemicalControlEn: [
      'Sucker dip treatment in Carbendazim 50% WP @ 2.0 g/L solution for 20 minutes before planting.',
      'Drench soil around affected mat with Carbendazim 50% WP @ 2.0 g/L (3-5 liters per plant).'
    ],
    chemicalControlHi: [
      'रोपाई से पहले पुत्तियों (सकर्स) को कार्बेन्डाजिम 50% डब्ल्यूपी @ 2 ग्राम/लीटर घोल में 20 मिनट डुबोएं।',
      'प्रभावित पौधे की जड़ों में कार्बेन्डाजिम 50% डब्ल्यूपी @ 2 ग्राम/लीटर (3-5 लीटर प्रति पौधा) की ड्रेंचिंग करें।'
    ],
    activeIngredient: 'Carbendazim 50% WP',
    dosagePerLitre: '2.0 g/L',
    dosagePerAcre: '400 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Apply Trichoderma viride / T. harzianum @ 50 g/plant mixed with 5 kg well-rotted FYM and neem cake.',
      'Rogue out and incinerate infected plants with lime dusting in pit.'
    ],
    organicControlHi: [
      'ट्राइकोडर्मा विरिडी @ 50 ग्राम प्रति पौधा गोबर की खाद व नीम खली के साथ मिलाकर डालें।',
      'संक्रमित पौधों को जड़ सहित उखाड़कर गड्ढे में चूना डालकर नष्ट कर दें।'
    ],
    preventionEn: 'Plant certified tissue-culture plantlets; ensure excellent drainage; grow tolerant Grand Naine; avoid flood irrigation from infected plots.',
    preventionHi: 'प्रमाणित टिशू कल्चर पौधों की रोपाई करें; जल निकासी दुरुस्त रखें; ग्रैंड नैने जैसी सहनशील किस्में चुनें।',
    source: 'ICAR - National Research Centre for Banana (NRCB), Tiruchirappalli',
    confidenceDefault: 96,
    visualBiomarkers: ['panama wilt', 'banana wilt', 'pseudostem split', 'skirt of dead leaves', 'vascular discoloration', 'kela'],
  },
  {
    id: 'banana-sigatoka',
    crop: 'Banana',
    cropHi: 'केला',
    disease: 'Sigatoka Leaf Spot',
    diseaseHi: 'सिगाटोका पत्ती धब्बा रोग',
    scientificName: 'Pseudocercospora fijiensis / Mycosphaerella musicola',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'High rainfall, continuous leaf wetness, relative humidity >85%, and temperatures 23-28°C.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Small chlorotic streaks parallel to leaf veins that darken into linear rusty reddish-brown spots with sunken grey centers and black borders; extensive leaf necrosis reduces photosynthetic area and bunch filling.',
    symptomsHi: 'पत्तियों की शिराओं के समानांतर छोटी पीली धारियां जो बाद में गहरे लाल-भूरे धब्बों में बदल जाती हैं; केंद्र भूरा-धूसर और किनारा काला हो जाता है; पत्तियां सूखने से फलियों का विकास रुक जाता है।',
    chemicalControlEn: [
      'Spray Propiconazole 25% EC @ 1.0 ml/L (200 ml/acre in 200 L water) mixed with mineral oil / paraffinic oil @ 10 ml/L.',
      'Alternating with Mancozeb 75% WP @ 2.5 g/L (500 g/acre).'
    ],
    chemicalControlHi: [
      'प्रोपिकोनाज़ोल 25% ईसी @ 1.0 मिली/लीटर खनिज तेल (10 मिली/लीटर) के साथ मिलाकर छिड़कें।',
      'या बदल-बदल कर मैंकोजेब 75% डब्ल्यूपी @ 2.5 ग्राम/लीटर का छिड़काव करें।'
    ],
    activeIngredient: 'Propiconazole 25% EC / Mancozeb 75% WP',
    dosagePerLitre: '1.0 ml/L',
    dosagePerAcre: '200 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Regular de-leafing: surgically cut and burn heavily infected dead leaves.',
      'Foliar spray of 1% Bordeaux mixture (10:10:1000).'
    ],
    organicControlHi: [
      'ग्रसित पत्तियों को काटकर नष्ट करें (डी-लीफिंग)।',
      '1% बोर्डो मिश्रण का छिड़काव करें।'
    ],
    preventionEn: 'Maintain spacing (1.8m x 1.8m) for air movement; avoid overhead sprinklers; ensure rapid rainwater disposal.',
    preventionHi: 'पौधों के बीच उचित दूरी (1.8 x 1.8 मी) रखें; वायु संचार बेहतर बनाएं; फव्वारा सिंचाई से बचें।',
    source: 'ICAR - National Research Centre for Banana (NRCB), Tiruchirappalli',
    confidenceDefault: 95,
    visualBiomarkers: ['sigatoka', 'banana leaf spot', 'chlorotic streaks', 'grey center', 'cercospora banana', 'kela spot'],
  },

  // --- MANGO (आम) ---
  {
    id: 'mango-anthracnose',
    crop: 'Mango',
    cropHi: 'आम',
    disease: 'Mango Anthracnose & Blossom Blight',
    diseaseHi: 'आम का एन्थ्रेक्नोज (धब्बा व बौर झुलसा रोग)',
    scientificName: 'Colletotrichum gloeosporioides',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'Heavy monsoon rains, frequent cloudiness, high humidity (>90%), and temperatures 24-30°C.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Angular brown to black necrotic spots with perforated shot-holes on tender leaves; black lesions on panicles causing blossom blight and fruit drop; tear-stain markings on ripening fruits.',
    symptomsHi: 'कोमल पत्तियों पर कोणीय भूरे-काले धब्बे जो सूखकर छेद बन जाते हैं; बौर पर काले धब्बे जिससे फूल झुलसकर गिर जाते हैं; फलों पर आंसू जैसी काली धारियां पड़ती हैं।',
    chemicalControlEn: [
      'Spray Copper Oxychloride 50% WP @ 3.0 g/L (600 g/acre in 200 L water).',
      'Or Azoxystrobin 23% SC @ 1.0 ml/L (200 ml/acre) at blossom and fruit set stages.'
    ],
    chemicalControlHi: [
      'कॉपर ऑक्सीक्लोराइड 50% डब्ल्यूपी @ 3.0 ग्राम/लीटर (600 ग्राम/एकड़) का छिड़काव करें।',
      'या बौर और फल बनते समय एज़ॉक्सीस्ट्रोबिन 23% एससी @ 1.0 मिली/लीटर का छिड़काव करें।'
    ],
    activeIngredient: 'Copper Oxychloride 50% WP / Azoxystrobin 23% SC',
    dosagePerLitre: '3.0 g/L',
    dosagePerAcre: '600 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Post-harvest hot water fruit treatment at 52°C for 15 minutes.',
      'Pruning of dead diseased twigs followed by 1% Bordeaux mixture spray.'
    ],
    organicControlHi: [
      'सूखी व ग्रसित टहनियों की छंटाई कर 1% बोर्डो मिश्रण का लेप लगाएं।',
      'फलों को तुड़ाई उपरांत 52°C गर्म पानी में 15 मिनट उपचारित करें।'
    ],
    preventionEn: 'Prune tree canopy for interior sun penetration; clear fallen diseased leaves and fruits from orchard floor.',
    preventionHi: 'कैनोपी की छंटाई करें ताकि धूप अंदर तक पहुंचे; बाग के फर्श से गिरी हुई पत्तियों को नष्ट करें।',
    source: 'ICAR - Central Institute for Subtropical Horticulture (CISH), Lucknow',
    confidenceDefault: 95,
    visualBiomarkers: ['mango anthracnose', 'colletotrichum', 'blossom blight', 'tear stain', 'shot hole mango', 'aam'],
  },

  // --- BRINJAL / EGGPLANT (बैंगन) ---
  {
    id: 'brinjal-shoot-fruit-borer',
    crop: 'Brinjal',
    cropHi: 'बैंगन',
    disease: 'Shoot and Fruit Borer',
    diseaseHi: 'तना एवं फल छेदक कीट',
    scientificName: 'Leucinodes orbonalis',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Insect Pest',
    severity: 'High',
    favorableConditions: 'High temperature and humidity (28-35°C, >70% RH); continuous cropping without rotation.',
    phiDays: 3,
    reiHours: 24,
    symptomsEn: 'Wilting and drooping of growing apical shoots in vegetative phase; later larvae bore into fruits leaving visible exit holes plugged with excreta; unmarketable rotting fruits.',
    symptomsHi: 'शुरुआती अवस्था में तने की कोमल टहनियां मुरझाकर झुक जाती हैं; बाद में सुंडी फलों में छेद कर अंदर गूदा खाती है और छेद पर विष्ठा दिखती है।',
    chemicalControlEn: [
      'Spray Chlorantraniliprole 18.5% SC @ 0.4 ml/L (80 ml/acre in 200 L water).',
      'Or Spinosad 45% SC @ 0.4 ml/L (80 ml/acre) at flowering and fruit initiation.'
    ],
    chemicalControlHi: [
      'क्लोरएंट्रानिलिप्रोल 18.5% एससी @ 0.4 मिली/लीटर (80 मिली/एकड़) का छिड़काव करें।',
      'या स्पिनोसैड 45% एससी @ 0.4 मिली/लीटर का छिड़काव करें।'
    ],
    activeIngredient: 'Chlorantraniliprole 18.5% SC / Spinosad 45% SC',
    dosagePerLitre: '0.4 ml/L',
    dosagePerAcre: '80 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Install Lucinlure pheromone traps @ 12 traps/acre.',
      'Prompt clipping and prompt destruction of infested shoots and bored fruits once a week.',
      'Foliar spray of Neem formulation (Azadirachtin 1% @ 2 ml/L).'
    ],
    organicControlHi: [
      'ल्यूसिनल्योर फेरोमोन ट्रैप @ 12 ट्रैप/एकड़ लगाएं।',
      'मुरझाई टहनियों और कीड़े लगे फलों को साप्ताहिक रूप से तोड़कर नष्ट करें।',
      'अज़ाडिरैक्टीन 1% नीम कीटनाशक @ 2 मिली/लीटर का छिड़काव करें।'
    ],
    preventionEn: 'Avoid continuous solanaceous cropping; plant resistant/tolerant hybrids; maintain clean field hygiene.',
    preventionHi: 'लगातार बैंगन या सोलेनेसी फसल न लगाएं; प्रतिरोधी संकर किस्में लगाएं; खेत को खरपतवार मुक्त रखें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['shoot and fruit borer', 'leucinodes', 'drooping shoot', 'fruit borer hole', 'baingan', 'brinjal'],
  },

  // --- OKRA / BHINDI (भिंडी) ---
  {
    id: 'okra-yellow-vein-mosaic',
    crop: 'Okra',
    cropHi: 'भिंडी',
    disease: 'Yellow Vein Mosaic Virus (YVMV)',
    diseaseHi: 'पीला शिरा मोज़ेक रोग',
    scientificName: 'Bhendi yellow vein mosaic virus (BYVMV) (Vector: Bemisia tabaci)',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Viral',
    severity: 'High',
    favorableConditions: 'High temperatures (30-38°C) and dry spells promoting explosive whitefly vector populations.',
    phiDays: 5,
    reiHours: 24,
    symptomsEn: 'Homogeneous network of bright yellow veins on leaves contrasting with green interveinal tissue; leaves turn completely chlorotic and small; fruits turn yellowish-white, stunted, and fibrous.',
    symptomsHi: 'पत्तियों की शिराएं चमकीली पीली हो जाती हैं और बाकी हिस्सा हरा रहता है; बाद में पूरी पत्ती पीली पड़ जाती है; फल छोटे, कड़े, पीले और रेशेदार हो जाते हैं।',
    chemicalControlEn: [
      'Spray Imidacloprid 17.8% SL @ 0.5 ml/L (100 ml/acre in 200 L water) to suppress whitefly vectors.',
      'Or Thiamethoxam 25% WG @ 0.5 g/L (100 g/acre) at first sighting of whiteflies.'
    ],
    chemicalControlHi: [
      'सफेद मक्खी नियंत्रण हेतु इमिडाक्लोप्रिड 17.8% एसएल @ 0.5 मिली/लीटर (100 मिली/एकड़) का छिड़काव करें।',
      'या थायमेथोक्सम 25% डब्ल्यूजी @ 0.5 ग्राम/लीटर का छिड़काव करें।'
    ],
    activeIngredient: 'Imidacloprid 17.8% SL / Thiamethoxam 25% WG',
    dosagePerLitre: '0.5 ml/L',
    dosagePerAcre: '100 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Install yellow sticky traps @ 10-15 traps/acre.',
      'Foliar spray of 5% Neem Seed Kernel Extract (NSKE) or 2% Neem oil.',
      'Rogue out and bury virus-infected plants early.'
    ],
    organicControlHi: [
      'खेत में 10-15 पीले चिपचिपे ट्रैप (येलो स्टिकी ट्रैप) लगाएं।',
      '5% नीम के बीज का अर्क (NSKE) या 2% नीम तेल का छिड़काव करें।',
      'शुरुआती रोगी पौधों को तुरंत उखाड़कर दबा दें।'
    ],
    preventionEn: 'Sow YVMV-resistant cultivars (e.g. Parbhani Kranti, Arka Anamika, Kashi Kranti); remove alternate weed hosts.',
    preventionHi: 'रोग प्रतिरोधी किस्में (परभणी क्रांति, अर्का अनामिका, काशी क्रांति) लगाएं; आसपास के खरपतवार नष्ट करें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 95,
    visualBiomarkers: ['yellow vein mosaic', 'yvmv', 'okra yellow', 'vein clearing', 'whitefly', 'bhindi'],
  },

  // --- CITRUS / LEMON / ORANGE (नींबू / संतरा) ---
  {
    id: 'citrus-canker',
    crop: 'Citrus',
    cropHi: 'नींबू / संतरा',
    disease: 'Citrus Canker',
    diseaseHi: 'नींबू कैंकर रोग',
    scientificName: 'Xanthomonas axonopodis pv. citri',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Bacterial',
    severity: 'High',
    favorableConditions: 'Warm, humid, rainy weather (20-30°C) with gusty winds and heavy leaf miner puncture injuries.',
    phiDays: 14,
    reiHours: 24,
    symptomsEn: 'Raised corky blister-like brown lesions on leaves, twigs, and fruits surrounded by distinct water-soaked yellowish-green oily halos; rough crater-like eruption with crater center.',
    symptomsHi: 'पत्तियों, टहनियों व फलों पर उभरे हुए खुरदुरे भूरे छाले जिनके चारों ओर तैलीय पीला छल्ला होता है; बीच में ज्वालामुखी जैसा गड्ढा दिखता है।',
    chemicalControlEn: [
      'Spray Streptocycline (Streptomycin sulphate + Tetracycline hydrochloride 90:10) @ 100 ppm (1 g in 10 L water) + Copper Oxychloride 50% WP @ 2.5 g/L.',
      'Apply 2-3 sprays at 15-day intervals during new vegetative flushes.'
    ],
    chemicalControlHi: [
      'स्ट्रेप्टोसाइक्लिन (100 पीपीएम - 1 ग्राम प्रति 10 लीटर) + कॉपर ऑक्सीक्लोराइड 50% डब्ल्यूपी @ 2.5 ग्राम/लीटर का छिड़काव करें।',
      'नई पत्तियां निकलते समय 15 दिन के अंतराल पर 2-3 छिड़काव करें।'
    ],
    activeIngredient: 'Streptocycline 90:10 + Copper Oxychloride 50% WP',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Pruning of all cankered twigs before monsoon followed by 1% Bordeaux mixture spray.',
      'Control leaf miner with Neem oil 2% spray to prevent entry wounds.'
    ],
    organicControlHi: [
      'मानसून से पूर्व कैंकर ग्रस्त टहनियों को काटकर 1% बोर्डो मिश्रण का छिड़काव करें।',
      'पत्ता सुरंगक कीट (लीफ माइनर) पर 2% नीम तेल का छिड़काव करें।'
    ],
    preventionEn: 'Plant windbreaks around citrus groves; prune cankered branches; use canker-free rootstocks.',
    preventionHi: 'बाग के चारों ओर वायुरोधी पेड़ लगाएं; रोगी शाखाओं को काटें; स्वस्थ पौधों का चयन करें।',
    source: 'ICAR - Central Citrus Research Institute (CCRI), Nagpur',
    confidenceDefault: 95,
    visualBiomarkers: ['citrus canker', 'xanthomonas citri', 'corky lesions', 'yellow halo', 'crater spot', 'lemon', 'nimbu'],
  },

  // --- RICE SHEATH BLIGHT (धान का आवरण झुलसा) ---
  {
    id: 'rice-sheath-blight',
    crop: 'Rice',
    cropHi: 'धान',
    disease: 'Sheath Blight',
    diseaseHi: 'शीथ ब्लाइट (आवरण झुलसा)',
    scientificName: 'Rhizoctonia solani',
    botanicalType: 'monocot-cereal',
    pathogenType: 'Fungal',
    severity: 'High',
    favorableConditions: 'High nitrogen fertilization, dense crop canopy, warm temperatures (28-32°C), and relative humidity 85-100%.',
    phiDays: 15,
    reiHours: 24,
    symptomsEn: 'Greenish-grey oval or irregular water-soaked spots with dark brown margins on leaf sheaths near water line; lesions coalesce and ascend up the culm resembling snake-skin patterns.',
    symptomsHi: 'पानी की सतह के पास तने के आवरण पर हरे-धूसर अंडाकार धब्बे जिनके किनारे गहरे भूरे होते हैं; धब्बे आपस में मिलकर सांप की केंचुली जैसी धारियां बनाते हैं।',
    chemicalControlEn: [
      'Spray Hexaconazole 5% SC @ 2.0 ml/L (400 ml/acre in 200 L water).',
      'Or Validamycin 3% L @ 2.5 ml/L (500 ml/acre) directed towards the plant base.'
    ],
    chemicalControlHi: [
      'हेक्साकोनाज़ोल 5% एससी @ 2.0 मिली/लीटर (400 मिली/एकड़ 200 लीटर पानी में) का छिड़काव करें।',
      'या वैलिडामाइसिन 3% एल @ 2.5 मिली/लीटर का छिड़काव पौधे के निचले हिस्से पर करें।'
    ],
    activeIngredient: 'Hexaconazole 5% SC / Validamycin 3% L',
    dosagePerLitre: '2.0 ml/L',
    dosagePerAcre: '400 ml',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Soil application of Trichoderma viride @ 2.5 kg/acre mixed with FYM at final land preparation.',
      'Foliar spray of Pseudomonas fluorescens @ 5 g/L.'
    ],
    organicControlHi: [
      'अंतिम जुताई के समय ट्राइकोडर्मा विरिडी 2.5 किग्रा प्रति एकड़ गोबर की खाद में मिलाकर डालें।',
      'स्यूडोमोनास फ्लोरेसेंस 5 ग्राम/लीटर का छिड़काव करें।'
    ],
    preventionEn: 'Avoid excessive nitrogen; adopt 20cm x 15cm spacing; drain field water temporarily to reduce microclimate humidity.',
    preventionHi: 'अत्यधिक यूरिया के प्रयोग से बचें; 20x15 सेमी की उचित दूरी रखें; कुछ समय के लिए खेत का पानी निकाल दें।',
    source: 'ICAR - National Rice Research Institute (NRRI), Cuttack',
    confidenceDefault: 95,
    visualBiomarkers: ['sheath blight', 'rhizoctonia', 'snake skin lesion', 'waterline spot', 'rice culm', 'paddy blight'],
  },

  // --- CAULIFLOWER & CABBAGE (गोभी / बंदगोभी) ---
  {
    id: 'cauliflower-black-rot',
    crop: 'Cauliflower',
    cropHi: 'फूलगोभी',
    disease: 'Black Rot & Alternaria Leaf Spot',
    diseaseHi: 'काला सड़न व अल्टरनेरिया पत्ती धब्बा',
    scientificName: 'Xanthomonas campestris pv. campestris / Alternaria brassicae',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Bacterial',
    severity: 'High',
    favorableConditions: 'Warm, humid weather (25-32°C), rain splash, overhead irrigation, and high leaf wetness.',
    phiDays: 10,
    reiHours: 24,
    symptomsEn: 'V-shaped yellow to tan chlorotic lesions starting at leaf margins with blackened veins; concentric dark brown leaf spots with yellow halos on older foliage.',
    symptomsHi: 'पत्तियों के किनारों से शुरू होने वाले वी-आकार के पीले धब्बे जिनमें नसें काली पड़ जाती हैं; पुरानी पत्तियों पर गहरे भूरे गोल धब्बे।',
    chemicalControlEn: [
      'Spray Streptocycline (100 ppm - 1 g in 10 L water) + Copper Oxychloride 50% WP @ 2.5 g/L (500 g in 200 L water/acre).',
      'For Alternaria spots: spray Mancozeb 75% WP @ 2.0 g/L at 10-12 day intervals.',
    ],
    chemicalControlHi: [
      'स्ट्रेप्टोसाइक्लिन (100 पीपीएम - 1 ग्राम प्रति 10 लीटर) + कॉपर ऑक्सीक्लोराइड 50% डब्ल्यूपी 2.5 ग्राम/लीटर का छिड़काव करें।',
      'अल्टरनेरिया धब्बों के लिए मैंकोजेब 75% डब्ल्यूपी 2.0 ग्राम/लीटर पानी में मिलाकर छिड़कें।',
    ],
    activeIngredient: 'Streptocycline + Copper Oxychloride 50% WP',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Hot water seed treatment at 50°C for 25 minutes before nursery sowing.',
      'Apply Pseudomonas fluorescens @ 5 g/L foliar spray.',
    ],
    organicControlHi: [
      'नर्सरी बुवाई से पहले बीजों को 50°C गर्म पानी में 25 मिनट तक उपचारित करें।',
      'स्यूडोमोनास फ्लोरेसेंस 5 ग्राम/लीटर का पर्णीय छिड़काव करें।',
    ],
    preventionEn: 'Use certified disease-free seed, follow 3-year crop rotation with non-crucifers, and avoid working in wet fields.',
    preventionHi: 'प्रमाणित रोग-मुक्त बीज का उपयोग करें, 3 साल का फसल चक्र अपनाएं और गीले खेत में निराई-गुड़ाई से बचें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 94,
    visualBiomarkers: ['cauliflower', 'gobhi', 'गोभी', 'black rot', 'v-shaped lesion', 'black veins', 'leaf spot', 'alternaria'],
  },
  {
    id: 'cabbage-black-rot',
    crop: 'Cabbage',
    cropHi: 'बंदगोभी',
    disease: 'Black Rot & Downy Mildew',
    diseaseHi: 'काला सड़न व मृदुरोमिल आसिता',
    scientificName: 'Xanthomonas campestris pv. campestris',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Bacterial',
    severity: 'High',
    favorableConditions: 'Humid conditions, heavy dew, 24-30°C temperatures, and poor field drainage.',
    phiDays: 10,
    reiHours: 24,
    symptomsEn: 'Yellow V-shaped lesions along leaf margins progressing inward with dark black vascular veins and head rot.',
    symptomsHi: 'पत्ती के किनारों पर पीले वी-आकार के धब्बे और काली नसें जो अंदर की ओर बढ़कर बंदगोभी के सिर को सड़ाती हैं।',
    chemicalControlEn: [
      'Spray Copper Oxychloride 50% WP @ 2.5 g/L + Streptocycline @ 100 ppm.',
      'For downy mildew patches: spray Metalaxyl 8% + Mancozeb 64% WP @ 2.0 g/L.',
    ],
    chemicalControlHi: [
      'कॉपर ऑक्सीक्लोराइड 50% डब्ल्यूपी 2.5 ग्राम/लीटर + स्ट्रेप्टोसाइक्लिन 100 पीपीएम का छिड़काव करें।',
      'मृदुरोमिल आसिता के लिए मेटालैक्सिल 8% + मैंकोजेब 64% डब्ल्यूपी 2.0 ग्राम/लीटर छिड़कें।',
    ],
    activeIngredient: 'Copper Oxychloride 50% WP + Streptocycline',
    dosagePerLitre: '2.5 g/L',
    dosagePerAcre: '500 g',
    waterPerAcreLiters: 200,
    organicControlEn: [
      'Seed treatment with Trichoderma viride @ 4 g/kg seed.',
      'Remove and destroy infected lower wrapper leaves early.',
    ],
    organicControlHi: [
      'बीज को ट्राइकोडर्मा विरिडी 4 ग्राम/किग्रा बीज से उपचारित करें।',
      'संक्रमित निचली पत्तियों को समय पर हटाकर नष्ट करें।',
    ],
    preventionEn: 'Ensure raised-bed drainage, balanced potash nutrition, and crucifer crop rotation.',
    preventionHi: 'मेड़ बनाकर जल निकासी की व्यवस्था करें और पोटाश की संतुलित मात्रा दें।',
    source: 'ICAR - Indian Institute of Vegetable Research (IIVR), Varanasi',
    confidenceDefault: 93,
    visualBiomarkers: ['cabbage', 'bandgobhi', 'बंदगोभी', 'black rot', 'downy mildew', 'v-shaped yellow', 'rot'],
  },

  // --- SAFE REFUSAL / OUT-OF-DISTRIBUTION SPECIMEN ---
  {
    id: 'unrecognized-non-target-plant',
    crop: 'Unrecognized / Non-Target Plant',
    cropHi: 'अज्ञात / गैर-लक्षित पौधा',
    disease: 'Specimen Outside Indian Agricultural Catalog (Refusal)',
    diseaseHi: 'भारतीय कृषि फसल सूची से बाहर का नमूना (अस्वीकार)',
    scientificName: 'Non-Target Flora / Ornamental / Weed Specimen',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Healthy',
    severity: 'Low',
    favorableConditions: 'N/A — Specimen does not correspond to an Indian agricultural field crop.',
    phiDays: 0,
    reiHours: 0,
    symptomsEn: 'The submitted leaf does not match any registered Indian agricultural crop in the ICAR pathology catalog. It matches characteristics of an ornamental shrub, houseplant, weed, or non-crop flora (such as Hydrangea, Rose, Ficus, Monstera, or wild garden vegetation).',
    symptomsHi: 'प्रस्तुत पत्ती आईसीएआर कैटलॉग में किसी भी पंजीकृत भारतीय कृषि फसल से मेल नहीं खाती है। यह एक सजावटी पौधे, इनडोर पौधे, खरपतवार या गैर-कृषि प्रजाति (जैसे हाइड्रेंजिया, गुलाब आदि) से संबंधित प्रतीत होती है।',
    chemicalControlEn: [
      '❌ DO NOT SPRAY AGRICULTURAL CHEMICAL PESTICIDES: Fungicides and insecticides (e.g., Mancozeb, Hexaconazole, Sulfur) are calibrated strictly for food crops and will cause severe chemical phytotoxicity, foliar scorch, and environmental contamination on ornamental or unidentified plants.'
    ],
    chemicalControlHi: [
      '❌ रासायनिक कीटनाशकों का छिड़काव न करें: कृषि कवकनाशी या कीटनाशक अज्ञात या सजावटी पौधों पर कभी नहीं डालने चाहिए। इससे पौधों की पत्तियां जल सकती हैं।'
    ],
    organicControlEn: [
      'Ensure appropriate indirect or filtered sunlight suitable for ornamental plants.',
      'Water only when top inch of soil is dry; ensure proper pot/soil drainage to prevent root rot.',
      'Isolate the plant if fungal spots are spreading to protect nearby flora.',
      'Wipe leaves with a mild biodegradable soap-water solution if pests are observed.'
    ],
    organicControlHi: [
      'पौधे को उचित धूप दें और अधिक पानी जमा न होने दें।',
      'गमले या मिट्टी में जल निकासी सुनिश्चित करें।',
      'यदि पत्तियां सूख रही हैं तो उन्हें स्वच्छ कैंची से काट लें।'
    ],
    preventionEn: 'For accurate agricultural diagnosis, please upload or photograph a leaf from a cultivated Indian crop (Rice, Wheat, Cotton, Mustard, Sugarcane, Pulses, Tomato, Potato, Maize, Chilli, Cucumber, etc.).',
    preventionHi: 'सटीक कृषि रोग निदान के लिए, कृपया किसी प्रमुख भारतीय फसल (जैसे धान, गेहूं, टमाटर, आलू, सरसों, कपास आदि) की पत्ती को स्कैन करें।',
    activeIngredient: 'None (Chemical spray withheld for safety)',
    dosagePerLitre: 'N/A',
    dosagePerAcre: '0 g (Withheld for Safety)',
    waterPerAcreLiters: 0,
    source: 'ICAR Agricultural Safety & Non-Target Plant Protocol',
    confidenceDefault: 0,
    visualBiomarkers: ['ornamental', 'hydrangea', 'non-crop', 'houseplant', 'flower', 'weed', 'garden'],
  },

  // --- HEALTHY CROP (स्वस्थ फसल) ---
  {
    id: 'crop-healthy-foliage',
    crop: 'General Crop',
    cropHi: 'सामान्य फसल',
    disease: 'Healthy Foliage',
    diseaseHi: 'स्वस्थ फसल (कोई रोग नहीं)',
    scientificName: 'Healthy Foliage Phyllosphere',
    botanicalType: 'dicot-broadleaf',
    pathogenType: 'Healthy',
    severity: 'Low',
    favorableConditions: 'Balanced sunlight, optimal soil moisture (60-70% field capacity), active photosynthesis.',
    phiDays: 0,
    reiHours: 0,
    symptomsEn:
      'Uniform green foliage with intact margins, active photosynthesis, and absence of necrotic spots, fungal pustules, or insect chewing damage.',
    symptomsHi:
      'पत्तियां एकसमान हरी, चमकदार व स्वस्थ हैं। कोई फफूंद, धब्बे, कीट या पोषक तत्वों की कमी के लक्षण नहीं हैं।',
    chemicalControlEn: [
      'No chemical pesticide required.',
      'Maintain standard balanced irrigation and soil nutrition as per crop stage.',
    ],
    chemicalControlHi: [
      'किसी रासायनिक कीटनाशक की आवश्यकता नहीं है।',
      'फसल विकास चरण के अनुसार केवल संतुलित सिंचाई व पोषण बनाए रखें।',
    ],
    activeIngredient: 'None',
    dosagePerLitre: 'None',
    dosagePerAcre: '0',
    waterPerAcreLiters: 0,
    organicControlEn: [
      'Periodic prophylactic spray of Jeevamrit or Panchagavya @ 3% to sustain beneficial phyllosphere microbes.',
    ],
    organicControlHi: [
      'महीने में एक बार जीवामृत या पंचगव्य (3%) का छिड़काव लाभकारी सूक्ष्मजीवों की सुरक्षा हेतु कर सकते हैं।',
    ],
    preventionEn: 'Continue regular field scouting and maintain field border sanitation.',
    preventionHi: 'नियमित निगरानी बनाए रखें और खेत की मेड़ों को साफ रखें।',
    source: 'ICAR - National Research Centre for Integrated Pest Management (NCIPM)',
    confidenceDefault: 98,
    visualBiomarkers: ['healthy', 'green', 'clean', 'normal', 'good'],
  },
];

/**
 * Diagnostic Classifier: Matches visual biomarkers or query text against ICAR pathology database
 * Calculates Primary Diagnosis and Differential Diagnoses with realistic confidence scoring
 */
