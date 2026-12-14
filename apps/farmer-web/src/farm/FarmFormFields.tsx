import { useState } from 'react';
import { MapPin, X, RotateCcw, Trash2, ChevronDown, ArrowRight, ArrowLeft } from 'lucide-react';
import { api, type Farm } from '../api';
import type { FarmerProfile } from '../auth/types';
import { DISTRICT_COORDINATES } from '../constants/districtCoordinates';
import { calculateGeodesicPolygonAreaAcres } from '../utils/geodesy';
import FarmLocationPicker from '../components/FarmLocationPicker';
import BoundaryDrawer from '../components/BoundaryDrawer';
import type { LatLon } from '../utils/geodesy';

/**
 * One add-farm flow, used on the Farm page and from the global menu.
 *
 * Three short steps, like the field apps (Cropin, FieldView, Deere):
 *   1. Name the farm. Size is optional. Soil and irrigation sit under
 *      "More details" so the first screen stays one field wide.
 *   2. Place the farm: GPS, search, or a pin on the map.
 *   3. Draw the boundary on the satellite. This step is optional — a
 *      farmer can save now and draw it later on the Farm page.
 *
 * Two different numbers, both shown to the farmer until they agree:
 *   1. The declared size (totalAreaAcres) — "I say my land is 5 acres."
 *   2. The mapped size — the area of the boundary drawn on the satellite.
 * When the farmer types no size but draws a boundary, the server uses the
 * mapped size as the farm size. It never invents 1 acre. When both exist,
 * the form warns about a gap larger than 10% but never blocks: a phone
 * screen cannot pinpoint a field edge to the metre, and the law keeps
 * its own number.
 *
 * The boundary, when drawn, is saved as the first ("Main") parcel polygon
 * by the server, so the map and the parcel list agree from day one.
 */

export const FARM_SOIL_OPTIONS = [
  { value: 'Loam / Alluvial (दोमट मिट्टी)', label: 'Loam / Alluvial (दोमट)' },
  { value: 'Clay / Black Soil (काली / चिकनी मिट्टी)', label: 'Clay / Black (काली मिट्टी)' },
  { value: 'Sandy Loam (बलुई दोमट)', label: 'Sandy Loam (बलुई दोमट)' },
  { value: 'Red / Laterite (लाल मिट्टी)', label: 'Red / Laterite (लाल मिट्टी)' },
];

export const FARM_IRRIGATION_OPTIONS = [
  { value: 'Tube Well (नलकूप / बोरवेल)', label: 'Tube Well (नलकूप / बोरवेल)' },
  { value: 'Canal (नहरी सिंचाई)', label: 'Canal (नहर)' },
  { value: 'Drip / Sprinkler (टपक / फव्वारा)', label: 'Drip / Sprinkler (ड्रिप)' },
  { value: 'Rainfed (वर्षा आधारित)', label: 'Rainfed (वर्षा आधारित)' },
];

export interface FarmFormFieldsProps {
  language: string;
  farmer: FarmerProfile;
  onSuccess: (farm: Farm) => Promise<void> | void;
  onClose?: () => void;
  t?: Record<string, string>;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  padding: '8px 12px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  background: '#ffffff',
  fontWeight: 600,
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 650,
  color: '#334155',
  marginBottom: '5px',
};

const stepTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '14px',
  fontWeight: 650,
  color: '#1e293b',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
};

const stepHintStyle: React.CSSProperties = {
  margin: '2px 0 0',
  fontSize: '12px',
  color: '#64748b',
  lineHeight: 1.45,
};

const primaryBtnStyle: React.CSSProperties = {
  flex: '1 1 auto',
  minHeight: '44px',
  padding: '10px 14px',
  borderRadius: '12px',
  border: 'none',
  background: '#0f5132',
  color: '#fff',
  fontSize: '14px',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
  transitionProperty: 'opacity, background-color, transform',
  transitionDuration: 'var(--duration-press, 120ms)',
  transitionTimingFunction: 'var(--ease-out, ease-out)',
};

const ghostBtnStyle: React.CSSProperties = {
  minHeight: '44px',
  padding: '10px 14px',
  borderRadius: '12px',
  border: '1px solid #cbd5e1',
  background: '#ffffff',
  color: '#334155',
  fontSize: '14px',
  fontWeight: 650,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '6px',
};

export function FarmFormFields({ language, farmer, onSuccess, onClose, t }: FarmFormFieldsProps) {
  const isHindi = language === 'hi';
  const districtFallback = DISTRICT_COORDINATES[(farmer?.district || '').trim().toLowerCase()];

  const [name, setName] = useState('');
  const [declaredArea, setDeclaredArea] = useState(farmer?.landAreaAcres ? String(farmer.landAreaAcres) : '');
  const [village, setVillage] = useState(farmer?.village || '');
  const [district, setDistrict] = useState(farmer?.district || '');
  const [state, setState] = useState(farmer?.state || '');
  const [lat, setLat] = useState<number | undefined>(farmer?.latitude || districtFallback?.lat);
  const [lon, setLon] = useState<number | undefined>(farmer?.longitude || districtFallback?.lon);
  const [soilType, setSoilType] = useState('');
  const [irrigationType, setIrrigationType] = useState('');
  const [boundary, setBoundary] = useState<LatLon[]>([]);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [moreOpen, setMoreOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const declared = Number(declaredArea) || 0;
  const mapped = calculateGeodesicPolygonAreaAcres(boundary);
  const hasMapped = boundary.length >= 3 && mapped.areaAcres > 0;
  const gapPct = hasMapped && declared > 0 ? Math.abs(mapped.areaAcres - declared) / declared * 100 : 0;
  const gapWarn = hasMapped && declared > 0 && gapPct > 10;
  const nameOk = name.trim().length > 0;

  const center: LatLon = [
    lat || farmer?.latitude || districtFallback?.lat || 23.3441,
    lon || farmer?.longitude || districtFallback?.lon || 85.3096,
  ];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameOk || saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        // Size is optional now. With no typed size and a drawn boundary,
        // the server uses the mapped size instead of a made-up 1 acre.
        totalAreaAcres: declaredArea ? Number(declaredArea) : undefined,
        village: village.trim() || undefined,
        district: district.trim() || undefined,
        state: state.trim() || undefined,
        latitude: lat,
        longitude: lon,
        soilType: soilType || undefined,
        irrigationType: irrigationType || undefined,
      };
      if (boundary.length >= 3) payload.boundary = boundary;
      const created = await api.farms.create(payload as never);
      await onSuccess(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isHindi ? 'फार्म सहेजने में त्रुटि आई।' : 'Could not save the farm.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      {errorMsg && (
        <div style={{ padding: '8px 12px', background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '8px', fontSize: '12.5px' }}>
          {errorMsg}
        </div>
      )}

      {/* Quiet step indicator: text, not a progress bar. */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 650, color: '#64748b' }}>
          {isHindi ? `चरण ${step} / 3` : `Step ${step} of 3`}
        </span>
        <span style={{ display: 'flex', gap: '4px' }} aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              style={{
                width: '18px',
                height: '4px',
                borderRadius: '2px',
                background: n <= step ? '#0f5132' : '#e2e8f0',
                transitionProperty: 'background-color',
                transitionDuration: 'var(--duration-fade, 180ms)',
              }}
            />
          ))}
        </span>
      </div>

      {step === 1 && (
        <>
          <label style={{ display: 'block' }}>
            <span style={labelStyle}>{t?.name || (isHindi ? 'फार्म का नाम' : 'Farm name')} *</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isHindi ? 'उदा. किसान आदर्श फार्म' : 'e.g. Home field, North land'}
              style={inputStyle}
            />
          </label>

          <label style={{ display: 'block' }}>
            <span style={labelStyle}>
              {t?.area || (isHindi ? 'कुल रकबा' : 'Total area')} ({t?.acresUnit || (isHindi ? 'एकड़' : 'acres')})
              <small style={{ display: 'block', fontWeight: 400, color: '#94a3b8', marginTop: '1px' }}>
                {isHindi ? 'जानते हैं तो भरें। नहीं जानते तो नक्शे पर सीमा खींचने पर रकबा वहीं से आएगा।' : 'Fill this if you know it. If not, draw the boundary on the map and the size comes from there.'}
              </small>
            </span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              value={declaredArea}
              onChange={(e) => setDeclaredArea(e.target.value)}
              placeholder="5.0"
              style={inputStyle}
            />
          </label>

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            style={{ background: 'none', border: 'none', padding: '4px 0', color: '#0f5132', fontSize: '13px', fontWeight: 650, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', alignSelf: 'flex-start' }}
          >
            {isHindi ? 'और विवरण' : 'More details'}
            <ChevronDown size={15} style={{ transform: moreOpen ? 'rotate(180deg)' : 'none', transitionProperty: 'transform', transitionDuration: 'var(--duration-fade, 180ms)' }} />
          </button>

          {moreOpen && (
            <div className="form-two-col">
              <label style={{ display: 'block' }}>
                <span style={labelStyle}>{isHindi ? 'मिट्टी का प्रकार' : 'Soil type'}</span>
                <select value={soilType} onChange={(e) => setSoilType(e.target.value)} style={inputStyle}>
                  <option value="">{isHindi ? 'चुना नहीं गया' : 'Not selected'}</option>
                  {FARM_SOIL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'block' }}>
                <span style={labelStyle}>{isHindi ? 'सिंचाई साधन' : 'Irrigation'}</span>
                <select value={irrigationType} onChange={(e) => setIrrigationType(e.target.value)} style={inputStyle}>
                  <option value="">{isHindi ? 'चुना नहीं गया' : 'Not selected'}</option>
                  {FARM_IRRIGATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            {onClose && (
              <button type="button" onClick={onClose} style={ghostBtnStyle}>
                <X size={15} />
                {isHindi ? 'रद्द करें' : 'Cancel'}
              </button>
            )}
            <button
              type="button"
              disabled={!nameOk}
              onClick={() => setStep(2)}
              style={{ ...primaryBtnStyle, opacity: nameOk ? 1 : 0.55, cursor: nameOk ? 'pointer' : 'not-allowed' }}
            >
              {isHindi ? 'अगला — जगह चुनें' : 'Next — place'}
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <div>
            <h3 style={stepTitleStyle}>
              <MapPin size={15} color="#0f5132" />
              {isHindi ? 'फार्म कहाँ है?' : 'Where is the farm?'}
            </h3>
            <p style={stepHintStyle}>
              {isHindi ? 'जीपीएस दबाएँ, जगह खोजें, या नक्शे पर पिन रखें।' : 'Use GPS, search a place, or tap the map to drop the pin.'}
            </p>
          </div>

          <FarmLocationPicker
            initialLat={lat || farmer?.latitude || districtFallback?.lat}
            initialLon={lon || farmer?.longitude || districtFallback?.lon}
            initialVillage={village}
            initialDistrict={district}
            initialState={state}
            language={language}
            onLocationChange={(loc) => {
              setLat(loc.latitude);
              setLon(loc.longitude);
              setVillage(loc.village);
              setDistrict(loc.district);
              setState(loc.state);
            }}
          />

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setStep(1)} style={ghostBtnStyle}>
              <ArrowLeft size={15} />
              {isHindi ? 'पीछे' : 'Back'}
            </button>
            <button type="button" onClick={() => setStep(3)} style={primaryBtnStyle}>
              {isHindi ? 'अगला — सीमा खींचें' : 'Next — boundary'}
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div>
            <h3 style={stepTitleStyle}>
              {isHindi ? 'सीमा खींचें' : 'Draw the boundary'}
              <span style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8' }}>
                {isHindi ? 'वैकल्पिक' : 'optional'}
              </span>
            </h3>
            <p style={stepHintStyle}>
              {isHindi
                ? 'सैटेलाइट पर ज़मीन के कोने टैप करें। नंबर वाला कोना खींचकर ठीक करें। बाद में फार्म पेज से भी खींच सकते हैं।'
                : 'Tap the corners of your land on the satellite. Drag a numbered corner to fix it. You can also do this later on the Farm page.'}
            </p>
          </div>

          <BoundaryDrawer
            center={center}
            points={boundary}
            onChange={setBoundary}
            mapLayer="satellite"
            height={280}
            language={language}
            largeHandles
          />

          {boundary.length > 0 && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setBoundary((prev) => prev.slice(0, -1))}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: '36px', background: '#fff', border: '1px solid #d97706', color: '#92400e', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: 650, cursor: 'pointer' }}
              >
                <RotateCcw size={12} /> {isHindi ? 'आख़िरी कोना हटाएँ' : 'Remove last corner'}
              </button>
              <button
                type="button"
                onClick={() => setBoundary([])}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', minHeight: '36px', background: '#fff', border: '1px solid #fca5a5', color: '#b91c1c', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: 650, cursor: 'pointer' }}
              >
                <Trash2 size={12} /> {isHindi ? 'साफ़ करें' : 'Clear'}
              </button>
            </div>
          )}

          {hasMapped && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: gapWarn ? '#fffbeb' : '#f0fdf4',
                border: `1px solid ${gapWarn ? '#fde68a' : '#bbf7d0'}`,
                fontSize: '12.5px',
                color: gapWarn ? '#92400e' : '#065f46',
              }}
            >
              <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
                <span>
                  <strong>{isHindi ? 'आपने बताया:' : 'You said:'}</strong> {declared || '—'} {isHindi ? 'एकड़' : 'acres'}
                </span>
                <span>
                  <strong>{isHindi ? 'नक्शे पर मापा:' : 'Mapped:'}</strong> {mapped.areaAcres} {isHindi ? 'एकड़' : 'acres'}
                </span>
                {declared > 0 && (
                  <span>
                    <strong>{isHindi ? 'अंतर:' : 'Difference:'}</strong> {Math.abs(mapped.areaAcres - declared).toFixed(2)} {isHindi ? 'एकड़' : 'acres'} ({gapPct.toFixed(1)}%)
                  </span>
                )}
              </div>
              {gapWarn && (
                <p style={{ margin: '4px 0 0', fontSize: '12px' }}>
                  {isHindi
                    ? 'नक्शे का रकबा बताए रकबे से 10% से ज़्यादा अलग है। कोनों को ठीक करें, या बताए रकबे पर ही सहेजें — दोनों ही चलेगा।'
                    : 'The mapped size differs from your declared size by more than 10%. Fix the corners, or save with your declared size — either is fine.'}
                </p>
              )}
              {!declared && (
                <p style={{ margin: '4px 0 0', fontSize: '12px' }}>
                  {isHindi ? 'रकबा नहीं भरा, इसलिए यही मापा रकबा फार्म का रकबा बनेगा।' : 'No size typed, so this mapped size becomes the farm size.'}
                </p>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={() => setStep(2)} style={ghostBtnStyle}>
              <ArrowLeft size={15} />
              {isHindi ? 'पीछे' : 'Back'}
            </button>
            <button
              type="submit"
              disabled={saving || !nameOk}
              style={{ ...primaryBtnStyle, opacity: saving || !nameOk ? 0.55 : 1, cursor: saving || !nameOk ? 'not-allowed' : 'pointer' }}
            >
              {saving
                ? isHindi ? 'सहेजा जा रहा है...' : 'Saving...'
                : hasMapped
                  ? isHindi ? 'फार्म और सीमा सहेजें' : 'Save farm with boundary'
                  : isHindi ? 'सीमा के बिना सहेजें' : 'Save without boundary'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

export default FarmFormFields;
