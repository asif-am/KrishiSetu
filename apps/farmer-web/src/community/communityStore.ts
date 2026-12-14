import type { CommunityPost } from './types';

const STORAGE_KEY = 'farm_ai_community_posts_v3';
const LEGACY_STORAGE_KEYS = [
  'farm_ai_community_posts_v2',
  'farm_ai_community_posts_v1',
  'farm_ai_community_posts',
  'community_posts',
  'farm_ai_community',
];

// Purge only obsolete legacy localStorage keys on module import; preserve STORAGE_KEY
try {
  if (typeof window !== 'undefined') {
    LEGACY_STORAGE_KEYS.forEach((k) => window.localStorage.removeItem(k));
  }
} catch {
  // ignore
}

export function loadCachedCommunityPosts(): CommunityPost[] {
  try {
    if (typeof window === 'undefined') return [];
    // Ensure legacy storage keys are purged
    LEGACY_STORAGE_KEYS.forEach((k) => {
      try { window.localStorage.removeItem(k); } catch {}
    });
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.map((p: any) => ({
          ...p,
          comments: Array.isArray(p.comments) ? p.comments : [],
        })) as CommunityPost[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveCachedCommunityPosts(posts: CommunityPost[]): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
    }
  } catch {
    // ignore
  }
}

export function clearCachedComments(): void {
  try {
    if (typeof window === 'undefined') return;
    LEGACY_STORAGE_KEYS.forEach((k) => {
      try { window.localStorage.removeItem(k); } catch {}
    });
  } catch {
    // ignore
  }
}
