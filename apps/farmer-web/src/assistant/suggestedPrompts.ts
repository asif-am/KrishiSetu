export interface SuggestedPrompt {
  icon: string;
  text: string;
}

export function getSuggestedPrompts(language: string): SuggestedPrompt[] {
  return [
    {
      icon: "sprout",
      text:
        language === "hi"
          ? "गेहूं में पहली सिंचाई और यूरिया की सही मात्रा क्या है?"
          : "When should I give first water and urea to wheat? (20–25 days after sowing)",
    },
    {
      icon: "crop",
      text:
        language === "hi"
          ? "टमाटर के पत्तों में पीलापन और मुड़न का क्या उपाय है?"
          : "Tomato leaves are turning yellow and curling. What is the cure?",
    },
    {
      icon: "flask",
      text:
        language === "hi"
          ? "मिट्टी का pH 7.8 होने पर कौन सी खाद डालनी चाहिए?"
          : "My soil pH is 7.8. Which fertilizer should I add?",
    },
    {
      icon: "droplets",
      text:
        language === "hi"
          ? "सर्दियों में हल्की दोमट मिट्टी में सिंचाई का अंतराल क्या रखें?"
          : "In winter, how many days after watering should I water light soil again?",
    },
  ];
}
