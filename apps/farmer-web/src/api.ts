import {
  apiClient,
  buildQuery,
  deleteCachedEntity,
  enqueueMutation,
  getAuthToken,
  HttpError,
  makeTempId,
  putCachedEntity,
  request,
  runWithOfflineFallback,
} from "./services/httpClient";
import type {
  AIFarmAlert,
  AIRequest,
  AIResponse,
  CommunityComment,
  CommunityPost,
  Crop,
  Farm,
  FarmReminder,
  FertilizerPrescriptionResult,
  Field,
  MandiRate,
  MarketFeedStatus,
  ModelMode,
  SoilOcrResult,
  SoilTest,
  SprayDecisionResult,
  StoredNotification,
  STTResponse,
  TTSResponse,
} from "./apiTypes";

export * from "./apiTypes";
export { apiClient, HttpError, enqueueMutation, putCachedEntity, deleteCachedEntity };

import {
  guessVoiceBase,
  normalizeServerAddress,
  readServerConfig,
  saveServerConfig,
} from "./services/serverConfig";

/*
 * The server address can come from two places:
 *   1. the value saved on this device from the Settings page, and
 *   2. the build-time value (VITE_API_URL), or localhost as the last resort.
 * The saved value wins, so a phone can point at the farm computer without a
 * new build. These are `let` on purpose: every call reads the current value.
 */
export const DEFAULT_API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") || "http://localhost:4000/api/v1";

export let API_URL = readServerConfig().apiBase || DEFAULT_API_URL;

export function aiUrlFor(apiBase: string): string {
  const rawAiUrl = import.meta.env.VITE_AI_SERVICE_URL?.replace(/\/$/, "");
  // A saved server address always wins over the build-time assistant address.
  if (apiBase !== DEFAULT_API_URL) return `${apiBase}/assistant`;
  if (!rawAiUrl) return `${apiBase}/assistant`;
  if (rawAiUrl.endsWith("/assistant")) return rawAiUrl;
  if (rawAiUrl.endsWith("/api/v1")) return `${rawAiUrl}/assistant`;
  return `${rawAiUrl}/api/v1/assistant`;
}

export function speechUrlFor(apiBase: string, savedVoice: string): string {
  if (savedVoice) return savedVoice;
  const envSpeech = (
    import.meta.env.VITE_SPEECH_URL || import.meta.env.VITE_SPEECH_SERVICE_URL
  )?.replace(/\/$/, "");
  if (apiBase !== DEFAULT_API_URL) return guessVoiceBase(apiBase);
  return envSpeech || "http://localhost:4109";
}

export let AI_URL = aiUrlFor(API_URL);
export let SPEECH_URL = speechUrlFor(API_URL, readServerConfig().voiceBase);

/** Saves a new server address on this device and uses it from now on. */
export function setServerAddress(address: string, voiceAddress = ""): string {
  const apiBase = normalizeServerAddress(address) || DEFAULT_API_URL;
  const voiceBase = voiceAddress.trim() ? normalizeServerAddress(voiceAddress).replace(/\/api\/v\d+$/i, "") : "";
  API_URL = apiBase;
  AI_URL = aiUrlFor(apiBase);
  SPEECH_URL = speechUrlFor(apiBase, voiceBase);
  saveServerConfig(apiBase === DEFAULT_API_URL ? "" : apiBase, voiceBase);
  return apiBase;
}

/** Removes the saved address and goes back to the build-time value. */
export function resetServerAddress(): void {
  setServerAddress(DEFAULT_API_URL, "");
}

type RequestOptions = { signal?: AbortSignal | null };

interface PathologyDifferential {
  id: string;
  crop: string;
  cropHi: string;
  disease: string;
  diseaseHi: string;
  scientificName?: string;
  pathogenType: "Fungal" | "Bacterial" | "Viral" | "Insect Pest" | "Healthy";
  severity: "High" | "Medium" | "Low";
  confidence: number;
}

interface DosageCalculation {
  chemicalName: string;
  totalChemical: string;
  totalWaterLiters: number;
  sprayTanks16L: number;
  statutoryWarning: string;
}

interface PathologyDiagnosis extends PathologyDifferential {
  favorableConditions?: string;
  phiDays?: number;
  reiHours?: number;
  differentials?: PathologyDifferential[];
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
  dosageCalculation: DosageCalculation;
}

function buildChatBody(payload: AIRequest) {
  const message = payload.text || (payload as { message?: string }).message || "";
  return {
    ...payload,
    message,
    text: message,
    preferredModel: payload.preferredModelMode,
    confirmAction: payload.confirmAction === true,
    image: payload.imageBase64
      ? { data: payload.imageBase64, base64: payload.imageBase64, mimeType: payload.imageMimeType || "image/jpeg" }
      : undefined,
  };
}

/** Shop goods and orders. Prices are whole rupees, as the admin types them. */
export interface MarketplaceProduct {
  id: string;
  title: string;
  category: string;
  priceRupees: number;
  unit: string;
  description?: string;
  stock: number;
  active?: boolean;
  demo?: boolean;
}

export interface MarketplaceOrderLine {
  productId: string;
  title: string;
  quantity: number;
  priceRupees: number;
}

export interface MarketplaceOrder {
  id: string;
  orderNo: string;
  items: MarketplaceOrderLine[];
  amountRupees: number;
  amountPaise: number;
  status: string;
  mode?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  note?: string;
  createdAt?: string;
}

const ADMIN_TOKEN_KEY = 'mp_admin_token';

export function readAdminToken(): string {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveAdminToken(token: string): void {
  try {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } catch {
    /* storage is off */
  }
}

export function clearAdminToken(): void {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    /* storage is off */
  }
}

/**
 * The shop admin is not a farmer account, so these calls carry their own
 * token and never touch the farmer session or log the farmer out.
 */
async function adminRequest<T>(path: string, init: { method?: string; data?: unknown } = {}): Promise<T> {
  const token = readAdminToken();
  const reply = await fetch(`${API_URL}/marketplace/admin${path}`, {
    method: init.method || 'GET',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(init.data !== undefined ? { body: JSON.stringify(init.data) } : {}),
  });
  const body = (await reply.json().catch(() => ({}))) as { error?: string; message?: string } & T;
  if (!reply.ok) {
    const message = body.error || body.message || `Request failed (${reply.status})`;
    const error = new Error(message) as Error & { status?: number };
    error.status = reply.status;
    throw error;
  }
  return body as T;
}

export const adminMarketplace = {
  login: (password: string) =>
    adminRequest<{ ok: boolean; token: string; defaultPassword?: boolean }>('/login', { method: 'POST', data: { password } }),
  products: () => adminRequest<{ ok: boolean; products: MarketplaceProduct[] }>('/products'),
  createProduct: (data: {
    title: string;
    category: string;
    priceRupees: number;
    unit?: string;
    description?: string;
    stock?: number;
  }) => adminRequest<{ ok: boolean; product: MarketplaceProduct }>('/products', { method: 'POST', data }),
  updateProduct: (id: string, data: Partial<{ title: string; priceRupees: number; stock: number; active: boolean }>) =>
    adminRequest<{ ok: boolean; product: MarketplaceProduct }>(`/products/${id}`, { method: 'PATCH', data }),
  deleteProduct: (id: string) => adminRequest<{ ok: boolean }>(`/products/${id}`, { method: 'DELETE' }),
  seedDemo: () => adminRequest<{ ok: boolean; inserted: number; message: string }>('/seed-demo', { method: 'POST' }),
  orders: () => adminRequest<{ ok: boolean; orders: MarketplaceOrder[] }>('/orders'),
};

export const api = {
  auth: {
    login: (phone: string, pin: string) =>
      request<{ userId: string; phone: string; token: string; profile?: any }>(API_URL, "/auth/login", {
        method: "POST",
        data: { phone, pin },
      }),
    register: (data: { phone: string; pin: string; [key: string]: any }) =>
      request<{ userId: string; phone: string; token: string; profile?: any }>(API_URL, "/auth/register", {
        method: "POST",
        data,
      }),
    clerkSync: (payload?: Record<string, unknown>) =>
      request<{ ok: boolean; userId: string; profile?: any; farms?: Farm[] }>(API_URL, "/auth/clerk-sync", {
        method: "POST",
        data: payload || {},
      }),
    googleStatus: () => request<{ configured: boolean }>(API_URL, "/auth/google/status"),
    me: () => request<{ ok: boolean; profile?: any }>(API_URL, "/auth/me"),
    updateProfile: (profile: any) =>
      request<{ ok: boolean; profile?: any }>(API_URL, "/auth/profile", { method: "PUT", data: profile }),
    session: () =>
      request<{ authenticated: boolean; userId: string; expiresAt: string }>(API_URL, "/auth/session"),
    logout: () => request<{ ok: boolean; message: string }>(API_URL, "/auth/logout", { method: "POST" }),
  },

  health: () =>
    request<{ ok: boolean; service: string; version: string; dependencies?: { database?: boolean } }>(
      API_URL,
      "/../../health",
    ),
  modules: () => request<{ modules: string[] }>(API_URL, "/modules"),

  weather: {
    get: (lat: number, lon: number, language = "en") =>
      request<{
        source: "openweather";
        updatedAt: string;
        timezoneOffset: number;
        location: { name?: string; country?: string; lat: number; lon: number };
        current: {
          temp: number;
          feelsLike: number;
          humidity: number;
          windSpeed: number;
          rainMm: number;
          weatherCode: number;
          condition: string;
        };
        hourly: Array<{ dt: number; temp: number; rainProb: number; weatherCode: number }>;
        spray?: SprayDecisionResult;
        daily: Array<{
          date: string;
          tempMax: number;
          tempMin: number;
          rainMm: number;
          rainProb: number;
          weatherCode: number;
          condition: string;
        }>;
      }>(API_URL, `/weather${buildQuery({ lat, lon, lang: language })}`),

    // Server-side place lookup for districts the client list does not know.
    geocode: (place: string) =>
      request<{ ok: boolean; latitude: number; longitude: number; name: string }>(API_URL, `/weather/geocode${buildQuery({ q: place })}`),

    sprayWindow: (params?: {
      lat?: number;
      lon?: number;
      crop?: string;
      temp?: number;
      windSpeed?: number;
      humidity?: number;
      rainProb?: number;
    }) =>
      request<{ ok: boolean; decision: SprayDecisionResult }>(API_URL, "/weather/spray-window", {
        method: "POST",
        data: params || {},
      }),
  },

  farms: {
    list: () =>
      request<{ farms: Farm[] }>(API_URL, `/farms`),
    get: (id: string) => request<Farm>(API_URL, `/farms/${id}`),
    create: (
      farm: {
        name: string;
        village?: string;
        district?: string;
        state?: string;
        country?: string;
        latitude?: number;
        longitude?: number;
        totalAreaAcres?: number;
        soilType?: string;
        irrigationType?: string;
        boundary?: [number, number][];
        primaryCrop?: string;
        cropVariety?: string;
      },
      options?: { skipOfflineQueue?: boolean },
    ): Promise<Farm & { defaultField?: Field }> =>
      runWithOfflineFallback(
        () => request(API_URL, "/farms", { method: "POST", data: farm }),
        async () => {
          const id = makeTempId("farm");
          await enqueueMutation("CREATE_FARM", farm, id, `${API_URL}/farms`);
          const optimistic: Farm = { ...farm, id, ownerId: "", createdAt: new Date().toISOString() };
          await putCachedEntity("farms", optimistic);
          return optimistic;
        },
        options?.skipOfflineQueue,
      ),
    update: (id: string, farm: Partial<Farm>) =>
      request<Farm>(API_URL, `/farms/${id}`, { method: "PATCH", data: farm }),
    remove: (id: string, options?: { skipOfflineQueue?: boolean }): Promise<void> =>
      runWithOfflineFallback(
        () => request<void>(API_URL, `/farms/${id}`, { method: "DELETE" }),
        async () => {
          await enqueueMutation("DELETE_FARM", { id }, id, `${API_URL}/farms/${id}`);
          await deleteCachedEntity("farms", id);
        },
        options?.skipOfflineQueue,
      ),
  },

  fields: {
    list: (farmId?: string) =>
      request<{ fields: Field[] }>(API_URL, `/fields${buildQuery({ farmId })}`),
    create: (
      field: {
        farmId: string;
        name: string;
        areaAcres?: number;
        soilType?: string;
        irrigationType?: string;
        latitude?: number;
        longitude?: number;
        polygon?: [number, number][];
        perimeterMeters?: number;
      },
      options?: { skipOfflineQueue?: boolean },
    ): Promise<Field> =>
      runWithOfflineFallback(
        () => request<Field>(API_URL, "/fields", { method: "POST", data: field }),
        async () => {
          const id = makeTempId("field");
          await enqueueMutation("CREATE_FIELD", field, id, `${API_URL}/fields`);
          const optimistic: Field = { ...field, id, createdAt: new Date().toISOString() };
          await putCachedEntity("fields", optimistic);
          return optimistic;
        },
        options?.skipOfflineQueue,
      ),
    remove: (id: string, options?: { skipOfflineQueue?: boolean }): Promise<void> =>
      runWithOfflineFallback(
        () => request<void>(API_URL, `/fields/${id}`, { method: "DELETE" }),
        async () => {
          await enqueueMutation("DELETE_FIELD", { id }, id, `${API_URL}/fields/${id}`);
          await deleteCachedEntity("fields", id);
        },
        options?.skipOfflineQueue,
      ),
    update: (id: string, field: Partial<Field>) =>
      request<Field>(API_URL, `/fields/${id}`, { method: "PATCH", data: field }),
    geojson: (farmId?: string) => request<any>(API_URL, `/fields/geojson${buildQuery({ farmId })}`),
  },

  reminders: {
    list: (params?: { farmId?: string }, options?: RequestOptions) =>
      request<{ reminders: FarmReminder[] }>(API_URL, `/reminders${buildQuery(params)}`, options),
    create: (reminder: {
      farmId?: string;
      fieldId?: string;
      cropId?: string;
      title: string;
      dueOn: string;
      source?: 'assistant' | 'manual' | 'alert';
    }) => request<FarmReminder>(API_URL, "/reminders", { method: "POST", data: reminder }),
    setStatus: (id: string, status: 'open' | 'done') =>
      request<FarmReminder>(API_URL, `/reminders/${id}`, { method: "PATCH", data: { status } }),
    remove: (id: string) => request<void>(API_URL, `/reminders/${id}`, { method: "DELETE" }),
  },

  activities: {
    list: (params?: { farmId?: string; fieldId?: string; cropId?: string }, options?: RequestOptions) =>
      request<{ activities: Array<Record<string, any>> }>(API_URL, `/activities${buildQuery(params)}`, options),
    create: (activity: {
      farmId?: string;
      fieldId?: string;
      cropId?: string;
      type?: string;
      notes?: string;
      quantity?: number;
      unit?: string;
      occurredOn?: string;
    }) => request<Record<string, any>>(API_URL, "/activities", { method: "POST", data: activity }),
  },

  crops: {
    list: (fieldId?: string) =>
      request<{ crops: Crop[] }>(API_URL, `/crops${buildQuery({ fieldId })}`),
    get: (id: string) => request<Crop>(API_URL, `/crops/${id}`),
    create: (
      crop: {
        fieldId?: string;
        farmId?: string;
        name: string;
        variety?: string;
        areaAcres?: number;
        season?: string;
        stage?: string;
        plantingDate?: string;
        expectedHarvestDate?: string;
        status?: string;
      },
      options?: { skipOfflineQueue?: boolean },
    ): Promise<Crop> =>
      runWithOfflineFallback(
        () => request<Crop>(API_URL, "/crops", { method: "POST", data: crop }),
        async () => {
          const id = makeTempId("crop");
          await enqueueMutation("CREATE_CROP", crop, id, `${API_URL}/crops`);
          const optimistic: Crop = {
            ...crop,
            id,
            fieldId: crop.fieldId || crop.farmId || "",
            status: crop.status || "active",
            createdAt: new Date().toISOString(),
          };
          await putCachedEntity("crops", optimistic);
          return optimistic;
        },
        options?.skipOfflineQueue,
      ),
    update: (id: string, crop: Partial<Crop>) =>
      request<Crop>(API_URL, `/crops/${id}`, { method: "PATCH", data: crop }),
    remove: (id: string, options?: { skipOfflineQueue?: boolean }): Promise<void> =>
      runWithOfflineFallback(
        () => request<void>(API_URL, `/crops/${id}`, { method: "DELETE" }),
        async () => {
          await enqueueMutation("DELETE_CROP", { id }, id, `${API_URL}/crops/${id}`);
          await deleteCachedEntity("crops", id);
        },
        options?.skipOfflineQueue,
      ),
  },

  soil: {
    list: (params?: { fieldId?: string; farmId?: string }) =>
      request<{ tests: SoilTest[] }>(API_URL, `/soil-tests${buildQuery(params)}`),
    create: (
      test: {
        fieldId: string;
        ph?: number;
        n?: number;
        p?: number;
        k?: number;
        organicCarbon?: number;
        ec?: number;
        moisture?: number;
        source?: string;
        testedAt?: string;
      },
      options?: { skipOfflineQueue?: boolean },
    ): Promise<SoilTest> =>
      runWithOfflineFallback(
        () => request<SoilTest>(API_URL, "/soil-tests", { method: "POST", data: test }),
        async () => {
          const id = makeTempId("soil");
          await enqueueMutation("CREATE_SOIL_TEST", test, id, `${API_URL}/soil-tests`);
          const now = new Date().toISOString();
          const optimistic: SoilTest = { ...test, id, testedAt: test.testedAt || now, createdAt: now };
          await putCachedEntity("soilTests", optimistic);
          return optimistic;
        },
        options?.skipOfflineQueue,
      ),
    fertilizerPrescription: (params: {
      crop?: string;
      fieldId?: string;
      acreage?: number;
      soilTest?: { ph?: number; n?: number; p?: number; k?: number; organicCarbon?: number; ec?: number; moisture?: number };
    }) =>
      request<{ ok: boolean; prescription: FertilizerPrescriptionResult }>(
        API_URL,
        "/soil/fertilizer-prescription",
        { method: "POST", data: params },
      ),
    fertilizerCrops: () =>
      request<{
        ok: boolean;
        crops: Array<{ key: string; crop: string; nKgPerAcre: number; pKgPerAcre: number; kKgPerAcre: number; splits: string; citation: string }>;
      }>(API_URL, "/soil/fertilizer-crops"),
    ocr: (image: string, mimeType?: string) =>
      request<{ success: boolean; provider: string; data: SoilOcrResult }>(API_URL, "/soil/ocr", {
        method: "POST",
        data: { image, mimeType },
      }),
  },

  market: {
    list: (params?: { state?: string; district?: string; category?: string; q?: string }, options?: RequestOptions) =>
      request<{
        ok: boolean;
        location: { state: string; district: string };
        feed?: MarketFeedStatus;
        rates: MandiRate[];
      }>(
        API_URL,
        `/market${buildQuery(params)}`,
        options,
      ),
    priceAlerts: {
      list: (options?: RequestOptions) =>
        request<{ ok: boolean; alerts: import("./types").PriceAlert[] }>(API_URL, "/market/price-alerts", options),
      create: (data: {
        commodity: string;
        mandi?: string;
        district?: string;
        state?: string;
        direction?: "above" | "below";
        targetPricePerQtl: number;
        language?: string;
      }) =>
        request<{ ok: boolean; alert: import("./types").PriceAlert }>(API_URL, "/market/price-alerts", {
          method: "POST",
          data,
        }),
      setStatus: (id: string, status: "open" | "off") =>
        request<{ ok: boolean; alert: import("./types").PriceAlert }>(API_URL, `/market/price-alerts/${id}/status`, {
          method: "POST",
          data: { status },
        }),
    },
    locations: (options?: RequestOptions) =>
      request<{ ok: boolean; locations: { state: string; districts: string[] }[] }>(API_URL, "/market/locations", options),
    variationFactors: (options?: RequestOptions) =>
      request<{
        ok: boolean;
        factors: Array<{
          factor: string;
          hindiTitle: string;
          impact: string;
          hindiImpact: string;
          explanation: string;
          hindiExplanation: string;
          icon: string;
        }>;
      }>(API_URL, "/market/variation-factors", options),
    summary: (options?: RequestOptions) =>
      request<{
        ok: boolean;
        summary: {
          topGainers: MandiRate[];
          topLosers: MandiRate[];
          belowMspAlerts: MandiRate[];
          highArrivalMandis: MandiRate[];
          totalTrackedCommodities: number;
          lastUpdated: string;
        };
      }>(API_URL, "/market/summary", options),
    webhook: (rates: Partial<MandiRate>[]) =>
      request<{ ok: boolean; success: boolean; ingestedCount: number; timestamp: string }>(
        API_URL,
        "/market/webhook",
        { method: "POST", data: rates },
      ),
  },

  ai: {
    health: () => request<{ ok: boolean; service: string; model?: string; mode?: ModelMode }>(AI_URL, "/health"),
    chat: (payload: AIRequest) => request<AIResponse>(AI_URL, "/chat", { method: "POST", data: buildChatBody(payload) }),
    chatStream: async (payload: AIRequest, onToken: (token: string) => void, signal?: AbortSignal): Promise<AIResponse> => {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(`${AI_URL}/chat/stream`, {
        method: "POST",
        headers,
        credentials: "include",
        signal,
        body: JSON.stringify(buildChatBody(payload)),
      });

      if (!response.ok) throw new Error(`Chat stream HTTP error: ${response.status}`);
      if (!response.body) throw new Error("Chat stream response body is null");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalResult: AIResponse | null = null;

      const handleLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line.startsWith("data: ")) return;
        const jsonStr = line.slice(6).trim();
        if (!jsonStr) return;
        try {
          const data = JSON.parse(jsonStr);
          if (data.type === "token" && typeof data.token === "string") onToken(data.token);
          else if (data.type === "done") finalResult = { ...data, answer: data.answer || data.reply || "" } as AIResponse;
        } catch {}
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        lines.forEach(handleLine);
      }

      if (buffer) handleLine(buffer);
      if (!finalResult) throw new Error("Chat stream ended without a final assistant response.");
      finalResult.answer = finalResult.answer || (finalResult as { reply?: string }).reply || "";
      return finalResult;
    },
    notifications: (params?: { language?: string; farmId?: string; fieldId?: string }) =>
      request<{ ok: boolean; alerts: AIFarmAlert[] }>(AI_URL, `/notifications${buildQuery(params)}`),
    storedNotifications: (params?: { farmId?: string }) =>
      request<{ notifications: StoredNotification[] }>(API_URL, `/notifications${buildQuery(params)}`),
    markNotificationRead: (id: string) =>
      request<StoredNotification>(API_URL, `/notifications/${id}/read`, { method: "POST" }),
    dismissNotification: (id: string) =>
      request<StoredNotification>(API_URL, `/notifications/${id}/dismiss`, { method: "POST" }),
    syncKnowledge: (params?: { crops?: string[]; state?: string; soil?: string; limit?: number }) =>
      request<{
        ok: boolean;
        farmerId: string;
        cropsSynced: string[];
        stateSynced?: string;
        count: number;
        chunks: Array<{ id: string; title: string; source: string; content: string; crop?: string; state?: string; tags?: string[] }>;
        timestamp: string;
      }>(
        AI_URL,
        `/sync-knowledge${buildQuery({
          crops: params?.crops?.length ? params.crops.join(",") : undefined,
          state: params?.state,
          soil: params?.soil,
          limit: params?.limit,
        })}`,
      ),
    push: {
      vapidKey: () => request<{ publicKey: string }>(API_URL, "/push/vapid-public-key"),
      subscribeWeb: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
        request<{ id: string }>(API_URL, "/push/subscribe/web", { method: "POST", data: sub }),
      subscribeAndroid: (data: { token: string }) =>
        request<{ id: string }>(API_URL, "/push/subscribe/android", { method: "POST", data }),
      unsubscribe: (id: string) =>
        request<{ ok: boolean }>(API_URL, `/push/subscriptions/${id}`, { method: "DELETE" }),
    },
  },

  pathology: {
    catalog: () =>
      request<{
        ok: boolean;
        total: number;
        diseases: Array<{
          id: string;
          crop: string;
          cropHi: string;
          disease: string;
          diseaseHi: string;
          pathogenType: string;
          severity: string;
          activeIngredient: string;
          dosagePerAcre: string;
          source: string;
        }>;
      }>(API_URL, "/assistant/pathology/catalog"),
    diagnose: (payload: {
      query?: string;
      disease?: string;
      symptoms?: string;
      filename?: string;
      crop?: string;
      acreage?: number;
      imageBase64?: string;
      imageMimeType?: string;
      biomarkers?: { chlorophyllPct?: number; chlorosisPct?: number; necrosisPct?: number; rustPct?: number; powderyPct?: number; affectedAreaPct?: number };
      leafMorphology?: { aspectRatio?: number; isBroadleaf?: boolean; width?: number; height?: number };
    }) => request<{ ok: boolean; diagnosis: PathologyDiagnosis }>(API_URL, "/assistant/pathology/diagnose", { method: "POST", data: payload }),
    dosage: (diseaseId: string, acreage: number) =>
      request<{ ok: boolean; diseaseId: string; acreage: number; dosage: DosageCalculation }>(
        API_URL,
        "/assistant/pathology/dosage",
        { method: "POST", data: { diseaseId, acreage } },
      ),
  },

  speech: {
    health: () => request<{ ok: boolean; service?: string; stt?: boolean; tts?: boolean }>(SPEECH_URL, "/health"),
    stt: (audioBase64: string, mimeType: string, language: string, mode?: "online" | "offline") =>
      request<STTResponse>(SPEECH_URL, "/stt", { method: "POST", data: { audioBase64, mimeType, language, mode } }),
    tts: (text: string, language: string, mode?: "online" | "offline") =>
      request<TTSResponse>(SPEECH_URL, "/tts", { method: "POST", data: { text, language, mode } }),
  },

  marketplace: {
    products: (params?: { category?: string; search?: string }) =>
      request<{ ok: boolean; count: number; products: MarketplaceProduct[] }>(
        API_URL,
        `/marketplace/products${buildQuery(params)}`,
      ),
    paymentConfig: () =>
      request<{ ok: boolean; enabled: boolean; keyId: string; mode: string; currency: string }>(
        API_URL,
        '/marketplace/payment/config',
      ),
    createOrder: (items: Array<{ productId: string; quantity: number }>) =>
      request<{
        ok: boolean;
        order: MarketplaceOrder;
        amountPaise: number;
        currency: string;
        keyId: string;
        razorpayOrderId: string;
        devMode: boolean;
      }>(API_URL, '/marketplace/orders', { method: 'POST', data: { items } }),
    verifyOrder: (data: {
      orderId: string;
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    }) => request<{ ok: boolean; order: MarketplaceOrder }>(API_URL, '/marketplace/orders/verify', { method: 'POST', data }),
    devPay: (orderId: string) =>
      request<{ ok: boolean; order: MarketplaceOrder }>(API_URL, `/marketplace/orders/${orderId}/dev-pay`, { method: 'POST' }),
    orders: () => request<{ ok: boolean; orders: MarketplaceOrder[] }>(API_URL, '/marketplace/orders'),
  },

  community: {
    list: (params?: { category?: string; search?: string; tab?: string; farmerId?: string }) =>
      request<{ ok: boolean; count: number; posts: CommunityPost[] }>(API_URL, `/community/posts${buildQuery(params)}`),
    get: (id: string, farmerId?: string) =>
      request<{ ok: boolean; post: CommunityPost }>(API_URL, `/community/posts/${id}${buildQuery({ farmerId })}`),
    createPost: (data: {
      title: string;
      content: string;
      // Optional now: the server auto-classifies the topic from the text.
      category?: "pest" | "mandi" | "irrigation" | "general";
      crop?: string;
      imageUrl?: string;
      leafCheck?: {
        crop: string;
        disease: string;
        confidence?: number;
        summary: string;
        checkedAt: string;
      };
      language?: string;
    }) => request<{ ok: boolean; message: string; post: CommunityPost }>(API_URL, "/community/posts", { method: "POST", data }),
    deletePost: (id: string) =>
      request<{ ok: boolean; message: string }>(API_URL, `/community/posts/${id}`, { method: "DELETE" }),
    addComment: (
      postId: string,
      data: { content: string },
    ) =>
      request<{ ok: boolean; message: string; comment: CommunityComment; commentsCount: number }>(
        API_URL,
        `/community/posts/${postId}/comments`,
        { method: "POST", data },
      ),
    deleteComment: (postId: string, commentId: string) =>
      request<{ ok: boolean; message: string }>(
        API_URL,
        `/community/posts/${postId}/comments/${commentId}`,
        { method: "DELETE" },
      ),
    toggleLike: (postId: string) =>
      request<{ ok: boolean; likes: number; isLiked: boolean }>(API_URL, `/community/posts/${postId}/like`, {
        method: "POST",
      }),
    toggleSave: (postId: string) =>
      request<{ ok: boolean; saved: boolean; saves: number }>(API_URL, `/community/posts/${postId}/save`, {
        method: "POST",
      }),
    share: (postId: string) =>
      request<{ ok: boolean; shares: number; already: boolean }>(API_URL, `/community/posts/${postId}/share`, {
        method: "POST",
      }),
    requestAiAdvisory: (postId: string) =>
      request<{ ok: boolean; message: string; comment: CommunityComment; post: CommunityPost }>(
        API_URL,
        `/community/posts/${postId}/ai-advisory`,
        { method: "POST" },
      ),
  },
};

export const sendChat = (payload: AIRequest) => api.ai.chat(payload);
