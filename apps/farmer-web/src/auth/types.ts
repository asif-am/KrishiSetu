import type { LanguageCode } from '../i18n';

export interface FarmerProfile {
  id: string;
  name: string;
  phone: string;
  village: string;
  district: string;
  state: string;
  landAreaAcres: number;
  primaryCrop: string;
  preferredLanguage: LanguageCode;
  avatarIcon: string;
  soilType?: string;
  irrigationSource?: string;
  latitude?: number;
  longitude?: number;
  isDemo?: boolean;
}

export interface AuthContextType {
  farmer: FarmerProfile;
  isAuthenticated: boolean;
  authLoading?: boolean;
  onboardingPending?: boolean;
  login: (phone: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  register: (
    data: { phone: string; pin: string; [key: string]: any },
    options?: { keepOnboardingOpen?: boolean },
  ) => Promise<{ ok: boolean; error?: string }>;
  completeOnboarding?: () => void;
  logout: () => void;
  updateProfile: (updates: Partial<FarmerProfile>) => Promise<void>;
  setAuthLoading?: (loading: boolean) => void;
  applyExternalSession?: (profile: FarmerProfile) => void;
  clearExternalSession?: () => void;
  registerExternalSignOut?: (fn: (() => Promise<void>) | null) => void;
}
