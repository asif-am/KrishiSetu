import { useState, useEffect, useRef, type ReactNode } from 'react';
import {
  Users,
  GraduationCap,
  Globe,
  Bug,
  Coins,
  Droplets,
  Sprout,
  Plus,
  X,
} from 'lucide-react';
import type { CommunityPost, PostCategory } from './types';
import { loadCachedCommunityPosts, saveCachedCommunityPosts, clearCachedComments } from './communityStore';
import CreatePostModal from './CreatePostModal';
import PostCard from './PostCard';
import { api } from '../api';
import { useFarmerAuth } from '../auth/authContext';
import { useLanguage } from '../i18n';
import { speakNatural } from '../voice/speechSynthesizer';
import { PageHeader, SegmentedControl, Button, EmptyState } from '../components/CommonUI';
import { initials } from '../utils/initials';


export default function CommunityPage() {
  const { farmer } = useFarmerAuth();
  const { t, language } = useLanguage();
  const isHindi = language === 'hi';
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  const hasFetchedRef = useRef(false);
  const [posts, setPosts] = useState<CommunityPost[]>(() => loadCachedCommunityPosts());
  const [selectedCategory, setSelectedCategory] = useState<PostCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [activeTab, setActiveTab] = useState<'community' | 'experts'>('community');

  // Post interaction state
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState<string | null>(null);
  const [submittingCommentPostId, setSubmittingCommentPostId] = useState<string | null>(null);
  const [likingPostId, setLikingPostId] = useState<string | null>(null);
  const [speakingPostId, setSpeakingPostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [requestingAdvisoryPostId, setRequestingAdvisoryPostId] = useState<string | null>(null);
  const [savingPostId, setSavingPostId] = useState<string | null>(null);
  const [sharingPostId, setSharingPostId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const commitPosts = (updater: CommunityPost[] | ((prev: CommunityPost[]) => CommunityPost[])) => {
    setPosts((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveCachedCommunityPosts(next);
      return next;
    });
  };

  useEffect(() => {
    if (hasFetchedRef.current) return;
    hasFetchedRef.current = true;
    clearCachedComments();

    api.community
      .list({ farmerId: farmer.id })
      .then((res) => {
        if (res?.ok && Array.isArray(res.posts)) {
          commitPosts(res.posts);
        }
      })
      .catch((err) => {
        console.warn('[Kisan Choupal] API list failed, using cached posts:', err);
      });
  }, [farmer.id]);

  const categories: { id: PostCategory; label: string; icon: ReactNode }[] = [
    { id: 'all', label: t.postCategoryAll, icon: <Globe size={15} /> },
    { id: 'pest', label: t.postCategoryPests, icon: <Bug size={15} /> },
    { id: 'mandi', label: t.postCategoryMandi, icon: <Coins size={15} /> },
    { id: 'irrigation', label: t.postCategoryIrrigation, icon: <Droplets size={15} /> },
    { id: 'general', label: t.postCategoryGeneral, icon: <Sprout size={15} /> },
  ];

  // A thread is an expert answer when an agronomist replied to it, or when
  // an agronomist wrote the post itself.
  const expertPosts = posts.filter((p) => Boolean(p.answeredBy) || Boolean(p.authorIsExpert));

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const displayPosts = (activeTab === 'experts' ? expertPosts : posts).filter((p) => {
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    if (!normalizedQuery) return true;

    return [p.title, p.content, p.authorName, p.crop, p.authorVillage].some(
      (field) => field && field.toLowerCase().includes(normalizedQuery)
    );
  });

  // Handle Like with in-flight debounce and bidirectional localStorage rollback
  const notify = (msg: string) => setToastMsg(msg);

  const handleSave = async (postId: string) => {
    if (savingPostId === postId) return;
    setSavingPostId(postId);
    const previous = posts.find((p) => p.id === postId);
    try {
      const res = await api.community.toggleSave(postId);
      if (res?.ok) {
        commitPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, isSaved: res.saved, saves: res.saves } : p))
        );
        notify(res.saved ? bi('पोस्ट सहेजी गई।', 'Post saved.') : bi('सहेजा हटाया गया।', 'Save removed.'));
      }
    } catch {
      if (previous) notify(bi('सहेज नहीं पाया। फिर कोशिश करें।', 'Could not save. Try again.'));
    } finally {
      setSavingPostId(null);
    }
  };

  const handleShare = async (post: CommunityPost) => {
    if (sharingPostId === post.id) return;
    setSharingPostId(post.id);
    const text = `${post.title}\n${post.content}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text, url: window.location.href });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        notify(bi('पोस्ट लिखा गया है, कहीं भी चिपकाकर भेजें।', 'Post copied. Paste it anywhere to send.'));
      }
    } catch {}
    try {
      const res = await api.community.share(post.id);
      if (res?.ok) {
        commitPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, shares: res.shares } : p)));
      }
    } catch {}
    setSharingPostId(null);
  };

  const handleLike = async (postId: string) => {
    if (likingPostId === postId) return;
    setLikingPostId(postId);

    const previousPosts = [...posts];
    commitPosts(
      posts.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.isLiked;
        return {
          ...p,
          isLiked: nextLiked,
          likes: nextLiked ? p.likes + 1 : Math.max(0, p.likes - 1),
        };
      })
    );

    try {
      const res = await api.community.toggleLike(postId);
      if (res?.ok) {
        commitPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, likes: res.likes, isLiked: res.isLiked } : p))
        );
      }
    } catch (err) {
      console.error('[Kisan Choupal] Failed to toggle like:', err);
      commitPosts(previousPosts);
    } finally {
      setLikingPostId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!window.confirm(bi('क्या आप इस संवाद को हटाना चाहते हैं?', 'Are you sure you want to delete this discussion post?'))) {
      return;
    }

    setDeletingPostId(postId);
    try {
      const res = await api.community.deletePost(postId);
      if (res?.ok) {
        commitPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        alert(res?.message || bi('हटाने में असमर्थ।', 'Could not delete post.'));
      }
    } catch (err) {
      console.error('[Kisan Choupal] Error deleting post:', err);
      alert(bi('हटाने में त्रुटि हुई।', 'Error deleting post.'));
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleAddComment = async (postId: string, text: string): Promise<boolean> => {
    setSubmittingCommentPostId(postId);
    try {
      const res = await api.community.addComment(postId, { content: text });

      if (res?.ok && res.comment) {
        commitPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, res.comment] } : p))
        );
        return true;
      }
      return false;
    } catch (err) {
      console.error('[Kisan Choupal] Error adding comment:', err);
      alert(bi('जवाब जोड़ने में त्रुटि हुई।', 'Failed to post reply.'));
      return false;
    } finally {
      setSubmittingCommentPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!window.confirm(bi('क्या आप इस जवाब को हटाना चाहते हैं?', 'Delete this reply?'))) return;

    setDeletingCommentId(commentId);
    try {
      const res = await api.community.deleteComment(postId, commentId);
      if (res?.ok) {
        commitPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) } : p
          )
        );
      }
    } catch (err) {
      console.error('[Kisan Choupal] Error deleting comment:', err);
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleRequestAiAdvisory = async (postId: string) => {
    // One ask per post. A second tap only opens the reply thread that already
    // holds the expert's answer, so the same advice is never added twice.
    const target = posts.find((p) => p.id === postId);
    if (target?.comments?.some((c) => c.isAgronomist)) {
      setExpandedCommentsPostId(postId);
      notify(bi('विशेषज्ञ का जवाब नीचे दिया गया है।', 'The expert reply is already shown below.'));
      return;
    }
    setRequestingAdvisoryPostId(postId);
    try {
      const res = await api.community.requestAiAdvisory(postId);
      if (res?.ok && res.post) {
        commitPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
        setExpandedCommentsPostId(postId);
      }
    } catch (err) {
      console.error('[Kisan Choupal] Error requesting agronomist advisory:', err);
      alert(bi('कृषि वैज्ञानिक परामर्श सेवा अभी अनुपलब्ध है।', 'Expert help is not available right now.'));
    } finally {
      setRequestingAdvisoryPostId(null);
    }
  };

  const handleListenPost = async (post: CommunityPost) => {
    if (speakingPostId === post.id) return;
    setSpeakingPostId(post.id);

    const topAgronomist = post.comments.find((c) => c.isAgronomist);
    const speechText = topAgronomist
      ? `${post.title}. ${post.content}. विशेषज्ञ सलाह: ${topAgronomist.content}`
      : `${post.title}. ${post.content}.`;

    try {
      await speakNatural({
        text: speechText,
        language: post.language || language,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      });
    } finally {
      setSpeakingPostId(null);
    }
  };

  return (
    <div className="community-page universal-page-layout">
      {toastMsg && (
        <div className="community-toast" role="status" onClick={() => setToastMsg('')}>
          {toastMsg}
        </div>
      )}
      <PageHeader
        title={t.community}
        subtitle={t.communitySubtitle}
        icon={<Users size={22} />}
        
        action={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Button
              variant="primary"
              onClick={() => setShowComposer(!showComposer)}
              icon={showComposer ? <X size={15} /> : <Plus size={15} />}
            >
              {showComposer ? bi('बंद करें', 'Close') : t.newPost}
            </Button>
          </div>
        }
      />

      <div className="community-layout-grid">
        <div className="community-main-col">
          <button
            type="button"
            className="community-compose-trigger"
            hidden={showComposer}
            onClick={() => setShowComposer(true)}
            aria-label={t.newPost}
          >
            <span className="compose-trigger-avatar" aria-hidden>
              {initials(farmer.name)}
            </span>
            <span className="compose-trigger-text">
              {bi('अपनी फसल की समस्या या खेत की बात लिखें…', 'Share a crop problem or farm news…')}
            </span>
            <span className="compose-trigger-icon" aria-hidden>
              <Plus size={16} />
            </span>
          </button>

          <div className="mb-3">
            <SegmentedControl
              activeId={activeTab}
              onChange={(tab) => setActiveTab(tab as 'community' | 'experts')}
              options={[
                { id: 'community', label: bi('किसान समुदाय', 'Community Feed'), icon: <Users size={15} />, count: posts.length },
                { id: 'experts', label: bi('कृषि विशेषज्ञ', 'Expert answers'), icon: <GraduationCap size={15} />, count: expertPosts.length },
              ]}
            />
          </div>

          <div className="community-search-container mb-3" style={{ position: 'relative' }}>
            <input
              type="text"
              className="community-search-input"
              placeholder={bi(
                'फसलों, कीटों, रोगों या सवालों में खोजें (जैसे: गेहूं, पीला रतुआ, यूरिया)...',
                'Search crops, pests, diseases or discussions (e.g. Wheat, Yellow Rust)...'
              )}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 38px 10px 14px',
                borderRadius: '12px',
                border: '1px solid var(--card-border, #e2e8f0)',
                background: '#ffffff',
                fontSize: '13.5px',
                boxShadow: 'var(--shadow-sm, 0 1px 2px rgba(0,0,0,0.05))',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="community-category-bar mb-3">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`community-cat-pill ${selectedCategory === cat.id ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          <CreatePostModal
            isOpen={showComposer}
            farmer={farmer}
            isOnline={typeof navigator !== 'undefined' ? navigator.onLine : true}
            onToast={notify}
            language={language}
            t={t}
            onClose={() => setShowComposer(false)}
            onCreated={(createdPost) => commitPosts((prev) => [createdPost, ...prev])}
          />

          <div className="posts-feed">
            {displayPosts.length === 0 && (
              <EmptyState
                icon={<Sprout size={36} />}
                title={searchQuery ? bi('कोई संवाद नहीं मिला', 'No matching discussions') : (t.noPostsYet || 'No posts yet')}
                message={
                  searchQuery
                    ? bi(
                        `"${searchQuery}" से संबंधित कोई प्रश्न या अनुभव नहीं मिला। नया सवाल पूछें!`,
                        `No discussions matching "${searchQuery}". Start a new topic!`
                      )
                    : bi('समुदाय में पहला सवाल या फसल अनुभव साझा करें।', 'Ask the first question or share your farm news.')
                }
                action={
                  <Button variant="primary" size="sm" onClick={() => setShowComposer(true)} icon={<Plus size={14} />}>
                    {t.newPost}
                  </Button>
                }
              />
            )}

            {displayPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentFarmer={farmer}
                language={language}
                t={t}
                isCommentsOpen={expandedCommentsPostId === post.id}
                isSpeaking={speakingPostId === post.id}
                isDeleting={deletingPostId === post.id}
                isRequestingAdvisory={requestingAdvisoryPostId === post.id}
                isSubmittingComment={submittingCommentPostId === post.id}
                deletingCommentId={deletingCommentId}
                onToggleComments={() =>
                  setExpandedCommentsPostId(expandedCommentsPostId === post.id ? null : post.id)
                }
                onLike={() => void handleLike(post.id)}
                onSave={() => void handleSave(post.id)}
                onShare={() => void handleShare(post)}
                onDeletePost={() => void handleDeletePost(post.id)}
                onRequestAdvisory={() => void handleRequestAiAdvisory(post.id)}
                onListen={() => void handleListenPost(post)}
                onAddComment={(text) => handleAddComment(post.id, text)}
                onDeleteComment={(commentId) => void handleDeleteComment(post.id, commentId)}
              />
            ))}
          </div>
        </div>

        <aside className="community-side-col">
          <div className="community-sidebar-card">
            <h3>{bi('विशेषज्ञ मदद', 'Expert help')}</h3>
            <p className="community-side-text">
              {bi(
                                'किसी सवाल पर “विशेषज्ञ सलाह” दबाएं। जवाब पर हरा “जाँचा गया” टैग लगे तो वह विशेषज्ञ द्वारा जाँचा गया है।',
                "Tap 'Ask expert' on any question. A green checked tag on an answer means an expert has checked it.",
              )}
            </p>
          </div>

          <div className="community-sidebar-card">
            <h3>{bi('चौपाल नियम', 'Community rules')}</h3>
            <ul className="community-rules-list">
              <li>{bi('फसल का नाम, उम्र और लक्षण स्पष्ट लिखें', 'State the crop name, age and symptoms clearly')}</li>
              <li>{bi('रासायनिक मात्रा निर्देशानुसार रखें', 'Use the chemical dose as advised')}</li>
              <li>{bi('साथी किसानों से सम्मानपूर्वक चर्चा करें', 'Respect fellow farmers')}</li>
            </ul>
            <p className="community-side-text community-call-line">
              {bi('फोन पर सरकारी सलाह (निःशुल्क, सुबह 6 – रात 10):', 'Free government advice on phone (6 AM – 10 PM):')}{' '}
              <a href="tel:18001801551">1800-180-1551</a>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
