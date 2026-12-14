import { useState, useRef, type ChangeEvent } from 'react';
import {
  FileText,
  Camera,
  Zap,
  RefreshCw,
  Volume2,
  Square,
  Wheat,
  CheckCircle,
} from 'lucide-react';
import { api, type SoilOcrResult } from '../api';
import { useLanguage } from '../i18n';
import { speakNatural } from '../voice/speechSynthesizer';
import { Modal, Button } from '../components/CommonUI';

interface SoilOcrScannerProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyExtracted: (data: {
    ph?: number;
    n?: number;
    p?: number;
    k?: number;
    organicCarbon?: number;
    ec?: number;
  }) => void;
}

export default function SoilOcrScanner({
  isOpen,
  onClose,
  onApplyExtracted,
}: SoilOcrScannerProps) {
  const { t, language } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [preview, setPreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState<SoilOcrResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  if (!isOpen) return null;

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setOcrResult(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setPreview(dataUrl);
      await runOcr(dataUrl, file.type || 'image/jpeg');
    };
    reader.onerror = () => {
      setError('फोटो लोड करने में असमर्थ।');
    };
    reader.readAsDataURL(file);
  };

  const runOcr = async (imageBase64: string, mimeType: string) => {
    setScanning(true);
    setError(null);
    try {
      const res = await api.soil.ocr(imageBase64, mimeType);
      if (res.data) {
        setOcrResult(res.data);
      } else {
        throw new Error('No data received from OCR scanner');
      }
    } catch (err) {
      console.warn('OCR error:', err);
      setError(
        language === 'hi'
          ? 'मृदा स्वास्थ्य कार्ड से डेटा पढ़ने में असमर्थ। कृपया स्पष्ट रोशनी में कार्ड की सीधी फोटो लें या मान हाथ से दर्ज करें।'
          : 'Could not extract values clearly from this image. Please take a well-lit, straight photo of your Soil Health Card or enter values manually.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleApply = () => {
    if (!ocrResult) return;
    onApplyExtracted({
      ph: ocrResult.ph,
      n: ocrResult.n,
      p: ocrResult.p,
      k: ocrResult.k,
      organicCarbon: ocrResult.organicCarbon,
      ec: ocrResult.ec,
    });
    onClose();
  };

  const handleReadAloud = async () => {
    if (!ocrResult) return;
    setSpeaking(true);
    const textToSpeak = `${ocrResult.summary}. ${t.fertilizerRecommendation}: ${ocrResult.recommendations.join(', ')}`;
    try {
      await speakNatural({
        text: textToSpeak,
        language,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      });
    } finally {
      setSpeaking(false);
    }
  };

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FileText size={22} style={{ color: "#059669" }} />
          <div>
            <div style={{ fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>{t.soilHealthCard}</div>
            <div style={{ fontSize: "11.5px", color: "var(--color-text-muted)", fontWeight: 400 }}>{t.scanCard}</div>
          </div>
        </div>
      }
      onClose={onClose}
      size="md"
    >
      <div className="soil-ocr-body">
          {/* Upload / Camera Action */}
          {!preview && (
            <div
              className="soil-dropzone"
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden-file-input"
                onChange={handleFileSelect}
              />
              <div className="dropzone-inner">
                <span className="camera-icon">
                  <Camera size={36} style={{ color: "#059669" }} />
                </span>
                <strong>{t.uploadCardPhoto}</strong>
                <p>मृदा स्वास्थ्य कार्ड या लैब रिपोर्ट की साफ़ फ़ोटो खींचें या चुनें</p>
                <button type="button" className="primary-button dropzone-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Camera size={15} />
                  <span>{t.scanCard}</span>
                </button>
              </div>
            </div>
          )}

          {/* Preview & Scanning Box */}
          {preview && (
            <div className="soil-scan-container">
              <div className="soil-scan-frame">
                <img src={preview} alt="Soil Card" className="soil-card-img" />
                {scanning && (
                  <div className="laser-scanner-overlay">
                    <div className="laser-beam" />
                    <div className="scanner-tag" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Zap size={13} />
                      <span>{t.analyzingCard}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="scan-controls-bar">
                <button
                  type="button"
                  className="secondary-button retry-scan-btn"
                  onClick={() => {
                    setPreview(null);
                    setOcrResult(null);
                    setError(null);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <RefreshCw size={13} />
                  <span>दूसरी फोटो लें</span>
                </button>
              </div>
            </div>
          )}

          {error && <div className="ocr-error-banner">{error}</div>}

          {/* Extracted Nutrients Grid */}
          {ocrResult && (
            <div className="ocr-results-panel">
              <div className="ocr-results-head">
                <div>
                  <strong>{t.extractedNutrients}</strong>
                  <span
                    className={`confidence-pill ${
                      ocrResult.confidence >= 0.85 ? 'high' : 'medium'
                    }`}
                  >
                    {ocrResult.confidence >= 0.85 ? t.confidenceHigh : t.confidenceMedium} ({Math.round(ocrResult.confidence * 100)}%)
                  </span>
                </div>

                <button
                  type="button"
                  className={`ocr-audio-btn ${speaking ? 'speaking' : ''}`}
                  onClick={handleReadAloud}
                  title="बोलकर सुनें"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  {speaking ? <Square size={13} /> : <Volume2 size={13} />}
                  <span>{speaking ? 'रोकें' : 'सुनें'}</span>
                </button>
              </div>

              <div className="nutrients-grid">
                <div className="nutrient-tile">
                  <small>{t.phLevel}</small>
                  <strong>{ocrResult.ph.toFixed(1)}</strong>
                  <span className="status-sub">
                    {ocrResult.ph >= 6.5 && ocrResult.ph <= 7.5 ? 'सामान्य (Neutral)' : 'जांच योग्य'}
                  </span>
                </div>

                <div className="nutrient-tile">
                  <small>{t.organicCarbon}</small>
                  <strong>{ocrResult.organicCarbon.toFixed(2)}%</strong>
                  <span className="status-sub">
                    {ocrResult.organicCarbon >= 0.5 ? 'मध्यम' : 'कम'}
                  </span>
                </div>

                <div className="nutrient-tile">
                  <small>{t.nitrogen}</small>
                  <strong>{ocrResult.n}</strong>
                  <span className="status-sub">kg/ha</span>
                </div>

                <div className="nutrient-tile">
                  <small>{t.phosphorus}</small>
                  <strong>{ocrResult.p}</strong>
                  <span className="status-sub">kg/ha</span>
                </div>

                <div className="nutrient-tile">
                  <small>{t.potassium}</small>
                  <strong>{ocrResult.k}</strong>
                  <span className="status-sub">kg/ha</span>
                </div>

                <div className="nutrient-tile">
                  <small>विद्युत चालकता (EC)</small>
                  <strong>{ocrResult.ec}</strong>
                  <span className="status-sub">dS/m</span>
                </div>
              </div>

              {/* Fertilizer Recommendation */}
              <div className="soil-recommendation-box">
                <div className="rec-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Wheat size={13} />
                  <span>{t.fertilizerRecommendation}</span>
                </div>
                <p className="rec-summary">{ocrResult.summary}</p>
                <ul className="rec-list">
                  {ocrResult.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>

              {/* Action */}
              <Button
                variant="primary"
                fullWidth
                size="md"
                onClick={handleApply}
                icon={<CheckCircle size={15} />}
                style={{ marginTop: "12px" }}
              >
                {t.autoFillSuccess}
              </Button>
            </div>
          )}
        </div>
    </Modal>
  );
}
