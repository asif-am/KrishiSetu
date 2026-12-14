import { useState, useEffect, type FormEvent } from 'react';
import {
  Wheat,
  CheckCircle,
  AlertCircle,
  LogOut,
} from 'lucide-react';
import { useFarmerAuth } from './authContext';
import { languageNames, useLanguage, type LanguageCode } from '../i18n';
import { Modal, Button, Input, Select } from '../components/CommonUI';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'signIn' | 'register' | 'edit';
}

import {
  INDIAN_STATES_DISTRICTS,
  COMMON_CROPS,
  SOIL_TYPES,
  IRRIGATION_SOURCES,
} from './authConstants';

export {
  INDIAN_STATES_DISTRICTS,
  COMMON_CROPS,
  SOIL_TYPES,
  IRRIGATION_SOURCES,
};

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { farmer, updateProfile, logout } = useFarmerAuth();
  const { language, setLanguage } = useLanguage();
  const isHindi = language === 'hi';

  const isNewFarmerSetup = !farmer.name || farmer.name === 'Guest Farmer';

  // Form states initialized from farmer profile
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [state, setState] = useState(farmer.state || '');
  const [district, setDistrict] = useState(farmer.district || '');
  const [acres, setAcres] = useState(farmer.landAreaAcres > 0 ? String(farmer.landAreaAcres) : '');
  const [crop, setCrop] = useState(farmer.primaryCrop || '');
  const [soilType, setSoilType] = useState('Alluvial Soil');
  const [irrigation, setIrrigation] = useState('Tube Well / Borewell');
  const [prefLang, setPrefLang] = useState<LanguageCode>(farmer.preferredLanguage || 'en');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // Update district options dynamically when state changes
  const availableDistricts = state && INDIAN_STATES_DISTRICTS[state] ? INDIAN_STATES_DISTRICTS[state] : [];

  useEffect(() => {
    if (isOpen) {
      setName(farmer.name === 'Guest Farmer' ? '' : farmer.name);
      setVillage(farmer.village || '');
      const initialState = farmer.state && INDIAN_STATES_DISTRICTS[farmer.state] ? farmer.state : '';
      setState(initialState);
      const dists = initialState ? (INDIAN_STATES_DISTRICTS[initialState] || []) : [];
      setDistrict(farmer.district && dists.includes(farmer.district) ? farmer.district : '');
      setAcres(farmer.landAreaAcres > 0 ? farmer.landAreaAcres.toString() : '');
      setCrop(farmer.primaryCrop || '');
      setPrefLang(farmer.preferredLanguage || 'en');
      setErrorMsg('');
    }
  }, [isOpen, farmer]);

  if (!isOpen) return null;

  const handleStateChange = (newState: string) => {
    setState(newState);
    setDistrict('');
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg(isHindi ? 'कृपया किसान का नाम दर्ज करें' : 'Please enter farmer full name');
      return;
    }

    if (!isNewFarmerSetup) {
      const acresNum = parseFloat(acres);
      if (isNaN(acresNum) || acresNum <= 0) {
        setErrorMsg(isHindi ? 'कृपया भूमि का सही क्षेत्रफल दर्ज करें' : 'Please enter valid acreage');
        return;
      }
    }

    const acresNum = parseFloat(acres);
    setSaving(true);
    if (isNewFarmerSetup) {
      await updateProfile({
        name: name.trim(),
        preferredLanguage: prefLang,
      });
    } else {
      await updateProfile({
        name: name.trim(),
        village: village.trim() || 'Farm',
        district,
        state,
        landAreaAcres: Number.isFinite(acresNum) ? acresNum : farmer.landAreaAcres || 0,
        primaryCrop: crop,
        soilType,
        irrigationSource: irrigation,
        preferredLanguage: prefLang,
      });
    }
    setSaving(false);

    if (prefLang !== language) {
      setLanguage(prefLang);
    }

    onClose();
  };

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Wheat size={22} style={{ color: "#059669" }} />
          <span>
            {isNewFarmerSetup
              ? (isHindi ? "अपनी प्रोफ़ाइल पूरी करें" : "Complete Your Profile")
              : (isHindi ? "खेत प्रोफ़ाइल विवरण" : "Farm Profile Details")}
          </span>
        </div>
      }
      onClose={onClose}
      size="md"
    >
      <div style={{ marginBottom: "14px", color: "var(--color-text-muted)", fontSize: "12.5px" }}>
        {isNewFarmerSetup
          ? (isHindi ? "शुरू करने के लिए आपका नाम काफी है। अपना खेत डैशबोर्ड पर जोड़ेंगे।" : "Your name is enough to start. You will add your farm on the dashboard.")
          : (isHindi ? "अपनी फसल, भूमि व स्थान की जानकारी प्रबंधित करें" : "Manage your location, tracked crops, and soil preferences")}
      </div>

      {errorMsg && (
        <div className="auth-error-banner" style={{ marginBottom: "14px", display: 'flex', alignItems: 'center', gap: '6px' }}>
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="form-grid auth-form">
        {/* Farmer Name */}
        <Input
          label={`${isHindi ? "किसान का पूरा नाम (Farmer Name)" : "Farmer Full Name"} *`}
          type="text"
          placeholder={isHindi ? "उदा. रमेश पटेल / अमित कुमार" : "e.g. Ramesh Patel / Amit Kumar"}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoFocus
        />

        {/* Mobile Number */}
        <Input
          label={isHindi ? "मोबाइल नंबर (लॉगिन पहचान)" : "Mobile Number (Login ID)"}
          type="tel"
          value={farmer.phone}
          disabled
          title={isHindi ? "मोबाइल नंबर खाते की पहचान है और इसे बदला नहीं जा सकता" : "The mobile number is your login ID and cannot be changed in the profile"}
        />

        {isNewFarmerSetup && (
          <Select
            label={isHindi ? "पसंदीदा भाषा (Language)" : "Preferred Language"}
            value={prefLang}
            onChange={(e) => setPrefLang(e.target.value as LanguageCode)}
            options={Object.entries(languageNames).map(([code, n]) => ({ value: code, label: n }))}
          />
        )}

        {!isNewFarmerSetup && (
          <>
        {/* State & District Dropdowns */}
        <div className="form-two-col">
          <Select
            label={`${isHindi ? "राज्य (State)" : "State"} *`}
            value={state}
            onChange={(e) => handleStateChange(e.target.value)}
            options={[
              { value: "", label: isHindi ? "-- राज्य चुनें --" : "-- Select State --" },
              ...Object.keys(INDIAN_STATES_DISTRICTS).map((s) => ({ value: s, label: s })),
            ]}
          />
          <Select
            label={`${isHindi ? "ज़िला (District)" : "District"} *`}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            options={[
              { value: "", label: isHindi ? "-- ज़िला चुनें --" : "-- Select District --" },
              ...availableDistricts.map((d) => ({ value: d, label: d })),
            ]}
          />
        </div>

        {/* Village & Land Area */}
        <div className="form-two-col">
          <Input
            label={isHindi ? "गांव / तहसील (Village / Tehsil)" : "Village / Tehsil"}
            type="text"
            placeholder={isHindi ? "उदा. रामपुर, सरधना" : "e.g. Rampur, Sardhana"}
            value={village}
            onChange={(e) => setVillage(e.target.value)}
          />
          <div>
            <Input
              label={`${isHindi ? "कुल भूमि (एकड़ में)" : "Total Land (Acres)"} *`}
              type="number"
              step="0.5"
              min="0.5"
              max="1000"
              value={acres}
              onChange={(e) => setAcres(e.target.value)}
              required
            />
            {/* Quick Acreage Chips */}
            <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", marginTop: "6px" }}>
              <span style={{ fontSize: "11px", color: "#6b7280", fontWeight: 600 }}>Quick:</span>
              {[1, 2, 3, 5, 10].map((ac) => (
                <button
                  key={ac}
                  type="button"
                  onClick={() => setAcres(ac.toString())}
                  style={{
                    padding: "2px 8px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 650,
                    border: "1px solid #d1d5db",
                    background: acres === ac.toString() ? "#16a34a" : "#f3f4f6",
                    color: acres === ac.toString() ? "var(--color-bg-surface)" : "#374151",
                    cursor: "pointer",
                  }}
                >
                  {ac} Ac
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Primary Crop & Soil Type Dropdowns */}
        <div className="form-two-col">
          <Select
            label={`${isHindi ? "मुख्य फसल (Primary Crop)" : "Primary Crop"} *`}
            value={crop}
            onChange={(e) => setCrop(e.target.value)}
            options={COMMON_CROPS.map((c) => ({ value: c.id, label: c.label }))}
          />
          <Select
            label={isHindi ? "मिट्टी का प्रकार (Soil Type)" : "Soil Type"}
            value={soilType}
            onChange={(e) => setSoilType(e.target.value)}
            options={SOIL_TYPES.map((s) => ({ value: s.id, label: s.label }))}
          />
        </div>

        {/* Irrigation & Preferred Language */}
        <div className="form-two-col">
          <Select
            label={isHindi ? "सिंचाई का साधन (Irrigation)" : "Irrigation Source"}
            value={irrigation}
            onChange={(e) => setIrrigation(e.target.value)}
            options={IRRIGATION_SOURCES.map((ir) => ({ value: ir.id, label: ir.label }))}
          />
          <Select
            label={isHindi ? "पसंदीदा भाषा (Language)" : "Preferred Language"}
            value={prefLang}
            onChange={(e) => setPrefLang(e.target.value as LanguageCode)}
            options={Object.entries(languageNames).map(([code, n]) => ({ value: code, label: n }))}
          />
        </div>
          </>
        )}

        {/* Action Buttons */}
        <Button
          type="submit"
          variant="primary"
          fullWidth
          size="md"
          disabled={saving}
          icon={<CheckCircle size={16} />}
          style={{ marginTop: "10px" }}
        >
          {saving
            ? (isHindi ? "सहेजा जा रहा है..." : "Saving...")
            : isNewFarmerSetup
              ? (isHindi ? "प्रोफ़ाइल सहेजें व आगे बढ़ें →" : "Save Farm Profile & Continue →")
              : (isHindi ? "बदलाव सहेजें" : "Save Changes")}
        </Button>

        {!isNewFarmerSetup && (
          <div className="auth-danger-zone" style={{ marginTop: "12px", textAlign: "center" }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                logout();
                onClose();
              }}
              icon={<LogOut size={13} />}
              style={{ color: "#ef4444" }}
            >
              {isHindi ? "लॉग आउट करें (Sign Out)" : "Sign Out of Account"}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
