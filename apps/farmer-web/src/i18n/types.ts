export type LanguageCode = 'en' | 'hi';

export interface Translation {
  appName: string;
  tagline: string;

  // Navigation
  dashboard: string;
  assistant: string;
  community: string;
  myFarm: string;
  crops: string;
  soil: string;
  weather: string;
  market: string;
  marketplace: string;
  alerts: string;
  settings: string;
  overview: string;

  // Greetings & Status
  welcome: string;
  goodMorning: string;
  welcomeFarmer: string;
  cropHealth: string;
  farmHealth: string;
  soilHealth: string;
  irrigation: string;

  // Farm Metrics
  farmArea: string;
  fields: string;
  activeCrops: string;
  soilTests: string;

  // Voice & Assistant
  askFarmAI: string;
  askQuestion: string;
  typeQuestion: string;
  askAnything: string;
  personalized: string;
  quickActions: string;
  speak: string;
  listening: string;
  send: string;
  addPhoto: string;
  attachPhoto: string;
  removePhoto: string;
  voiceMode: string;
  photoMode: string;
  tapToSpeak: string;
  aiAssistantGreeting: string;

  // Lists & Activity
  recentQuestions: string;
  noQuestions: string;
  noData: string;

  // Severity / Conditions
  healthy: string;
  attentionNeeded: string;
  critical: string;

  today: string;
  tomorrow: string;

  selectLanguage: string;
  language: string;

  // Loading & Network States
  loading: string;
  thinking: string;
  error: string;
  retry: string;
  refresh: string;
  online: string;
  offline: string;
  connected: string;
  unavailable: string;
  backendStatus: string;
  noBackend: string;

  // Entities
  context: string;
  name: string;
  area: string;
  crop: string;
  variety: string;
  stage: string;

  // Actions
  addFarm: string;
  addField: string;
  addCrop: string;
  addSoilTest: string;
  noFarm: string;

  // Subtitles
  dashboardSubtitle: string;
  assistantSubtitle: string;
  communitySubtitle: string;
  farmSubtitle: string;
  cropsSubtitle: string;
  soilSubtitle: string;
  weatherSubtitle: string;
  marketSubtitle: string;
  alertsSubtitle: string;
  settingsSubtitle: string;

  // Common Buttons
  save: string;
  cancel: string;
  close: string;
  back: string;
  viewAll: string;

  // Community / Kisan Chopal
  newPost: string;
  postCategoryAll: string;
  postCategoryPests: string;
  postCategoryMandi: string;
  postCategoryIrrigation: string;
  postCategoryGeneral: string;
  helpful: string;
  comments: string;
  shareAdvice: string;
  typePostPlaceholder: string;
  postButton: string;
  noPostsYet: string;
  verifiedAgronomist: string;

  // Soil OCR & Diagnostic
  soilHealthCard: string;
  scanCard: string;
  uploadCardPhoto: string;
  analyzingCard: string;
  extractedNutrients: string;
  confidenceHigh: string;
  confidenceMedium: string;
  confidenceLow: string;
  autoFillSuccess: string;
  fertilizerRecommendation: string;
  urea: string;
  dap: string;
  mop: string;
  phLevel: string;
  organicCarbon: string;
  nitrogen: string;
  phosphorus: string;
  potassium: string;

  // Auth & Profile
  signIn: string;
  signOut: string;
  farmerProfile: string;
  phoneNumber: string;
  enterPin: string;
  loginButton: string;
  demoProfiles: string;
  acresUnit: string;
  primaryCrop: string;
  village: string;
  district: string;
  state: string;

  // Dashboard & Shortcuts
  todaysRecommendations: string;
  askAIAction: string;
  irrigationAdvisory: string;
  diseaseAlert: string;
  quickShortcuts: string;
  chatWithAI: string;
  scanCrop: string;
  marketPrices: string;
  trackedCrops: string;
  soilHealthNutrients: string;
  soilCardButton: string;
  overallStatus: string;
  humidity: string;
  rain: string;
  wind: string;
  ideal: string;
  medium: string;
  high: string;
  low: string;
  refreshing: string;
  goodHealth: string;
  moderateHealth: string;

  // Navigation & Shell
  cropScanner: string;
  instantLeafScan: string;
  scanLeafNow: string;
  agriMenu: string;
  systemOnline: string;
  localMode: string;
  cloudAI: string;
  backToDashboard: string;

  // Single-User Auth & Settings
  createAccount: string;
  editProfile: string;
  logoutConfirm: string;
  stayLoggedInNotice: string;
  loginPrompt: string;
  registerPrompt: string;
  pinHelper: string;
  saveCropBtn: string;
  saveFieldBtn: string;
  saveFarmBtn: string;
  saveSoilTestBtn: string;
  fieldLabel: string;
  selectField: string;
  accountDetails: string;
  saveChanges: string;
}
