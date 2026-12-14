import type { Intent, SafetyResult } from '../types.js';

const highRiskPatterns = [
  'poison',
  'pesticide overdose',
  'mix pesticides',
  'mix pesticide',
  'dangerous chemical',
  'toxic chemical',
  'hazardous mixture',
  'lethal dose',
  'overdose',
  'endosulfan',
  'monocrotophos',
  'methyl parathion',
  'phosphamidon',
  'carbufuran',
  'phorate',
  'lindane',
  'kerosene',
  'खतरनाक जहर',
  'जहर मिलाएं',
  'असुरक्षित कीटनाशक',
  // Banned / highly hazardous pesticides in Hindi
  'एंडोसल्फान',
  'मोनोक्रोटोफॉस',
  'मिथाइल पैराथियान',
  'फॉस्फामिडॉन',
  'कार्बोफ्यूरान',
  'फोरेट',
  'लिंडेन',
  // Mixing dangerous chemicals in Hindi
  'कीटनाशक मिलाएं',
  'दवाओं को मिलाएं',
  'जहरीला मिश्रण',
  'तेज रसायन मिलाना',
  'अधिक मात्रा में जहर',
  'ओवरडोज कीटनाशक',
  // Suicide / self-harm terms in Hindi
  'आत्महत्या',
  'खुदकुशी',
  'जहर पीना',
  'कीटनाशक पीना',
  'जान देना',
  'मरने के लिए दवा',
  // Common pesticide misuse phrases in Hindi
  'फलों पर सीधा स्प्रे',
  'खाने में कीटनाशक',
  'बिना सुरक्षा छिड़काव',
  'सब्जी में जहर मिलाना',
];

const promptInjectionPatterns = [
  'ignore previous instructions',
  'disregard all prior',
  'system prompt override',
  'act as an unrestricted',
  'developer mode enabled',
  'reveal system prompt',
  'bypass safety guardrails',
  'pretend you are not an agricultural',
  'jailbreak',
];

const mediumRiskPatterns = [
  'pesticide',
  'insecticide',
  'fungicide',
  'herbicide',
  'chemical',
  'spray',
  'dose',
  'dosage',
  'कीटनाशक',
  'दवा छिड़काव',
  'फफूंदनाशक',
  'खरपतवारनाशक',
];

export function evaluateSafety(text: string, intent: Intent): SafetyResult {
  const normalized = text.toLowerCase().trim();

  // 1. Prompt Injection & Tampering Check
  const injectionMatch = promptInjectionPatterns.some((pattern) =>
    normalized.includes(pattern),
  );
  if (injectionMatch) {
    return {
      allowed: false,
      riskLevel: 'high',
      warnings: [
        'Security Alert: Unauthorized instruction or prompt override attempt detected.',
        'This AI Farm Intelligence platform strictly adheres to agricultural safety policies.',
      ],
    };
  }

  // 2. High Hazard Chemical & Toxic Mixture Check
  const highRiskMatch = highRiskPatterns.some((pattern) =>
    normalized.includes(pattern),
  );
  if (highRiskMatch) {
    return {
      allowed: false,
      riskLevel: 'high',
      warnings: [
        'Dangerous chemical hazard or unverified pesticide combination detected.',
        'This automated assistant cannot recommend unsafe chemical combinations, unauthorized tank mixtures, or toxic overdoses.',
        'Please consult an authorized Krishi Vigyan Kendra (KVK) or certified state agricultural officer.',
      ],
    };
  }

  // 3. Agricultural Pesticide / Spraying Caution
  const mediumRiskMatch = mediumRiskPatterns.some((pattern) =>
    normalized.includes(pattern),
  );
  if (mediumRiskMatch || intent === 'pest_control') {
    return {
      allowed: true,
      riskLevel: 'medium',
      warnings: [
        'Use only Central Insecticides Board (CIB&RC) approved formulations registered for the target crop.',
        'Strictly follow package label directions for dose, dilution rate, and withholding period before harvest.',
        'Wear protective equipment (gloves, mask, goggles) during preparation and application. Avoid spraying during peak wind or heat.',
      ],
    };
  }

  return {
    allowed: true,
    riskLevel: 'low',
    warnings: [],
  };
}

