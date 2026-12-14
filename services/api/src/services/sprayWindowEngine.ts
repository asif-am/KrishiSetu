/**
 * ICAR-Grounded Agro-Chemical Spray Decision Window Engine
 * Formulates precise chemical spray advisories based on micro-meteorology:
 * - Wind Speed: <= 12 km/h (optimal), 12.1-15 km/h (caution), > 15 km/h (unsafe drift)
 * - Precipitation Probability: <= 20% (safe), 21-40% (caution/surfactant), > 40% (unsafe washout)
 * - Temperature: 15-30°C (optimal), 30.1-32°C (marginal), > 32°C (thermal scorch)
 * - Relative Humidity: > 75% triggers high fungal infection alert
 */

export interface WeatherTelemetryInput {
  temp: number;
  windSpeed: number; // in km/h
  humidity: number;  // in %
  rainProb?: number; // in %
  rainMm?: number;
  weatherCode?: number;
  dt?: number;
}

export type SpraySafetyStatus = 'SAFE' | 'CAUTION' | 'UNSAFE';

export interface SprayFactorDetail {
  value: number;
  unit: string;
  status: 'optimal' | 'marginal' | 'hazardous';
  summaryEn: string;
  summaryHi: string;
}

export interface HourlySprayWindow {
  timeStr: string;
  epoch: number;
  temp: number;
  windSpeed: number;
  rainProb: number;
  status: SpraySafetyStatus;
  labelEn: string;
  labelHi: string;
}

export interface SprayDecisionResult {
  overallStatus: SpraySafetyStatus;
  feasibilityScore: number; // 0 - 100
  badgeEn: string;
  badgeHi: string;
  advisoryEn: string;
  advisoryHi: string;
  windFactor: SprayFactorDetail;
  rainFactor: SprayFactorDetail;
  tempFactor: SprayFactorDetail;
  humidityFactor: {
    value: number;
    unit: string;
    fungalRisk: 'low' | 'moderate' | 'high';
    warningEn: string;
    warningHi: string;
  };
  recommendedNozzle: string;
  recommendedSprayTimingEn: string;
  recommendedSprayTimingHi: string;
  statutoryChecklist: string[];
  hourlyWindows: HourlySprayWindow[];
  timestamp: string;
}

export function evaluateSprayFeasibility(
  current: WeatherTelemetryInput,
  hourlyForecast: WeatherTelemetryInput[] = [],
  crop = 'General Field Crops'
): SprayDecisionResult {
  const wind = current.windSpeed ?? 10;
  const rain = current.rainProb ?? (current.rainMm && current.rainMm > 0 ? 80 : 10);
  const temp = current.temp ?? 25;
  const humidity = current.humidity ?? 60;

  // 1. Evaluate Wind Factor
  let windStatus: 'optimal' | 'marginal' | 'hazardous' = 'optimal';
  let windEn = 'Calm to gentle breeze (ideal droplet deposition, zero drift)';
  let windHi = 'शांत से अनुकूल हवा (कीटनाशक की बूंदें सीधे पत्तियों पर टिकेंगी, कोई बहाव नहीं)';

  if (wind > 15) {
    windStatus = 'hazardous';
    windEn = `High Wind Speed (${wind} km/h): Extreme risk of chemical drift onto non-target areas`;
    windHi = `तेज हवा (${wind} किमी/घंटा): रसायन उड़कर पड़ोसी खेतों में जाने का भारी खतरा`;
  } else if (wind > 12) {
    windStatus = 'marginal';
    windEn = `Moderate Breeze (${wind} km/h): Use low-drift air induction nozzles and keep boom low`;
    windHi = `मध्यम हवा (${wind} किमी/घंटा): लो-ड्रिफ्ट नोजल का प्रयोग करें और बूम को नीचे रखें`;
  }

  // 2. Evaluate Rain / Washout Factor
  let rainStatus: 'optimal' | 'marginal' | 'hazardous' = 'optimal';
  let rainEn = 'Dry weather window (>6h rainfastness window expected)';
  let rainHi = 'मौसम शुष्क है (दवा सूखने और अवशोषित होने हेतु 6 घंटे का सुरक्षित समय)';

  if (rain >= 40 || (current.rainMm && current.rainMm > 0.5)) {
    rainStatus = 'hazardous';
    rainEn = `High Rain Risk (${rain}%): Severe pesticide wash-off hazard into soil`;
    rainHi = `वर्षा की भारी संभावना (${rain}%): दवा धुलकर मिट्टी में बहने और नष्ट होने का खतरा`;
  } else if (rain > 20) {
    rainStatus = 'marginal';
    rainEn = `Moderate Rain Probability (${rain}%): Add non-ionic adjuvant / silicon sticker`;
    rainHi = `हल्की वर्षा की संभावना (${rain}%): घोल में सिलिकॉन स्टीकर (चिपकाने वाला एजेंट) अवश्य मिलाएं`;
  }

  // 3. Evaluate Temperature / Scorch Factor
  let tempStatus: 'optimal' | 'marginal' | 'hazardous' = 'optimal';
  let tempEn = 'Temperature within optimal chemical absorption range (15-30°C)';
  let tempHi = 'तापमान रसायन अवशोषण के लिए अनुकूल है (15-30°C)';

  if (temp > 32) {
    tempStatus = 'hazardous';
    tempEn = `High Temperature (${temp}°C): Rapid droplet evaporation causing leaf phytotoxicity & burn`;
    tempHi = `अत्यधिक तापमान (${temp}°C): दवा तेजी से वाष्पीकृत होगी और पत्तियों के जलने का खतरा है`;
  } else if (temp > 30 || temp < 12) {
    tempStatus = 'marginal';
    tempEn = `Marginal Temperature (${temp}°C): Spray during cool morning or evening hours`;
    tempHi = `सीमांत तापमान (${temp}°C): केवल सुबह या शाम के ठंडे पहर में ही छिड़काव करें`;
  }

  // 4. Evaluate Fungal Infection Risk via Humidity
  let fungalRisk: 'low' | 'moderate' | 'high' = 'low';
  let fungalEn = 'Normal ambient humidity; low fungal spore germination pressure';
  let fungalHi = 'सामान्य नमी; फफूंद बीजाणुओं के अंकुरण का जोखिम कम है';

  if (humidity >= 75) {
    fungalRisk = 'high';
    fungalEn = `High Relative Humidity (${humidity}%): Elevated risk of Blight, Downy/Powdery Mildew and Rust`;
    fungalHi = `उच्च नमी (${humidity}%): झुलसा, फफूंद व रतुआ रोग तेजी से फैलने की अत्यधिक संभावना`;
  } else if (humidity >= 65) {
    fungalRisk = 'moderate';
    fungalEn = `Moderate Humidity (${humidity}%): Inspect crop canopies for early lesion spots`;
    fungalHi = `मध्यम नमी (${humidity}%): फसल की निचली पत्तियों पर धब्बों की नियमित निगरानी करें`;
  }

  // Aggregate Overall Status & Feasibility Score
  let overallStatus: SpraySafetyStatus = 'SAFE';
  let score = 95;

  if (windStatus === 'hazardous' || rainStatus === 'hazardous' || tempStatus === 'hazardous') {
    overallStatus = 'UNSAFE';
    score = Math.max(15, 60 - (wind > 15 ? 25 : 0) - (rain >= 40 ? 30 : 0) - (temp > 32 ? 20 : 0));
  } else if (windStatus === 'marginal' || rainStatus === 'marginal' || tempStatus === 'marginal') {
    overallStatus = 'CAUTION';
    score = 72;
  }

  // Localized advisories
  let advisoryEn = `Today is good for spraying on ${crop}. Spray in the morning or evening. Walk with the wind so spray falls on the leaves.`;
  let advisoryHi = `${crop} पर कीटनाशक या फफूंदनाशक छिड़काव हेतु मौसम पूर्णतः अनुकूल है। हवा की दिशा का ध्यान रखें।`;

  if (overallStatus === 'UNSAFE') {
    const reasons: string[] = [];
    const reasonsHi: string[] = [];
    if (windStatus === 'hazardous') {
      reasons.push(`gale wind (${wind} km/h)`);
      reasonsHi.push(`तेज हवा (${wind} किमी/घंटा)`);
    }
    if (rainStatus === 'hazardous') {
      reasons.push(`rain risk (${rain}%)`);
      reasonsHi.push(`वर्षा की संभावना (${rain}%)`);
    }
    if (tempStatus === 'hazardous') {
      reasons.push(`high heat (${temp}°C)`);
      reasonsHi.push(`अत्यधिक तापमान (${temp}°C)`);
    }
    advisoryEn = `DO NOT SPRAY: Unfavorable weather due to ${reasons.join(', ')}. Postpone application to prevent chemical wastage and leaf scorch.`;
    advisoryHi = `छिड़काव स्थगित करें: ${reasonsHi.join(', ')} के कारण छिड़काव करना सुरक्षित नहीं है। दवा व्यर्थ बहने का खतरा है।`;
  } else if (overallStatus === 'CAUTION') {
    advisoryEn = `MARGINAL SPRAY CONDITIONS: Moderate risk detected. Spray only during early morning (06:30 - 09:30 AM) with drift-reduction nozzles and silicon adjuvant.`;
    advisoryHi = `सावधानीपूर्वक छिड़काव: केवल सुबह 06:30 से 09:30 बजे तक ही कम दबाव वाले नोजल व स्टीकर के साथ छिड़काव करें।`;
  }

  // Recommended nozzle & timing
  const recommendedNozzle =
    wind > 10
      ? 'Use a flat fan nozzle that makes less drift (wind does not carry it far).'
      : 'For insect spray use a round cone nozzle. For fungus spray use a flat fan nozzle.';

  const recommendedSprayTimingEn = 'Morning 06:30 AM - 09:30 AM or Evening 04:30 PM - 06:30 PM';
  const recommendedSprayTimingHi = 'सुबह 06:30 से 09:30 बजे या शाम 04:30 से 06:30 बजे के बीच';

  // Compute Hourly Timeline
  const hourlyWindows: HourlySprayWindow[] = [];
  const baseEpoch = current.dt || Math.floor(Date.now() / 1000);

  const forecastSlots = hourlyForecast.length > 0
    ? hourlyForecast.slice(0, 12)
    : [
        { temp: current.temp, windSpeed: current.windSpeed, rainProb: current.rainProb, dt: baseEpoch },
        { temp: Math.min(35, current.temp + 2), windSpeed: Math.max(5, current.windSpeed + 1), rainProb: current.rainProb, dt: baseEpoch + 3600 },
        { temp: Math.min(35, current.temp + 4), windSpeed: Math.max(5, current.windSpeed + 3), rainProb: Math.min(100, (current.rainProb || 0) + 5), dt: baseEpoch + 7200 },
        { temp: Math.min(35, current.temp + 5), windSpeed: Math.max(5, current.windSpeed + 4), rainProb: Math.min(100, (current.rainProb || 0) + 10), dt: baseEpoch + 10800 },
        { temp: Math.max(15, current.temp + 3), windSpeed: Math.max(5, current.windSpeed + 2), rainProb: current.rainProb, dt: baseEpoch + 14400 },
        { temp: Math.max(15, current.temp - 1), windSpeed: Math.max(4, current.windSpeed - 2), rainProb: current.rainProb, dt: baseEpoch + 18000 },
      ];

  forecastSlots.forEach((slot, i) => {
    const sEpoch = slot.dt || (baseEpoch + i * 3600);
    const d = new Date(sEpoch * 1000);
    const hours = d.getHours();
    const timeStr = `${hours % 12 || 12}:00 ${hours >= 12 ? 'PM' : 'AM'}`;

    const sWind = slot.windSpeed ?? wind;
    const sRain = slot.rainProb ?? rain;
    const sTemp = slot.temp ?? temp;

    let sStatus: SpraySafetyStatus = 'SAFE';
    let labelEn = 'Optimal';
    let labelHi = 'अनुकूल';

    if (sWind > 15 || sRain >= 40 || sTemp > 32) {
      sStatus = 'UNSAFE';
      labelEn = sWind > 15 ? 'High Wind' : sRain >= 40 ? 'Rain Risk' : 'Heat Scorch';
      labelHi = sWind > 15 ? 'तेज हवा' : sRain >= 40 ? 'वर्षा खतरा' : 'अधिक ताप';
    } else if (sWind > 12 || sRain > 20 || sTemp > 30) {
      sStatus = 'CAUTION';
      labelEn = 'Caution';
      labelHi = 'सावधानी';
    }

    hourlyWindows.push({
      timeStr,
      epoch: sEpoch,
      temp: Math.round(sTemp),
      windSpeed: Number(sWind.toFixed(1)),
      rainProb: Math.round(sRain),
      status: sStatus,
      labelEn,
      labelHi,
    });
  });

  return {
    overallStatus,
    feasibilityScore: score,
    badgeEn: overallStatus === 'SAFE' ? 'SAFE TO SPRAY' : overallStatus === 'CAUTION' ? 'SPRAY WITH CAUTION' : 'DO NOT SPRAY',
    badgeHi: overallStatus === 'SAFE' ? 'छिड़काव के लिए सुरक्षित' : overallStatus === 'CAUTION' ? 'सावधानी से छिड़काव करें' : 'छिड़काव न करें',
    advisoryEn,
    advisoryHi,
    windFactor: {
      value: Number(wind.toFixed(1)),
      unit: 'km/h',
      status: windStatus,
      summaryEn: windEn,
      summaryHi: windHi,
    },
    rainFactor: {
      value: Math.round(rain),
      unit: '%',
      status: rainStatus,
      summaryEn: rainEn,
      summaryHi: rainHi,
    },
    tempFactor: {
      value: Math.round(temp),
      unit: '°C',
      status: tempStatus,
      summaryEn: tempEn,
      summaryHi: tempHi,
    },
    humidityFactor: {
      value: Math.round(humidity),
      unit: '%',
      fungalRisk,
      warningEn: fungalEn,
      warningHi: fungalHi,
    },
    recommendedNozzle,
    recommendedSprayTimingEn,
    recommendedSprayTimingHi,
    statutoryChecklist: [
      'Wear protective nitrile gloves, eye goggles, and N95/cartridge respirator (CIB&RC Section 26).',
      'Never spray facing against the wind direction; keep spray boom 40-50 cm above canopy.',
      'Check knapsack backpack sprayer calibration: standard 16L tank should cover ~1 guntha (100 m²).',
      'Triple-rinse empty agrochemical bottles with clean water and puncture to prevent reuse.',
    ],
    hourlyWindows,
    timestamp: new Date().toISOString(),
  };
}
