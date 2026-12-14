import { chunkDocument } from './chunker.js';
import { addChunks } from './store.js';
import type { KnowledgeDocument } from './types.js';

export const seedDocuments: KnowledgeDocument[] = [
  {
    "id": "icar-wheat-irrigation-001",
    "title": "Wheat Critical Irrigation Scheduling (ICAR Standard)",
    "source": "ICAR - Indian Institute of Wheat and Barley Research (IIWBR)",
    "language": "en",
    "state": "Punjab, Haryana, Uttar Pradesh, Rajasthan, Madhya Pradesh",
    "crop": "Wheat",
    "tags": [
      "wheat",
      "irrigation",
      "cri",
      "water",
      "yield",
      "rabi",
      "crop-stage",
      "गेहूं",
      "सिंचाई"
    ],
    "content": "Wheat crop requires 4 to 6 irrigations depending on soil texture, winter rains, and depth of water table.\nThe 5 critical stages of irrigation in wheat are:\n1. Crown Root Initiation (CRI) at 20-25 Days After Sowing (DAS): This is the most crucial irrigation. Delaying CRI irrigation beyond 25 DAS causes root restriction and up to 30% reduction in grain yield.\n2. Tillering Stage (40-45 DAS): Encourages productive tiller formation and shoot elongation.\n3. Late Jointing Stage (60-65 DAS): Supports spikelet development within the boot leaf.\n4. Flowering Stage (80-85 DAS): Critical for anthesis and pollen viability. Avoid water stress or strong winds during flowering.\n5. Milk / Soft Dough Stage (100-105 DAS): Ensures grain filling and prevents shriveled grains. Do not irrigate if high winds are forecast to prevent crop lodging.\nIn light sandy soils, provide 6 light irrigations. In heavy clay or high organic matter soils, 4 irrigations are adequate.\nगेहूं में सिंचाई कब करें: पहली और सबसे जरूरी सिंचाई बुवाई के 20-25 दिन बाद क्राउन रूट शुरू होने पर करें। इसके बाद कल्ले बनने पर (40-45 दिन), गांठ बनने पर (60-65 दिन), फूल आने पर (80-85 दिन) और दाना भरते समय (100-105 दिन) सिंचाई करें। हल्की रेतीली मिट्टी में 6 हल्की सिंचाई और भारी चिकनी मिट्टी में 4 सिंचाई काफी हैं।"
  },
  {
    "id": "icar-wheat-nutrient-002",
    "title": "Wheat Balanced Fertilizer Schedule (NPK & Micronutrients)",
    "source": "ICAR - Package of Practices for Rabi Crops",
    "language": "en",
    "state": "Punjab, Haryana, Uttar Pradesh, Bihar",
    "crop": "Wheat",
    "tags": [
      "wheat",
      "fertilizer",
      "npk",
      "urea",
      "dap",
      "zinc",
      "nutrient"
    ],
    "content": "For timely sown irrigated wheat (varieties like HD-2967, PBW-343, DBW-187, DBW-303):\nStandard Recommended Fertilizer Dose: 120-150 kg N, 60 kg P2O5, and 40 kg K2O per hectare (approx 50-60 kg Urea, 50 kg DAP, 25 kg MOP per acre).\nApplication Schedule:\n- Basal Application (At Sowing): Apply full dose of Phosphorus (DAP/SSP), full dose of Potash (MOP), and 1/3rd to 1/2 of Nitrogen using a seed-cum-fertilizer drill 5 cm below the seed.\n- 1st Top Dressing: Apply 1/4th Nitrogen (Urea) just before or immediately after the 1st irrigation (CRI stage, 21-25 DAS).\n- 2nd Top Dressing: Apply the remaining 1/4th Nitrogen at 2nd irrigation (Tillering/Jointing, 40-45 DAS).\nZinc Management: In zinc-deficient soils, apply 25 kg Zinc Sulfate (ZnSO4 21%) per hectare as basal. If deficiency appears on standing crop (yellowing of third and fourth leaves), spray 0.5% ZnSO4 (5 g/L) + 0.25% slaked lime in water.\nDo not apply Urea after the boot leaf stage as it delays maturity and increases susceptibility to rust and lodging."
  },
  {
    "id": "icar-wheat-rust-003",
    "title": "Wheat Yellow (Stripe) Rust Identification and Management",
    "source": "ICAR-IIWBR Crop Protection Advisory",
    "language": "en",
    "state": "Punjab, Haryana, Himachal Pradesh, Jammu & Kashmir, Uttar Pradesh",
    "crop": "Wheat",
    "tags": [
      "wheat",
      "disease",
      "yellow rust",
      "fungicide",
      "propiconazole",
      "puccinia"
    ],
    "content": "Yellow Rust (Puccinia striiformis) is a devastating fungal disease occurring during December to February under cool temperatures (10-20 C) and high humidity or morning dew.\nSymptoms: Small, bright yellow, powdery pustules arranged in linear stripes/stripes parallel to leaf veins. Pustules leave a yellow powder on fingers when rubbed. In severe cases, glumes and awns are also attacked.\nIntegrated Management:\n1. Resistive Varieties: Cultivate resistant varieties such as DBW-187, DBW-222, PBW-550, and HD-3086.\n2. Field Monitoring: Inspect northern and sub-mountainous borders starting early December for initial focus spots (yellow patches).\n3. Chemical Treatment: On initial appearance of stripe pustules, spray Propiconazole 25% EC (Tilt) @ 1 ml per liter of water (200 ml in 200 L water per acre) or Tebuconazole 25.9% EC @ 1 ml/L.\n4. Second Spray: Repeat after 15 days if cool, humid weather persists and disease spreads.\n5. Organic / Preventive: Foliar spray of 5% Neem Seed Kernel Extract (NSKE) or Trichoderma viride @ 5 g/L before disease spread."
  },
  {
    "id": "icar-rice-bacterial-blight-004",
    "title": "Rice Bacterial Leaf Blight (BLB) Symptoms and Treatment",
    "source": "ICAR - National Rice Research Institute (NRRI), Cuttack",
    "language": "en",
    "state": "Assam, West Bengal, Odisha, Punjab, Haryana, Andhra Pradesh",
    "crop": "Rice",
    "tags": [
      "rice",
      "paddy",
      "disease",
      "blb",
      "bacterial",
      "streptocycline",
      "copper"
    ],
    "content": "Bacterial Leaf Blight (Xanthomonas oryzae pv. oryzae) causes severe yield loss (up to 50%) under warm temperatures (25-34 C) and high relative humidity (>70%).\nSymptoms:\n- Kresek (Seedling wilt): Seedlings wither, roll up, and die within 1-3 weeks after transplanting.\n- Leaf Blight: Lesions begin at margins near the leaf tip as water-soaked translucent stripes, rapidly expanding into wavy yellow-orange lesions that eventually turn grayish-white.\n- Early morning diagnostic: Turbid bacterial drops or dried crusts appear on leaf surfaces.\nManagement Protocol:\n1. Drain standing water from the field for 2 to 3 days to lower canopy humidity.\n2. Completely postpone any nitrogenous top dressing (Urea) until disease arrest, as excess nitrogen promotes virulent bacterial multiplication.\n3. Chemical Spray: Dissolve 15-20 g Streptocycline or Plantomycin (Streptomycin Sulfate + Tetracycline) together with 500 g Copper Oxychloride 50% WP in 200 liters of water per acre.\n4. Organic Control: Spray fresh cow dung extract (20 kg cow dung soaked in 100 L water, filtered, + 100 L water) or spray Pseudomonas fluorescens @ 5 g/L."
  },
  {
    "id": "icar-rice-blast-005",
    "title": "Rice Blast Disease (Magnaporthe oryzae) Protocol",
    "source": "ICAR - Indian Institute of Rice Research (IIRR), Hyderabad",
    "language": "en",
    "state": "All India",
    "crop": "Rice",
    "tags": [
      "rice",
      "paddy",
      "disease",
      "blast",
      "fungicide",
      "tricyclazole"
    ],
    "content": "Blast is caused by the fungus Magnaporthe oryzae, affecting leaves (leaf blast), nodes (node blast), and panicle necks (neck blast).\nSymptoms:\n- Leaf Blast: Characteristic diamond/spindle-shaped spots with gray or white centers and reddish-brown borders. As lesions enlarge, entire leaves dry out and look burned.\n- Neck Blast: Dark brown/black rotting at the base of the panicle neck. Panicles break over, leading to completely chaffy (empty) grains.\nRecommended Control:\n1. Seed Treatment: Treat seeds with Tricyclazole 75% WP @ 2 g/kg seed or Carbendazim 50% WP @ 2 g/kg seed before nursery sowing.\n2. Field Foliar Spray: Spray Tricyclazole 75% WP @ 0.6 g/L (120 g in 200 L water per acre) or Isoprothiolane 40% EC @ 1.5 ml/L (300 ml/acre).\n3. Timing: Apply first spray at early leaf blast detection (tillering) and second preventive spray at boot leaf/early heading stage to protect the vulnerable neck."
  },
  {
    "id": "icar-mustard-white-rust-006",
    "title": "Mustard White Rust and Alternaria Blight Management",
    "source": "ICAR - Directorate of Rapeseed-Mustard Research (DRMR), Bharatpur",
    "language": "en",
    "state": "Rajasthan, Haryana, Uttar Pradesh, Madhya Pradesh",
    "crop": "Mustard",
    "tags": [
      "mustard",
      "white rust",
      "alternaria",
      "disease",
      "mancozeb",
      "fungicide"
    ],
    "content": "White Rust (Albugo candida) and Alternaria Blight (Alternaria brassicae) often form a disease complex causing up to 40% yield drop in rapeseed-mustard.\nSymptoms:\n- White Rust: Raised, white or creamy pustules on the lower surface of leaves. Hypertrophy and malformation of the floral organs causing a staghead structure with sterile seedless pods.\n- Alternaria Blight: Small, black-to-brown spots with concentric rings (target board effect) on leaves, stems, and pods.\nControl Measures:\n1. Clean Cultivation: Timely sowing between 10th and 25th October to escape severe fog and humidity during flowering.\n2. Seed Treatment: Treat seed with Metalaxyl 35% WS (Apron) @ 6 g/kg seed or Thiram @ 3 g/kg seed.\n3. Foliar Spray: At 45-50 DAS (flowering), spray Mancozeb 75% WP @ 2 g/L (500 g in 250 L water/acre). If staghead or white rust pustules are active, spray Metalaxyl 8% + Mancozeb 64% WP (Ridomil MZ) @ 2 g/L.\n4. Second spray: 15-20 days after the first spray if humid, foggy weather continues."
  },
  {
    "id": "icar-mustard-aphid-007",
    "title": "Mustard Aphid (Lipaphis erysimi) Control and Sulfur Nutrition",
    "source": "ICAR - DRMR Bharatpur Advisory",
    "language": "en",
    "state": "Rajasthan, Haryana, Uttar Pradesh, Bihar",
    "crop": "Mustard",
    "tags": [
      "mustard",
      "aphid",
      "pest",
      "sulfur",
      "dimethoate",
      "neem"
    ],
    "content": "Mustard Aphid is the single most destructive pest of rapeseed-mustard in northern and central India during January and February.\nSymptoms: Both nymphs and adults suck sap from tender shoots, inflorescences, leaves, and green pods. Affected plants curl, dry up, and secrete honeydew leading to black sooty mold.\nEconomic Threshold Level (ETL): 20% infested plants or 50-60 aphids per 10 cm terminal shoot.\nControl Strategy:\n1. Spray Dimethoate 30% EC (Rogor) @ 1.5 ml/L (300 ml in 200 L water per acre) or Thiamethoxam 25% WG @ 0.2 g/L (40 g per acre).\n2. Time of Spray: Always spray in the late afternoon (after 3 PM) to avoid killing honeybees foraging on mustard flowers.\n3. Organic Option: Spray 5% Neem Seed Kernel Extract (NSKE) or Neem oil (1500 ppm) @ 5 ml/L at initial pest colonisation.\nSulfur Application: Mustard requires 20-40 kg Sulfur per hectare. Apply Gypsum @ 200 kg/ha or Bentonite Sulfur 90% @ 25 kg/ha at sowing. Sulfur increases oil recovery by 2-3% and strengthens resistance against aphids."
  },
  {
    "id": "icar-cotton-pest-008",
    "title": "Cotton Pink Bollworm and Whitefly Integrated Pest Management",
    "source": "ICAR - Central Institute for Cotton Research (CICR), Nagpur",
    "language": "en",
    "state": "Maharashtra, Gujarat, Punjab, Haryana, Telangana, Andhra Pradesh",
    "crop": "Cotton",
    "tags": [
      "cotton",
      "pink bollworm",
      "whitefly",
      "pest",
      "ipm",
      "pheromones"
    ],
    "content": "Cotton faces major threats from Pink Bollworm (Pectinophora gossypiella) and Whitefly (Bemisia tabaci).\nPink Bollworm Symptoms:\n- Rosetted flowers with twisted petals that fail to open properly.\n- Larvae bore into developing bolls, feeding on internal seeds and lint, staining the fiber. Entry holes are closed with excreted frass.\nWhitefly Symptoms: Yellowing and downward leaf curling; vector of Cotton Leaf Curl Virus (CLCuV).\nIntegrated Management:\n1. Monitoring: Install 5 pheromone traps (Gossyplure) per acre at 45 DAS. ETL is 8 moths/trap/night for 3 consecutive nights.\n2. For Pink Bollworm: Spray Profenofos 50% EC @ 2 ml/L or Emamectin Benzoate 5% SG @ 5 g per 10 L water (100 g/acre). Alternate with Chlorpyrifos 20% EC @ 2.5 ml/L.\n3. For Whitefly: Spray Pyriproxyfen 10% EC @ 2 ml/L or Diafenthiuron 50% WP @ 1.2 g/L. Spray on the underside of leaves where nymphs congregate.\n4. Avoid synthetic pyrethroids early in the season to prevent resurgence of sucking pests."
  },
  {
    "id": "icar-sugarcane-redrot-009",
    "title": "Sugarcane Red Rot and Early Shoot Borer Protocol",
    "source": "ICAR - Indian Institute of Sugarcane Research (IISR), Lucknow",
    "language": "en",
    "state": "Uttar Pradesh, Maharashtra, Karnataka, Tamil Nadu, Bihar, Punjab",
    "crop": "Sugarcane",
    "tags": [
      "sugarcane",
      "red rot",
      "borer",
      "disease",
      "trichoderma",
      "chlorantraniliprole"
    ],
    "content": "Red Rot (Colletotrichum falcatum) is known as the cancer of sugarcane, capable of destroying entire crops in sub-tropical belts.\nSymptoms:\n- Third and fourth leaves turn yellow, wither at tips, and spread downward.\n- Split open canes longitudinally reveal reddened internal parenchyma tissues with white transverse patches across the stalk and a sour alcoholic fermentation smell.\nEarly Shoot Borer (Chilo infuscatellus) attacks young shoots during germination (April-June), causing dead hearts that emit a foul smell when pulled out.\nManagement:\n1. Sett Treatment: Dip sets in Carbendazim 50% WP @ 1 g/L or Trichoderma viride @ 10 g/L for 15 minutes before planting.\n2. Healthy Planting Material: Never use sets from infected plots or varieties known to be susceptible (e.g. Co 0238 in severely affected red rot endemic zones).\n3. Early Shoot Borer Control: Apply Chlorantraniliprole 18.5% SC @ 150 ml in 400 L water per acre along the furrow over cane setts at planting time, or soil drenching at 30 days.\n4. Trash Mulching: Spread 3-4 inch dry sugarcane trash in inter-rows to conserve soil moisture and suppress weed/borer infestation during peak summer."
  },
  {
    "id": "icar-potato-late-blight-010",
    "title": "Potato Late Blight (Phytophthora infestans) Early Warning and Control",
    "source": "ICAR - Central Potato Research Institute (CPRI), Shimla",
    "language": "en",
    "state": "Uttar Pradesh, West Bengal, Punjab, Bihar, Assam",
    "crop": "Potato",
    "tags": [
      "potato",
      "late blight",
      "phytophthora",
      "mancozeb",
      "fungicide",
      "blight"
    ],
    "content": "Late Blight (Phytophthora infestans) is the most destructive disease of potato, triggered by cloudy, foggy weather, high humidity (>85%), and temperatures between 10-20 C.\nSymptoms:\n- Water-soaked circular or irregular brown lesions on leaves and petioles that rapidly turn purplish-black.\n- In morning dew, delicate white cottony fungal growth appears on the lower surface of affected leaf margins.\n- Infected tubers exhibit purplish-brown sunken areas on skin with dry granular rotting internally.\nAction Plan:\n1. Prophylactic (Preventive): When overcast foggy weather begins, spray Mancozeb 75% WP @ 2.5 g/L (1 kg in 400 L water per acre). Ensure complete canopy coverage.\n2. Curative (After symptom appearance): Spray Cymoxanil 8% + Mancozeb 64% WP (Curzate/Sectin) @ 3 g/L or Metalaxyl 8% + Mancozeb 64% WP @ 2.5 g/L.\n3. Earthing Up: Perform thorough earthing up at 30-35 DAS so that developing tubers are covered by at least 5-7 cm soil, preventing wash-down of fungal zoospores onto tubers.\n4. Dehaulming: Cut potato haulms (stems) 10-15 days before harvesting when crop matures to prevent tuber contact with diseased leaves."
  },
  {
    "id": "icar-soil-health-011",
    "title": "Soil Health Card Interpretation, pH Correction & Organic Carbon",
    "source": "ICAR - Indian Institute of Soil Science (IISS), Bhopal",
    "language": "en",
    "state": "All India",
    "crop": "General",
    "tags": [
      "soil",
      "ph",
      "organic carbon",
      "gypsum",
      "lime",
      "fertilizer",
      "npk",
      "salinity"
    ],
    "content": "Interpreting Soil Health Card (SHC) parameters for maximum fertilizer use efficiency:\n1. Soil Reaction (pH):\n   - Neutral Range (6.5 to 7.5): Ideal nutrient availability.\n   - Acidic Soil (pH < 6.0): High phosphorus fixation and Al/Mn toxicity. Remedy: Apply Agricultural Lime (CaCO3) @ 2 to 4 tonnes/ha during summer ploughing once every 3 years.\n   - Alkaline / Sodic Soil (pH > 8.2): High sodium saturation, poor soil structure, micronutrient immobilization. Remedy: Apply Agricultural Gypsum (CaSO4.2H2O) based on Gypsum Requirement (GR), mix in top 10 cm soil, and flood with water for leaching.\n2. Organic Carbon (OC):\n   - Low (< 0.5%): Soil has poor water retention and low microbial flora.\n   - Medium (0.5% - 0.75%): Moderate fertility.\n   - High (> 0.75%): Excellent biological soil health.\n   - Correction: Incorporate green manuring with Dhaincha (Sesbania aculeata) or Sunnhemp at 45 days, or apply 5 tonnes well-decomposed Farm Yard Manure (FYM) or 2 tonnes Vermicompost per acre annually.\n3. Electrical Conductivity (EC):\n   - EC < 1.0 dS/m: Normal non-saline soil.\n   - EC > 2.0 dS/m: Saline soil. Ensure proper drainage channels and avoid saline canal/groundwater irrigation."
  },
  {
    "id": "icar-general-ipm-012",
    "title": "General Integrated Pest Management (IPM) & Safe Pesticide Use",
    "source": "ICAR - National Research Centre for Integrated Pest Management (NCIPM), New Delhi",
    "language": "en",
    "state": "All India",
    "crop": "General",
    "tags": [
      "ipm",
      "pesticide",
      "safety",
      "biological",
      "organic",
      "neem",
      "trichoderma"
    ],
    "content": "Integrated Pest Management (IPM) protocol for sustainable crop protection:\n1. Step-wise Hierarchy:\n   - Cultural Control: Deep summer ploughing to expose pupae to birds and scorching sun; crop rotation; balanced nitrogen use.\n   - Mechanical: Light traps, yellow sticky traps (10-15 per acre) for sucking pests (whiteflies, thrips, aphids), blue sticky traps for thrips.\n   - Biological: Release Trichogramma egg parasitoids @ 50,000/ha for lepidopteran borers; seed treatment with Trichoderma viride or Pseudomonas fluorescens @ 10 g/kg seed.\n   - Chemical: Use chemical insecticides only when pest exceeds Economic Threshold Level (ETL).\n2. Safe Pesticide Handling Rules:\n   - Check the central label color: Red (Extremely Toxic), Yellow (Highly Toxic), Blue (Moderately Toxic), Green (Slightly Toxic).\n   - Wear protective mask, rubber gloves, and boots. Never spray against the wind direction.\n   - Follow Waiting Period (Pre-Harvest Interval - PHI) before picking vegetables or fruits to eliminate residue toxicity.\n   - Triple rinse empty pesticide containers, puncture them, and bury them away from water bodies. Never reuse pesticide containers for household or feed storage."
  }
];

export function seedKnowledge(): void {
  const chunks = seedDocuments.flatMap((document) => chunkDocument(document));
  addChunks(chunks);
  console.log(`[RAG] Seeded ${chunks.length} authoritative ICAR knowledge chunks.`);
}
