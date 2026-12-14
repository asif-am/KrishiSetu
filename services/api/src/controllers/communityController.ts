import type { Request, Response } from 'express';
import { createPostSchema, createCommentSchema } from '../validation/index.js';
import { db } from '../services/store.js';
import { runAssistantPipeline } from '../ai/index.js';
import { classifyPost } from '../services/classifyPost.js';
import { ExpressError } from '../utils/ExpressError.js';
import { sendPushToOwner } from '../services/pushService.js';

type Post = Record<string, any>;

/** The advisory pipeline writes its reply under this id. It is not a person. */
const AI_EXPERT_ID = 'expert-kvk-ai';

/**
 * Who answered the post, and whether its author is a real agronomist.
 * A farmer who taps "Ask expert" gets an AI answer, not a verified expert
 * badge on their own name.
 */
function expertFlags(post: Post): { answeredBy: 'verified' | 'ai' | null; authorIsExpert: boolean } {
  const comments: Post[] = Array.isArray(post.comments) ? post.comments : [];
  const expertReplies = comments.filter((c) => c?.isAgronomist);
  // A real agronomist reply outranks the AI answer, wherever it sits in the thread.
  const humanReply = expertReplies.find((c) => String(c.authorId || '') !== AI_EXPERT_ID);
  const answeredBy = humanReply ? 'verified' : expertReplies.length ? 'ai' : null;
  // isVerified is an admin mark. Only posts by an agronomist id count as
  // the author being an expert; old farmer posts stamped by the advisory
  // call keep their badge off.
  const authorIsExpert = Boolean(post.isVerified && String(post.authorId || '').startsWith('expert-'));
  return { answeredBy, authorIsExpert };
}

function enrich(post: Post, shares = 0) {
  // shapePost already set counts and this viewer's flags and dropped the
  // private id lists. Strip any such fields again here as a safety net, in
  // case a raw row ever reaches this function.
  const { _likedBy, _savedBy, likedBy: _l, savedBy: _s, ...rest } = post;
  void _likedBy; void _savedBy; void _l; void _s;
  const likes = Array.isArray(_l) ? _l.length : typeof rest.likes === 'number' ? rest.likes : 0;
  const saves = Array.isArray(_s) ? _s.length : typeof rest.saves === 'number' ? rest.saves : 0;
  const { answeredBy, authorIsExpert } = expertFlags(post);
  return {
    ...rest,
    likes,
    saves,
    isLiked: Boolean(rest.isLiked),
    isSaved: Boolean(rest.isSaved),
    shares,
    answeredBy,
    authorIsExpert,
  };
}

function actor(req: Request): string {
  if (!req.auth?.userId) {
    throw new ExpressError(401, 'Authentication required for community actions', 'UNAUTHORIZED');
  }
  return req.auth.userId;
}

function profileOrFallback(profile: any, fallback: string): string {
  return typeof profile?.name === 'string' && profile.name.trim() ? profile.name.trim() : fallback;
}

function fallbackAdvisory(post: Post): string {
  const english = post.language === 'en';
  const byCategory: Record<string, [string, string]> = {
    pest: [
      'ICAR advisory: inspect leaf undersides. For rust or blight, spray Propiconazole 25% EC at 1 ml/L or Mancozeb 75% WP at 2 g/L with protective gear. Do not spray in strong wind.',
      'ICAR सलाह: पत्तियों की निचली सतह देखें। रतुआ या झुलसा के लिए प्रोपिकोनाज़ोल 25% EC 1 मिली/लीटर या मैन्कोजेब 75% WP 2 ग्राम/लीटर का छिड़काव करें। तेज हवा में छिड़काव न करें।',
    ],
    irrigation: [
      'ICAR advisory: the first irrigation at crown root initiation (21-25 days) is critical. Apply 45 kg urea per acre after it.',
      'ICAR सलाह: ताज जड़ अवस्था (21-25 दिन) पर पहली सिंचाई आवश्यक है। इसके बाद प्रति एकड़ 45 किग्रा यूरिया दें।',
    ],
    mandi: [
      'Check NAFED and FCI procurement portals and book a slot on e-UPARJAN. Avoid selling below MSP.',
      'नैफेड और एफसीआई पोर्टल देखें तथा ई-उपार्जन पर स्लॉट बुक करें। एमएसपी से कम पर बिक्री न करें।',
    ],
  };
  const [en, hi] =
    byCategory[post.category] ??
    ['Test your soil and follow the ICAR package of practices for balanced NPK.', 'मृदा परीक्षण कराएं और संतुलित एनपीके के लिए आईसीएआर सिफारिश अपनाएं।'];
  return english ? en : hi;
}

export const communityController = {
  async list(req: Request, res: Response) {
    const userId = req.auth?.userId || '';
    // Nearby farmers first. Only when the caller is signed in and picked a
    // place; everyone else keeps the plain new-first order.
    let viewer: { district?: string; state?: string; village?: string; primaryCrop?: string } | undefined;
    if (userId) {
      const me = await db.users.findById(userId).catch(() => null);
      if (me?.district || me?.state || me?.primaryCrop) {
        viewer = { district: me.district, state: me.state, village: me.village, primaryCrop: me.primaryCrop };
      }
    }
    const posts = await db.community.list(
      typeof req.query.category === 'string' ? req.query.category : undefined,
      typeof req.query.search === 'string' ? req.query.search : undefined,
      typeof req.query.tab === 'string' ? req.query.tab : undefined,
      viewer,
      userId || undefined,
    );
    const sharesMap = await db.community.sharesFor(posts.map((p) => String(p.id))).catch(() => new Map());
    res.json({ ok: true, count: posts.length, posts: posts.map((post) => enrich(post, sharesMap.get(String(post.id)) || 0)) });
  },

  async getById(req: Request, res: Response) {
    const post = await db.community.get(String(req.params.id), req.auth?.userId || undefined);
    if (!post) throw new ExpressError(404, 'Post not found', 'NOT_FOUND');
    const sharesMap = await db.community.sharesFor([String(post.id)]).catch(() => new Map());
    res.json({ ok: true, post: enrich(post, sharesMap.get(String(post.id)) || 0) });
  },

  async create(req: Request, res: Response) {
    const data = createPostSchema.parse(req.body);
    const authorId = actor(req);
    const profile = await db.users.findById(authorId);

    const post = await db.community.create({
      authorId,
      authorName: profileOrFallback(profile, 'Farmer'),
      authorVillage: profile?.village || '',
      authorDistrict: profile?.district || '',
      authorState: profile?.state || '',
      authorAvatar: profile?.avatarIcon || 'farmer',
      // The server decides the topic from the farmer's own words.
      category: classifyPost(data),
      title: data.title,
      content: data.content,
      crop: data.crop,
      imageUrl: data.imageUrl,
      leafCheck: data.leafCheck && (data.leafCheck.disease || data.leafCheck.summary) ? data.leafCheck : null,
      language: data.language || 'hi',
    });
    res.status(201).json({ ok: true, message: 'Post created successfully', post: enrich(post, 0) });
  },

  async remove(req: Request, res: Response) {
    const authorId = actor(req);
    if (!(await db.community.remove(String(req.params.id), authorId))) {
      throw new ExpressError(403, 'Unable to delete post. It does not exist or you are not its author.', 'FORBIDDEN');
    }
    res.json({ ok: true, message: 'Post deleted successfully' });
  },

  async addComment(req: Request, res: Response) {
    const postId = String(req.params.id);
    const post = await db.community.get(postId);
    if (!post) throw new ExpressError(404, 'Post not found', 'NOT_FOUND');

    const data = createCommentSchema.parse(req.body);
    const authorId = actor(req);
    const profile = await db.users.findById(authorId);

    const comment = await db.community.addComment(postId, {
      authorId,
      authorName: profileOrFallback(profile, 'Farmer'),
      authorAvatar: profile?.avatarIcon || 'farmer',
      content: data.content,
      isAgronomist: false,
    });
    if (!comment) throw new ExpressError(500, 'Failed to record comment', 'INTERNAL_ERROR');
    // Tell the post author on their phone. Never for your own comment.
    const postAuthorId = String(post.authorId || '');
    if (postAuthorId && postAuthorId !== authorId) {
      void sendPushToOwner(postAuthorId, {
        title: 'New reply in Kisan Chopal',
        body: `${profileOrFallback(profile, 'A farmer')} replied: ${String(data.content).slice(0, 100)}`,
        url: '/#/community',
      }).catch(() => {});
    }
    // `post` was read before the insert, so its count is one short.
    res.status(201).json({ ok: true, message: 'Comment added successfully', comment, commentsCount: (post.comments?.length ?? 0) + 1 });
  },

  async removeComment(req: Request, res: Response) {
    const authorId = actor(req);
    if (!(await db.community.deleteComment(String(req.params.postId), String(req.params.commentId), authorId))) {
      throw new ExpressError(403, 'Unable to delete comment. It is not yours.', 'FORBIDDEN');
    }
    res.json({ ok: true, message: 'Comment deleted successfully' });
  },

  async toggleSave(req: Request, res: Response) {
    const userId = actor(req);
    const result = await db.community.toggleSave(String(req.params.id), userId);
    if (!result) throw new ExpressError(404, 'Post not found', 'NOT_FOUND');
    res.json({ ok: true, ...result });
  },

  async share(req: Request, res: Response) {
    const userId = actor(req);
    const result = await db.community.share(String(req.params.id), userId);
    if (!result) throw new ExpressError(404, 'Post not found', 'NOT_FOUND');
    res.json({ ok: true, ...result });
  },

  async toggleLike(req: Request, res: Response) {
    const userId = actor(req);
    const result = await db.community.toggleLike(String(req.params.id), userId);
    if (!result) throw new ExpressError(404, 'Post not found', 'NOT_FOUND');
    res.json({ ok: true, ...result });
  },

  async aiAdvisory(req: Request, res: Response) {
    const postId = String(req.params.id);
    const post = await db.community.get(postId);
    if (!post) throw new ExpressError(404, 'Post not found', 'NOT_FOUND');

    // The expert answers once. Repeated taps (or a double tap on a slow
    // phone) must not stack copies of the same advice in the thread.
    const existing = (post.comments || []).find((c: Post) => c?.isAgronomist);
    if (existing) {
      const sharesMap = await db.community.sharesFor([postId]).catch(() => new Map());
      res.json({
        ok: true,
        already: true,
        message: 'Expert advice already given for this post',
        comment: existing,
        post: enrich(post, sharesMap.get(postId) || 0),
      });
      return;
    }

    let advice = '';
    try {
      const result = await runAssistantPipeline({
        message: `Crop problem: ${post.title}. Details: ${post.content}. Give ICAR/KVK verified practical advice with exact dose in 2-3 sentences.`,
        language: post.language === 'en' ? 'en' : 'hi',
        preferredModel: 'local',
      });
      advice = result.answer?.trim() || '';
    } catch (error) {
      console.warn('[Community] AI pipeline failed, using ICAR fallback:', (error as Error).message);
    }

    const comment = await db.community.addComment(postId, {
      authorId: 'expert-kvk-ai',
      authorName: 'ICAR-KVK Agronomist (Agri-AI)',
      authorAvatar: 'expert',
      content: advice || fallbackAdvisory(post),
      isAgronomist: true,
    });
    const freshPost = await db.community.get(postId);
    const sharesMap = await db.community.sharesFor([postId]).catch(() => new Map());
    res.json({
      ok: true,
      message: 'ICAR agronomist advisory generated',
      comment,
      post: enrich(freshPost ?? post, sharesMap.get(postId) || 0),
    });
  },

  async purgeComments(_req: Request, res: Response) {
    await db.community.clearComments();
    res.json({ ok: true, message: 'All community comments have been purged.' });
  },
};
