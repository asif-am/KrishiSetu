import { useState, type ReactNode } from 'react';
import {
  Bug,
  Coins,
  Droplets,
  Sprout,
  RefreshCw,
  ShieldCheck,
  CheckCircle,
  Trash2,
  ThumbsUp,
  MessageSquare,
  Sparkles,
  Volume2,
  Square,
  Send,
  Bookmark,
  Share2,
  Leaf,
  MapPin,
} from 'lucide-react';
import type { CommunityPost } from './types';
import { formatRelativeTime } from './timeAgo';
import type { Translation } from '../i18n/types';
import { initials } from '../utils/initials';

export interface PostCardProps {
  post: CommunityPost;
  currentFarmer: { id: string; name: string };
  language: string;
  t: Translation;
  isCommentsOpen: boolean;
  isSpeaking: boolean;
  isDeleting: boolean;
  isRequestingAdvisory: boolean;
  isSubmittingComment: boolean;
  deletingCommentId: string | null;
  onToggleComments: () => void;
  onLike: () => void;
  onSave: () => void;
  onShare: () => void;
  onDeletePost: () => void;
  onRequestAdvisory: () => void;
  onListen: () => void;
  onAddComment: (text: string) => Promise<boolean>;
  onDeleteComment: (commentId: string) => void;
}

const CATEGORY_BADGES: Record<
  CommunityPost['category'],
  { icon: ReactNode; fallbackLabel: string; translationKey: keyof Translation }
> = {
  pest: { icon: <Bug size={13} />, fallbackLabel: 'Pests', translationKey: 'postCategoryPests' },
  mandi: { icon: <Coins size={13} />, fallbackLabel: 'Mandi', translationKey: 'postCategoryMandi' },
  irrigation: { icon: <Droplets size={13} />, fallbackLabel: 'Irrigation', translationKey: 'postCategoryIrrigation' },
  general: { icon: <Sprout size={13} />, fallbackLabel: 'General', translationKey: 'postCategoryGeneral' },
};

const ICON_BTN_RESET = {
  background: 'none',
  border: 'none',
  color: '#94a3b8',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
} as const;


/**
 * One post in the Kisan Chopal timeline. Avatar with initials, name,
 * village and district, time, the farmer's words, the photo, the leaf
 * check result when present, then a like / reply / save / share bar
 * and the reply thread inline.
 */
export default function PostCard({
  post,
  currentFarmer,
  language,
  t,
  isCommentsOpen,
  isSpeaking,
  isDeleting,
  isRequestingAdvisory,
  isSubmittingComment,
  deletingCommentId,
  onToggleComments,
  onLike,
  onSave,
  onShare,
  onDeletePost,
  onRequestAdvisory,
  onListen,
  onAddComment,
  onDeleteComment,
}: PostCardProps) {
  const [commentDraft, setCommentDraft] = useState('');

  const isHindi = language === 'hi';
  const bi = (hi: string, en: string) => (isHindi ? hi : en);
  const isAuthor = post.authorId === currentFarmer.id;
  const commentsList = Array.isArray(post.comments) ? post.comments : [];
  const catBadge = CATEGORY_BADGES[post.category];
  const place = [post.authorVillage, post.authorDistrict, post.authorState].filter(Boolean).join(' · ');
  const saves = post.saves ?? 0;
  const shares = post.shares ?? 0;
  // The expert answers once per post. After that the button opens the reply
  // thread instead of asking the agronomist again.
  const hasExpertReply = commentsList.some((c) => c.isAgronomist);

  const handleSendComment = async () => {
    const trimmed = commentDraft.trim();
    if (!trimmed || trimmed.length < 2) return;
    const saved = await onAddComment(trimmed);
    if (saved) setCommentDraft('');
  };

  return (
    <article className="post-card social-post">
      <div className="post-card-header post-head">
        <div className="post-author-group">
          <span className="post-author-avatar social-avatar" aria-hidden>
            {initials(post.authorName)}
          </span>
          <div>
            <div className="author-name-row">
              <strong className="post-author-name">{post.authorName}</strong>
              {post.authorIsExpert && (
                <span className="verified-tag" title={t.verifiedAgronomist}>
                  <CheckCircle size={11} style={{ display: 'inline', marginRight: '3px' }} />
                  {t.verifiedAgronomist}
                </span>
              )}
              {isAuthor && (
                <span style={{ fontSize: '10px', background: '#e2e8f0', color: '#475569', padding: '1px 6px', borderRadius: '4px', fontWeight: 600 }}>
                  {bi('आपकी पोस्ट', 'You')}
                </span>
              )}
            </div>
            <small className="post-meta">
              {place ? <><MapPin size={11} style={{ verticalAlign: '-1px' }} /> {place} · </> : ''}
              {formatRelativeTime(post.createdAt, language)}
              {post.crop ? ` · ${post.crop}` : ''}
            </small>
          </div>
        </div>

        <div className="post-head-actions">
          {catBadge && (
            <span className={`post-category-tag ${post.category}`}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {catBadge.icon} {t[catBadge.translationKey] || catBadge.fallbackLabel}
              </span>
            </span>
          )}
          {isAuthor && (
            <button
              type="button"
              className="post-delete-btn"
              onClick={onDeletePost}
              disabled={isDeleting}
              title={bi('अपनी पोस्ट हटाएं', 'Delete your post')}
              aria-label={bi('अपनी पोस्ट हटाएं', 'Delete your post')}
            >
              {isDeleting ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
              <span>{isDeleting ? bi('हट रही है...', 'Deleting...') : bi('हटाएं', 'Delete')}</span>
            </button>
          )}
        </div>
      </div>

      <h3 className="post-title">{post.title}</h3>
      <p className="post-body-text">{post.content}</p>

      {post.imageUrl && (
        <div className="post-image-frame social-photo">
          <img src={post.imageUrl} alt={post.title || bi('पोस्ट की फोटो', 'Post photo')} loading="lazy" />
        </div>
      )}

      {post.leafCheck && (
        <div className="leaf-check-box">
          <div className="leaf-check-head">
            <Leaf size={15} />
            <strong>{bi('पत्ती जांच', 'Leaf check')}</strong>
            <span>
              {post.leafCheck.crop} · {post.leafCheck.disease}
              {typeof post.leafCheck.confidence === 'number' ? ` · ${post.leafCheck.confidence}%` : ''}
            </span>
          </div>
          <p>{post.leafCheck.summary}</p>
          <small>{bi('जांच तारीख', 'Checked')} {post.leafCheck.checkedAt}</small>
        </div>
      )}

      {post.answeredBy === 'verified' && (
        <span className="expert-answered-tag">
          <CheckCircle size={12} />
          {bi('प्रमाणित कृषि वैज्ञानिक ने जवाब दिया', 'Answered by a verified agronomist')}
        </span>
      )}

      <div className="post-counts" aria-label={bi('गिनती', 'Counts')}>
        <span>{post.likes} {t.helpful}</span>
        <span>{commentsList.length} {t.comments}</span>
        {saves > 0 && <span>{saves} {bi('सहेजी', 'saved')}</span>}
        {shares > 0 && <span>{shares} {bi('साझा', 'shared')}</span>}
      </div>

      <div className="post-footer-bar social-actions">
        <button
          type="button"
          className={`post-action-btn social-action like-btn ${post.isLiked ? 'liked' : ''}`}
          onClick={onLike}
          aria-pressed={Boolean(post.isLiked)}
        >
          <ThumbsUp size={16} className={post.isLiked ? 'fill-emerald-600' : ''} />
          <span>{t.helpful}</span>
        </button>

        <button type="button" className="post-action-btn social-action comment-btn" onClick={onToggleComments} aria-expanded={isCommentsOpen}>
          <MessageSquare size={16} />
          <span>{t.comments}</span>
        </button>

        <button
          type="button"
          className={`post-action-btn social-action agronomist-btn ${hasExpertReply ? 'answered' : ''}`}
          onClick={hasExpertReply ? onToggleComments : onRequestAdvisory}
          disabled={isRequestingAdvisory}
          aria-expanded={hasExpertReply ? isCommentsOpen : undefined}
          title={
            hasExpertReply
              ? bi('विशेषज्ञ का जवाब देखें', 'See the expert reply')
              : bi('कृषि विशेषज्ञ से सलाह लें', 'Request expert advice')
          }
        >
          {isRequestingAdvisory ? (
            <RefreshCw size={16} className="animate-spin" />
          ) : hasExpertReply ? (
            <CheckCircle size={16} />
          ) : (
            <Sparkles size={16} />
          )}
          <span>
            {isRequestingAdvisory
              ? bi('पूछ रहे हैं...', 'Asking...')
              : hasExpertReply
                ? bi('विशेषज्ञ जवाब', 'Expert reply')
                : bi('विशेषज्ञ सलाह', 'Ask expert')}
          </span>
        </button>

        <button
          type="button"
          className={`post-action-btn social-action audio-listen-btn ${isSpeaking ? 'active' : ''}`}
          onClick={onListen}
          title={bi('बोलकर सुनें', 'Read aloud')}
        >
          {isSpeaking ? <Square size={16} /> : <Volume2 size={16} />}
          <span>{isSpeaking ? bi('रोकें', 'Stop') : bi('सुनें', 'Listen')}</span>
        </button>

        <button
          type="button"
          className={`post-action-btn social-action save-btn ${post.isSaved ? 'saved' : ''}`}
          onClick={onSave}
          aria-pressed={Boolean(post.isSaved)}
          title={bi('सहेजें', 'Save')}
        >
          <Bookmark size={16} className={post.isSaved ? 'fill-emerald-600' : ''} />
          <span>{bi('सहेजें', 'Save')}</span>
        </button>

        <button type="button" className="post-action-btn social-action share-btn" onClick={onShare} title={bi('साझा करें', 'Share')}>
          <Share2 size={16} />
          <span>{bi('साझा करें', 'Share')}</span>
        </button>
      </div>

      {isCommentsOpen && (
        <div className="comments-drawer">
          <div className="comments-list">
            {commentsList.length === 0 && (
              <p className="no-comments-text">{bi('अभी कोई जवाब नहीं है। आप पहली सलाह दें।', 'No replies yet. Be the first to advise.')}</p>
            )}

            {commentsList.map((comment) => {
              const isCommentAuthor = comment.authorId === currentFarmer.id;
              const isDeletingThisComment = deletingCommentId === comment.id;
              return (
                <div key={comment.id} className={`comment-item ${comment.isAgronomist ? 'agronomist-comment' : ''}`}>
                  <span className="comment-avatar" aria-hidden>
                    {comment.isAgronomist ? <ShieldCheck size={16} /> : initials(comment.authorName)}
                  </span>
                  <div className="comment-bubble">
                    <div className="comment-author-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <strong>{comment.authorName}</strong>
                        {comment.isAgronomist && (
                          <span style={{ fontSize: '9.5px', fontWeight: 800, background: '#059669', color: '#fff', padding: '1px 6px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <CheckCircle size={10} /> {bi('विशेषज्ञ', 'Expert')}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <small>{formatRelativeTime(comment.createdAt, language)}</small>
                        {isCommentAuthor && !comment.isAgronomist && (
                          <button type="button" onClick={() => onDeleteComment(comment.id)} disabled={isDeletingThisComment} title={bi('जवाब हटाएं', 'Delete reply')} aria-label={bi('जवाब हटाएं', 'Delete reply')} style={{ ...ICON_BTN_RESET, padding: '0 2px' }}>
                            {isDeletingThisComment ? <RefreshCw size={11} className="animate-spin" /> : <Trash2 size={11} />}
                          </button>
                        )}
                      </div>
                    </div>
                    <p>{comment.content}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="comment-composer-row">
            <span className="comment-avatar" aria-hidden>{initials(currentFarmer.name)}</span>
            <input
              type="text"
              placeholder={bi('अपनी सलाह लिखें...', 'Write your advice...')}
              value={commentDraft}
              maxLength={500}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void handleSendComment(); }}
              disabled={isSubmittingComment}
              aria-label={bi('अपनी सलाह लिखें', 'Write your advice')}
            />
            <button type="button" className="primary-button send-comment-btn" onClick={() => void handleSendComment()} disabled={isSubmittingComment || !commentDraft.trim()}>
              <Send size={13} />
              <span>{isSubmittingComment ? bi('भेज रहे हैं...', 'Sending...') : bi('भेजें', 'Send')}</span>
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
