import type { LanguageCode } from '../i18n';

export type PostCategory = 'all' | 'pest' | 'mandi' | 'irrigation' | 'general';

export interface CommunityComment {
  id: string;
  postId?: string;
  authorId?: string;
  authorName: string;
  authorAvatar?: string;
  content: string;
  createdAt: string;
  timestamp?: string;
  isAgronomist?: boolean;
}

export interface LeafCheck {
  crop: string;
  disease: string;
  confidence?: number;
  summary: string;
  checkedAt: string;
}

export interface CommunityPost {
  id: string;
  authorId?: string;
  authorName: string;
  authorVillage?: string;
  authorDistrict?: string;
  authorState?: string;
  authorAvatar?: string;
  category: 'pest' | 'mandi' | 'irrigation' | 'general';
  title: string;
  content: string;
  crop?: string;
  imageUrl?: string;
  leafCheck?: LeafCheck | null;
  createdAt: string;
  timestamp?: string;
  likes: number;
  likedBy?: string[];
  isLiked?: boolean;
  saves?: number;
  isSaved?: boolean;
  shares?: number;
  comments: CommunityComment[];
  isVerified?: boolean;
  /** Who answered: a verified agronomist, the AI advisor, or nobody yet. */
  answeredBy?: 'verified' | 'ai' | null;
  /** The author themself is a verified agronomist (not a farmer). */
  authorIsExpert?: boolean;
  language?: LanguageCode | string;
}
