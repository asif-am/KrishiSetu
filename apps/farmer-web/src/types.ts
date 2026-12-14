export interface PriceAlert {
  id: string;
  commodity: string;
  mandi?: string;
  district?: string;
  state?: string;
  direction?: "above" | "below";
  targetPricePerQtl: number;
  status: string;
  lastTriggeredOn?: string;
  language?: string;
  createdAt?: string;
}

export type Page =
  | "dashboard"
  | "assistant"
  | "community"
  | "soil"
  | "fertilizer"
  | "farm"
  | "crops"
  | "weather"
  | "market"
  | "alerts"
  | "settings"
  | "schemes"
  | "marketplace"
  | "admin";
