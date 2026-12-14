import { memo, useRef, useState, type FormEvent } from 'react';
import { Camera, Mic, MicOff, X, Leaf, Loader2 } from 'lucide-react';
import type { CommunityPost, LeafCheck } from './types';
import type { Translation } from '../i18n/types';
import { api } from '../api';
import { normalizeLeafImageFile, splitDataUrl } from '../scanner/scannerHelpers';
import { useVoiceDictation } from '../assistant/useVoiceDictation';
import { initials } from '../utils/initials';

export interface CreatePostModalProps {
  isOpen: boolean;
  farmer: {
    id: string;
    name: string;
    village?: string;
    district?: string;
    state?: string;
  };
  language: string;
  t: Translation;
  isOnline?: boolean;
  onClose: () => void;
  onCreated: (post: CommunityPost) => void;
  onToast?: (msg: string) => void;
}

const INPUT_STYLE = {
  marginTop: '4px',
  padding: '10px 12px',
  borderRadius: '10px',
  border: '1px solid var(--color-border-strong)',
  width: '100%',
  fontSize: '14px',
} as const;

const LABEL_TITLE_STYLE = {
  fontSize: '12px',
  fontWeight: 700,
  color: '#334155',
} as const;


/**
 * Kisan Chopal composer. The farmer can speak the question, type it, or
 * attach a leaf photo. Voice in the title box is the question in one
 * line; voice in the detail box adds the detail. A leaf photo can be
 * checked first, and the check result travels with the post.
 */
const CreatePostModal = memo(function CreatePostModal({
  isOpen,
  farmer,
  language,
  t,
  isOnline = true,
  onClose,
  onCreated,
  onToast,
}: CreatePostModalProps) {
  const isHindi = language === 'hi';
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [crop, setCrop] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [leafMime, setLeafMime] = useState('image/jpeg');
  const [leafCheck, setLeafCheck] = useState<LeafCheck | null>(null);
  const [checkingLeaf, setCheckingLeaf] = useState(false);
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const titleVoice = useVoiceDictation({
    input: title,
    setInput: setTitle,
    language,
    isOnline,
    onToast,
  });
  const contentVoice = useVoiceDictation({
    input: content,
    setInput: setContent,
    language,
    isOnline,
    onToast,
  });

  if (!isOpen) return null;

  const handleClose = () => {
    titleVoice.stopDictation();
    contentVoice.stopDictation();
    setImageUrl('');
    setLeafCheck(null);
    onClose();
  };

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast?.(bi('कृपया कोई फोटो चुनें।', 'Please pick a photo.'));
      return;
    }
    setIsPreparingPhoto(true);
    try {
      const prepared = await normalizeLeafImageFile(file);
      setImageUrl(prepared.dataUrl);
      setLeafMime(prepared.mime || 'image/jpeg');
      setLeafCheck(null);
    } catch {
      onToast?.(bi('फोटो तैयार नहीं हुई। फिर कोशिश करें।', 'Could not prepare the photo. Please try again.'));
    } finally {
      setIsPreparingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const runLeafDiagnose = async (): Promise<LeafCheck | null> => {
    const res = await api.pathology.diagnose({
      crop: crop.trim() || undefined,
      imageBase64: splitDataUrl(imageUrl),
      imageMimeType: leafMime,
    });
    const d: any = res?.diagnosis;
    if (!d) return null;
    const summary = isHindi
      ? d.chemicalControlHi || d.symptomsHi || d.chemicalControlEn || ''
      : d.chemicalControlEn || d.symptomsEn || d.chemicalControlHi || '';
    return {
      crop: isHindi ? d.cropHi || d.crop || '' : d.crop || '',
      disease: isHindi ? d.diseaseHi || d.disease || '' : d.disease || '',
      confidence: typeof d.confidence === 'number' ? Math.round(d.confidence) : undefined,
      summary: String(summary).slice(0, 600),
      checkedAt: new Date().toISOString().slice(0, 10),
    };
  };

  const handleLeafCheck = async () => {
    if (!imageUrl || checkingLeaf) return;
    setCheckingLeaf(true);
    try {
      const check = await runLeafDiagnose();
      if (check) {
        setLeafCheck(check);
        onToast?.(bi('पत्ती जांच पूरी।', 'Leaf check done.'));
      }
    } catch {
      onToast?.(bi('पत्ती जांच नहीं हो पाई। पोस्ट फिर भी भेज सकते हैं।', 'Leaf check failed. You can still post.'));
    } finally {
      setCheckingLeaf(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || isSubmitting) return;
    titleVoice.stopDictation();
    contentVoice.stopDictation();

    setIsSubmitting(true);
    // A leaf check the farmer has not run yet is run now, silently, so the
    // first answer under a leaf photo is already useful.
    let checkToSend = leafCheck;
    if (imageUrl && !checkToSend && !checkingLeaf) {
      try {
        checkToSend = await runLeafDiagnose();
      } catch {}
    }
    try {
      const res = await api.community.createPost({
        title: title.trim(),
        content: content.trim(),
        crop: crop.trim() || undefined,
        imageUrl: imageUrl || undefined,
        language,
        ...(checkToSend ? { leafCheck: checkToSend } : {}),
      });

      if (res?.ok && res.post) {
        onCreated(res.post);
        setTitle('');
        setContent('');
        setCrop('');
        setImageUrl('');
        setLeafCheck(null);
        onClose();
      }
    } catch (err) {
      console.error('[Kisan Choupal] Error creating post:', err);
      onToast?.(bi('पोस्ट प्रकाशित नहीं हुई। कनेक्शन जांचें।', 'Post failed. Check your connection.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const micButton = (active: boolean, onClick: () => void, label: string) => (
    <button
      type="button"
      className={`mic-btn${active ? ' active' : ''}`}
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
    >
      {active ? <MicOff size={17} /> : <Mic size={17} />}
    </button>
  );

  return (
    <div className="composer-card social-composer animate-slide-down mb-4">
      <div className="composer-head">
        <span className="composer-avatar" aria-hidden>{initials(farmer.name)}</span>
        <div>
          <strong>{farmer.name}</strong>
          <small>{[farmer.village, farmer.district, farmer.state].filter(Boolean).join(', ')}</small>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="form-grid composer-form">
        <label>
          <span style={LABEL_TITLE_STYLE}>{bi('शीर्षक', 'Title')}</span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input
              type="text"
              placeholder={bi('अपना सवाल एक पंक्ति में लिखें या बोलें...', 'Write your question in one line, or speak...')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
              style={INPUT_STYLE}
              aria-label={bi('शीर्षक', 'Title')}
            />
            {micButton(titleVoice.isDictating, () => void titleVoice.toggleDictation(), bi(titleVoice.isDictating ? 'बोलना रोकें' : 'बोलकर लिखें', titleVoice.isDictating ? 'Stop speaking' : 'Speak to write'))}
          </div>
          <small style={{ color: title.length > 110 ? '#ea580c' : 'var(--color-text-muted)' }}>{title.length}/120</small>
        </label>

        <label>
          <span style={LABEL_TITLE_STYLE}>{t.typePostPlaceholder}</span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
            <textarea
              rows={4}
              placeholder={t.shareAdvice}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={1000}
              required
              style={INPUT_STYLE}
              aria-label={t.typePostPlaceholder}
            />
            {micButton(contentVoice.isDictating, () => void contentVoice.toggleDictation(), bi(contentVoice.isDictating ? 'बोलना रोकें' : 'बोलकर लिखें', contentVoice.isDictating ? 'Stop speaking' : 'Speak to write'))}
          </div>
          <small style={{ color: content.length > 950 ? '#ea580c' : 'var(--color-text-muted)' }}>{content.length}/1000</small>
        </label>

        <div className="composer-meta-row">
          <label>
            <span style={LABEL_TITLE_STYLE}>{bi('फसल का नाम (वैकल्पिक)', 'Crop name (optional)')}</span>
            <input type="text" placeholder={bi('उदा. गेहूं, सरसों, धान...', 'e.g. Wheat, Mustard, Rice...')} value={crop} onChange={(e) => setCrop(e.target.value)} maxLength={50} style={INPUT_STYLE} aria-label={bi('फसल का नाम', 'Crop name')} />
          </label>

          <button type="button" className="secondary-button composer-tool-btn" onClick={() => photoInputRef.current?.click()} disabled={isPreparingPhoto || isSubmitting}>
            <Camera size={16} />
            <span>{isPreparingPhoto ? bi('फोटो तैयार हो रही है...', 'Preparing...') : imageUrl ? bi('फोटो बदलें', 'Change photo') : t.attachPhoto}</span>
          </button>

          <button type="button" className="secondary-button composer-tool-btn" onClick={() => void handleLeafCheck()} disabled={!imageUrl || checkingLeaf || isSubmitting}>
            {checkingLeaf ? <Loader2 size={16} className="animate-spin" /> : <Leaf size={16} />}
            <span>{checkingLeaf ? bi('जांच हो रही है...', 'Checking...') : bi('पत्ती जांचें', 'Check leaf')}</span>
          </button>

          <input ref={photoInputRef} type="file" accept="image/*" hidden aria-label={t.attachPhoto} onChange={(e) => void handlePhoto(e.target.files?.[0])} />
        </div>

        {imageUrl && (
          <div className="composer-photo-preview social-preview">
            <img src={imageUrl} alt={bi('पोस्ट के साथ जुड़ी फोटो', 'Photo attached to the post')} />
            <button type="button" className="composer-photo-remove" onClick={() => { setImageUrl(''); setLeafCheck(null); }} aria-label={t.removePhoto}>
              <X size={14} />
            </button>
          </div>
        )}

        {leafCheck && (
          <div className="leaf-check-box" role="status">
            <div className="leaf-check-head">
              <Leaf size={15} />
              <strong>{bi('पत्ती जांच का नतीजा पोस्ट के साथ जाएगा', 'Leaf check result will travel with the post')}</strong>
            </div>
            <p>{leafCheck.crop} · {leafCheck.disease}{typeof leafCheck.confidence === 'number' ? ` · ${leafCheck.confidence}%` : ''}</p>
            {leafCheck.summary && <p>{leafCheck.summary}</p>}
          </div>
        )}

        <p style={{ margin: 0, fontSize: '12px', color: 'var(--color-text-muted)' }}>
          {bi('विषय (खेती सलाह, कीट-रोग, मंडी भाव या सिंचाई) आपके सवाल से अपने आप चुना जाएगा। फोटो की पत्ती जांच पोस्ट में जवाब के रूप में दिखेगी।', 'The topic (crop advisory, pest & disease, mandi rate or irrigation) is chosen from your question automatically. The leaf check on your photo will appear in the post.')}
        </p>

        <div className="composer-actions">
          <button type="button" className="secondary-button" onClick={handleClose} disabled={isSubmitting}>{t.cancel}</button>
          <button type="submit" className="primary-button" disabled={isSubmitting || isPreparingPhoto || !title.trim() || !content.trim()}>
            {isSubmitting ? bi('पोस्ट किया जा रहा है...', 'Publishing...') : t.postButton}
          </button>
        </div>
      </form>
    </div>
  );
});

export default CreatePostModal;
