import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import type { FarmerProfile, AuthContextType } from './types';
import { useLanguage, type LanguageCode } from '../i18n';
import { api } from '../api';
import { isNetworkError, setUnauthorizedListener } from '../services/httpClient';
import { clearOfflineData } from '../services/offlineSyncEngine';

export const isClerkEnabled = Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim());

export const EMPTY_FARMER: FarmerProfile = {
  id: '',
  name: '',
  phone: '',
  village: '',
  district: '',
  state: '',
  landAreaAcres: 0,
  primaryCrop: '',
  preferredLanguage: 'en',
  avatarIcon: 'farmer',
  isDemo: false,
};

const PROFILE_STORAGE_KEY = 'farm_ai_user_profile';
const SESSION_STORAGE_KEY = 'farm_ai_session_active';
const TOKEN_STORAGE_KEY = 'farm_ai_token';
const ACCOUNTS_STORAGE_KEY = 'farm_ai_registered_accounts';

interface StoredAccount {
  phone: string;
  pinHash: string;
  profile: FarmerProfile;
}

/**
 * Strips any sensitive fields (such as plaintext PINs) before persisting profile data to localStorage.
 */
function sanitizeProfileForStorage(profile: FarmerProfile & { pin?: string }): FarmerProfile {
  const { pin: _pin, ...safeProfile } = profile;
  return safeProfile;
}

async function hashPinForOffline(phone: string, pin: string): Promise<string> {
  const input = `${phone}:harvesta-offline-v1:${pin}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback non-reversible hash for non-HTTPS local contexts
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fnv_${(h1 >>> 0).toString(16)}`;
}

function getLocalAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function saveLocalAccount(phone: string, pin: string, profile: FarmerProfile) {
  try {
    const cleanPhone = phone.replace(/\D/g, '');
    const pinHash = await hashPinForOffline(cleanPhone, pin);
    const safeProfile = sanitizeProfileForStorage(profile);
    const accounts = getLocalAccounts().filter((a) => a.phone !== cleanPhone);
    accounts.push({ phone: cleanPhone, pinHash, profile: safeProfile });
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {}
}

// Helper to sanitize and purge obsolete dummy/guest profiles from previous builds
function getInitialProfile(): FarmerProfile {
  try {
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as FarmerProfile & { isGuest?: boolean; pin?: string };
      // Purge any guest or legacy demo records
      if (
        (!parsed.phone && !localStorage.getItem(TOKEN_STORAGE_KEY)) ||
        parsed.id === 'guest-farmer' ||
        parsed.name === 'Guest Farmer' ||
        parsed.id === 'farmer-primary' ||
        parsed.name === 'रामेश्वर सिंह' ||
        parsed.isGuest
      ) {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
        localStorage.removeItem(SESSION_STORAGE_KEY);
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        return EMPTY_FARMER;
      }
      const safeParsed = sanitizeProfileForStorage(parsed);
      // Ensure any legacy plaintext pin is immediately scrubbed from localStorage
      if ('pin' in parsed) {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(safeParsed));
      }
      // Ensure UI default remains English unless the user explicitly selected another language
      const explicitLang = localStorage.getItem('farm_ai_language');
      if (explicitLang) {
        safeParsed.preferredLanguage = explicitLang as LanguageCode;
      } else {
        safeParsed.preferredLanguage = 'en';
      }
      return safeParsed;
    }
  } catch {
    // ignore
  }
  return EMPTY_FARMER;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { language, setLanguage } = useLanguage();

  const [farmer, setFarmer] = useState<FarmerProfile>(() => getInitialProfile());
  const [authLoading, setAuthLoading] = useState<boolean>(isClerkEnabled);
  const [onboardingPending, setOnboardingPending] = useState<boolean>(false);
  const externalSignOutRef = useRef<(() => Promise<void>) | null>(null);

  const completeOnboarding = useCallback(() => {
    setOnboardingPending(false);
  }, []);

  // Persistent session: active if logged-in farmer has valid account + credentials
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const sessionActive = localStorage.getItem(SESSION_STORAGE_KEY);
      const hasToken = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
      const profile = getInitialProfile();
      if (sessionActive === 'true' && profile.id && profile.id !== 'guest-farmer' && (profile.phone || hasToken || isClerkEnabled)) {
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  });

  // Consume Google OAuth ?auth_token=... callback parameter cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx === -1) return;
    const params = new URLSearchParams(hash.slice(qIdx + 1));
    const oauthToken = params.get('auth_token');
    if (!oauthToken) return;

    localStorage.setItem(TOKEN_STORAGE_KEY, oauthToken);
    localStorage.setItem(SESSION_STORAGE_KEY, 'true');
    window.history.replaceState(null, '', `${window.location.pathname}${hash.slice(0, qIdx) || '#/dashboard'}`);

    void api.auth
      .me()
      .then((res) => {
        if (res?.profile) {
          applyExternalSession({ ...EMPTY_FARMER, ...res.profile });
        }
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(SESSION_STORAGE_KEY);
      });
  }, []);

  const applyExternalSession = useCallback((profile: FarmerProfile) => {
    const safeProfile = sanitizeProfileForStorage(profile);
    setFarmer(safeProfile);
    setIsAuthenticated(true);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(safeProfile));
      localStorage.setItem(SESSION_STORAGE_KEY, 'true');
    } catch {}
  }, []);

  const clearExternalSession = useCallback(() => {
    setFarmer(EMPTY_FARMER);
    setIsAuthenticated(false);
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {}
  }, []);

  const registerExternalSignOut = useCallback((fn: (() => Promise<void>) | null) => {
    externalSignOutRef.current = fn;
  }, []);

  // Sync preferred language with farmer profile
  useEffect(() => {
    if (farmer?.preferredLanguage) {
      setLanguage(farmer.preferredLanguage);
    }
  }, [farmer?.preferredLanguage]);

  // Synchronize authentication and profile changes across multi-tabs
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (
        event.key === SESSION_STORAGE_KEY ||
        event.key === TOKEN_STORAGE_KEY ||
        event.key === PROFILE_STORAGE_KEY
      ) {
        const sessionActive = localStorage.getItem(SESSION_STORAGE_KEY);
        const token = localStorage.getItem(TOKEN_STORAGE_KEY);
        const profile = getInitialProfile();

        if (sessionActive === 'true' && token && profile.id && profile.phone) {
          setFarmer(profile);
          setIsAuthenticated(true);
        } else {
          setFarmer(EMPTY_FARMER);
          setIsAuthenticated(false);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  // The server said the saved token is not valid. Drop the stale session and ask
  // for a fresh login, instead of leaving the app in a state where every call
  // fails with 401.
  useEffect(() => {
    setUnauthorizedListener(() => {
      try {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(SESSION_STORAGE_KEY);
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      } catch {}
      setFarmer(EMPTY_FARMER);
      setIsAuthenticated(false);
      setOnboardingPending(false);
      toast.error(
        language === 'hi'
          ? 'सेशन समाप्त हो गया। कृपया दोबारा लॉगिन करें।'
          : 'Your session ended. Please sign in again.',
      );
    });
    return () => setUnauthorizedListener(null);
  }, [language]);

  const login = async (phone: string, pin: string): Promise<{ ok: boolean; error?: string }> => {    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      return { ok: false, error: 'Please enter a valid 10-digit mobile number.' };
    }
    if (pin.length < 4) {
      return { ok: false, error: 'Please enter your 4-digit PIN.' };
    }

    // 1. Attempt API login
    try {
      const res = await api.auth.login(cleanPhone, pin);
      if (res?.token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
        localStorage.setItem(SESSION_STORAGE_KEY, 'true');

        const profileData: FarmerProfile = {
          ...EMPTY_FARMER,
          id: res.userId || res.profile?.id || `farmer-${Date.now().toString(36)}`,
          phone: cleanPhone,
          name: res.profile?.name || farmer.name || '',
          village: res.profile?.village || farmer.village || '',
          district: res.profile?.district || farmer.district || '',
          state: res.profile?.state || farmer.state || '',
          landAreaAcres: Number(res.profile?.landAreaAcres) || farmer.landAreaAcres || 0,
          primaryCrop: res.profile?.primaryCrop || farmer.primaryCrop || '',
          soilType: res.profile?.soilType || farmer.soilType || 'Alluvial Soil',
          irrigationSource: res.profile?.irrigationSource || farmer.irrigationSource || 'Tube Well / Borewell',
          preferredLanguage: (res.profile?.preferredLanguage as LanguageCode) || farmer.preferredLanguage || 'en',
          avatarIcon: res.profile?.avatarIcon || 'farmer',
        };

        const safeProfile = sanitizeProfileForStorage(profileData);
        setFarmer(safeProfile);
        setIsAuthenticated(true);
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(safeProfile));
        void saveLocalAccount(cleanPhone, pin, safeProfile);
        return { ok: true };
      }
    } catch (err: any) {
      const errMsg = err?.message || err?.error || '';
      if (
        err?.status === 401 ||
        errMsg.includes('Invalid credentials') ||
        errMsg.includes('INVALID_CREDENTIALS') ||
        errMsg.includes('not registered') ||
        errMsg.includes('USER_NOT_FOUND') ||
        errMsg.includes('Incorrect PIN') ||
        errMsg.includes('INVALID_PIN')
      ) {
        return { ok: false, error: 'Invalid mobile number or PIN.' };
      }
      if (err?.status === 429 || errMsg.includes('Too many')) {
        return { ok: false, error: errMsg || 'Too many login attempts. Please wait a minute.' };
      }

      // Use the local fallback only when the server cannot be reached. Any other
      // answer (rate limit, server error) must be shown as it is, because a
      // local-only login has no token and every API call would return 401.
      if (!isNetworkError(err) && (err?.status ?? 0) < 500) {
        return { ok: false, error: errMsg || 'Could not sign in. Please try again.' };
      }

      // 2. Check local accounts fallback (for offline resilience)
      const localAccounts = getLocalAccounts();
      const matched = localAccounts.find((a) => a.phone === cleanPhone);
      if (!matched) {
        return {
          ok: false,
          error: 'Mobile number not registered. Please register a new account.',
        };
      }
      const enteredPinHash = await hashPinForOffline(cleanPhone, pin);
      if (matched.pinHash !== enteredPinHash) {
        return {
          ok: false,
          error: 'Incorrect PIN. Please enter the 4-digit PIN you created during registration.',
        };
      }

      // Verified via local registered account
      const safeMatchedProfile = sanitizeProfileForStorage(matched.profile);
      setFarmer(safeMatchedProfile);
      setIsAuthenticated(true);
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(safeMatchedProfile));
      localStorage.setItem(SESSION_STORAGE_KEY, 'true');
      return { ok: true };
    }

    return { ok: false, error: 'Invalid mobile number or PIN.' };
  };

  const register = async (
    data: { phone: string; pin: string; [key: string]: any },
    options?: { keepOnboardingOpen?: boolean },
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanPhone = data.phone.replace(/\D/g, '');
    try {
      const res = await api.auth.register({
        ...data,
        phone: cleanPhone,
      });

      const profileData: FarmerProfile = sanitizeProfileForStorage({
        id: res?.userId || `farmer-${Date.now().toString(36)}`,
        phone: cleanPhone,
        name: data.name || '',
        village: data.village || '',
        district: data.district || '',
        state: data.state || '',
        landAreaAcres: Number(data.landAreaAcres) || 0,
        primaryCrop: data.primaryCrop || '',
        soilType: data.soilType || 'Alluvial Soil',
        irrigationSource: data.irrigationSource || 'Tube Well / Borewell',
        preferredLanguage: data.preferredLanguage || 'en',
        avatarIcon: 'farmer',
        isDemo: false,
      });

      if (res?.token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
      }
      if ((res as any)?.initialFarm?.id) {
        localStorage.setItem('selected_farm_id', (res as any).initialFarm.id);
      }
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profileData));
      localStorage.setItem(SESSION_STORAGE_KEY, 'true');

      await saveLocalAccount(cleanPhone, data.pin, profileData);
      if (options?.keepOnboardingOpen) setOnboardingPending(true);
      setFarmer(profileData);
      setIsAuthenticated(true);
      setLanguage(profileData.preferredLanguage);
      return { ok: true };
    } catch (err: any) {
      const errMsg = err?.message || err?.error || '';
      if (err?.status === 409 || errMsg.includes('already exists') || errMsg.includes('ACCOUNT_EXISTS')) {
        return { ok: false, error: 'An account with this mobile number already exists. Please sign in.' };
      }

      // Use the local fallback only when the server cannot be reached. Any other
      // answer must be shown, because a local-only account has no token and
      // every API call would return 401.
      if (!isNetworkError(err) && (err?.status ?? 0) < 500) {
        return { ok: false, error: errMsg || 'Could not create the account. Please try again.' };
      }

      if (getLocalAccounts().some((a) => a.phone === cleanPhone)) {
        return { ok: false, error: 'An account with this mobile number already exists. Please sign in.' };
      }

      // Offline fallback: register locally (without storing plaintext PIN)
      const profileData: FarmerProfile = sanitizeProfileForStorage({
        id: `farmer-${Date.now().toString(36)}`,
        phone: cleanPhone,
        name: data.name || '',
        village: data.village || '',
        district: data.district || '',
        state: data.state || '',
        landAreaAcres: Number(data.landAreaAcres) || 0,
        primaryCrop: data.primaryCrop || '',
        soilType: data.soilType || 'Alluvial Soil',
        irrigationSource: data.irrigationSource || 'Tube Well / Borewell',
        preferredLanguage: data.preferredLanguage || 'en',
        avatarIcon: 'farmer',
        isDemo: false,
      });

      await saveLocalAccount(cleanPhone, data.pin, profileData);
      if (options?.keepOnboardingOpen) setOnboardingPending(true);
      setFarmer(profileData);
      setIsAuthenticated(true);
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profileData));
      localStorage.setItem(SESSION_STORAGE_KEY, 'true');
      setLanguage(profileData.preferredLanguage);
      return { ok: true };
    }
  };

  // Explicit user logout: purge auth token and ALL farm/account localStorage & offline cache
  const logout = () => {
    setOnboardingPending(false);
    externalSignOutRef.current?.().catch(() => {});
    api.auth.logout().catch(() => {});
    setFarmer(EMPTY_FARMER);
    setIsAuthenticated(false);
    try {
      const keysToClear = [
        PROFILE_STORAGE_KEY,
        SESSION_STORAGE_KEY,
        TOKEN_STORAGE_KEY,
        'auth_token',
        'token',
        'access_token',
        'farm_ai_farms',
        'farm_ai_crops',
        'farm_ai_soil_tests',
        'farm_ai_fields',
        'farm_ai_notifications',
        'farm_ai_weather_cache',
        'selected_farm_id',
        'selected_field_id',
        'farm_ai_cache_farms',
        'farm_ai_cache_fields',
        'farm_ai_cache_crops',
        'farm_ai_cache_soilTests',
        'farm_ai_mutation_queue',
        'farm_ai_last_sync_time',
        'farm_ai_dismissed_alerts',
        'farm_ai_community_posts_v3',
      ];
      keysToClear.forEach((key) => localStorage.removeItem(key));
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('farm_ai_read_alerts') || key.startsWith('farm_ai_dismissed_alerts'))) {
          localStorage.removeItem(key);
        }
      }
      sessionStorage.removeItem('farm_ai_assistant_messages');
      void clearOfflineData();
    } catch {
      // ignore
    }
  };

  const updateProfile = async (updates: Partial<FarmerProfile>) => {
    setFarmer((prev) => {
      const updated = sanitizeProfileForStorage({ ...prev, ...updates });
      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    if (updates.preferredLanguage) {
      setLanguage(updates.preferredLanguage);
    }

    try {
      const { pin: _pin, phone: _phone, id: _id, ...safeUpdates } = updates as Partial<FarmerProfile> & { pin?: string };
      await api.auth.updateProfile(safeUpdates);
    } catch (error) {
      // Keep the local edit for offline use, but do not hide a server error.
      console.warn('[Auth] Profile save failed on server; local copy kept:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        farmer,
        isAuthenticated,
        authLoading,
        onboardingPending,
        login,
        register,
        completeOnboarding,
        logout,
        updateProfile,
        setAuthLoading,
        applyExternalSession,
        clearExternalSession,
        registerExternalSignOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useFarmerAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useFarmerAuth must be used inside AuthProvider');
  }
  return ctx;
}
