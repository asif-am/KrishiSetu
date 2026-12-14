import { useState, useEffect, useMemo, useCallback, type FormEvent } from "react";
import { Sprout, Plus, Wheat, Droplets, Camera, ShieldCheck, Trash2, RefreshCw, Pencil, CheckCircle2 } from "lucide-react";
import { PageHeader, Modal, Button, EmptyState, FarmTabBar, MetricCard } from "../components/CommonUI";
import { api, type Crop, type Field, type Farm } from "../api";
import { useFarmerAuth } from "../auth/authContext";
import { useLanguage } from "../i18n";
import type { Page } from "../types";
import { formatLocationParts, localizeText, toTitleCase } from "../utils/format";

export interface CropsPageProps {
  crops: Crop[];
  fields: Field[];
  farms?: Farm[];
  selectedFarmId?: string;
  onSelectFarm?: (farmId: string) => void;
  t: ReturnType<typeof useLanguage>["t"];
  onRefresh: () => Promise<void>;
  onToast: (s: string) => void;
  onOpenCropScanner?: () => void;
  onNavigate?: (page: Page, query?: string) => void;
}

const GROWTH_STAGES = [
  {
    titleHi: "बुवाई व अंकुरण",
    titleEn: "Sowing & Germination",
    subHi: "प्रारंभिक नमी आवश्यक",
    subEn: "Basal Moisture Ready",
  },
  {
    titleHi: "शीर्ष जड़ (CRI) व कल्ले",
    titleEn: "Crown Root & Tillering",
    subHi: "पहली सिंचाई का समय",
    subEn: "Critical First Irrigation",
  },
  {
    titleHi: "गाभा व फूल अवस्था",
    titleEn: "Jointing & Flowering",
    subHi: "यूरिया टॉप ड्रेसिंग",
    subEn: "Nutrient Top Dressing",
  },
  {
    titleHi: "दाना भराव व परिपक्वता",
    titleEn: "Dough & Maturity",
    subHi: "कटाई एवं भंडारण",
    subEn: "Harvesting & Mandi",
  },
];

const STAGE_RANGES = ["0–20 DAS", "21–45 DAS", "60–80 DAS", "90–120 DAS"];

// Pick-list help for the crop name and the stage. The farmer can still type
// any value, so a crop we did not list is never blocked.
const CROP_NAME_SUGGESTIONS = [
  "Wheat", "Rice (Paddy)", "Maize", "Mustard", "Gram (Chana)", "Mustard", "Sugarcane",
  "Cotton", "Soybean", "Groundnut", "Bajra", "Jowar", "Barley", "Lentil (Masur)",
  "Potato", "Tomato", "Onion", "Brinjal", "Okra (Bhindi)", "Cauliflower", "Cabbage",
  "Green Chilli", "Garlic", "Ginger", "Turmeric", "Coriander", "Cumin (Jeera)",
];

const STAGE_OPTIONS = [
  { value: "Sowing", en: "Sowing", hi: "बुवाई" },
  { value: "Germination", en: "Germination", hi: "अंकुरण" },
  { value: "Vegetative", en: "Vegetative growth", hi: "वानस्पतिक वृद्धि" },
  { value: "Flowering", en: "Flowering", hi: "फूल अवस्था" },
  { value: "Fruiting", en: "Fruiting / Grain filling", hi: "फल व दाना भराव" },
  { value: "Maturity", en: "Maturity", hi: "पकाई" },
  { value: "Harvested", en: "Harvested", hi: "कटाई हो गई" },
];

/** Index of the stage a crop is in, from days after sowing. -1 when unknown or past the last stage. */
function stageIndexForDas(das: number | null): number {
  if (das === null) return -1;
  if (das <= 20) return 0;
  if (das <= 45) return 1;
  if (das <= 80) return 2;
  if (das <= 120) return 3;
  return -1;
}

function cropBelongsToFarm(crop: Crop, farmId: string, fields: Field[]): boolean {
  const fld = fields.find((f) => f.id === crop.fieldId);
  return crop.farmId === farmId || fld?.farmId === farmId;
}

export function CropsPage({
  crops,
  fields,
  farms = [],
  selectedFarmId = "",
  onSelectFarm,
  t,
  onRefresh,
  onToast,
  onOpenCropScanner,
  onNavigate,
}: CropsPageProps) {
  const { farmer } = useFarmerAuth();
  const { language } = useLanguage();
  const isHindi = language === "hi";

  const [open, setOpen] = useState(false);
  const [selectedModalFarmId, setSelectedModalFarmId] = useState(selectedFarmId || farms[0]?.id || "");
  const [selectedFieldId, setSelectedFieldId] = useState("");
  const [name, setName] = useState("");
  const [variety, setVariety] = useState("");
  const [stage, setStage] = useState("");
  const [cropArea, setCropArea] = useState("");
  const [plantingDate, setPlantingDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Area of one crop can be corrected later, without deleting the crop.
  const [areaEditing, setAreaEditing] = useState<{ id: string; name: string; area: string } | null>(null);
  const [areaSaving, setAreaSaving] = useState(false);
  // Full edit of a saved crop, and a real dialog for delete instead of the
  // browser confirm box.
  const [cropEditing, setCropEditing] = useState<Crop | null>(null);
  const [cropSaving, setCropSaving] = useState(false);
  const [cropToDelete, setCropToDelete] = useState<Crop | null>(null);
  const [isSavingCrop, setIsSavingCrop] = useState(false);
  const [filterFarmId, setFilterFarmId] = useState<string>(selectedFarmId || "all");
  // Saved observations, including crop health scans. The card shows the last
  // three per crop.
  const [activities, setActivities] = useState<Array<Record<string, any>>>([]);

  const reloadActivities = useCallback(async () => {
    try {
      const res = await api.activities.list({ farmId: filterFarmId !== "all" ? filterFarmId : undefined });
      setActivities(res?.activities || []);
    } catch {
      // Offline: keep what is already on screen.
    }
  }, [filterFarmId]);

  useEffect(() => {
    void reloadActivities();
    const onFocus = () => void reloadActivities();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reloadActivities, crops.length]);

  const targetActiveFarm =
    filterFarmId === "all"
      ? undefined
      : farms.find((f) => f.id === filterFarmId) || farms.find((f) => f.id === selectedFarmId);

  useEffect(() => {
    if (selectedFarmId && farms.some((f) => f.id === selectedFarmId)) {
      setFilterFarmId(selectedFarmId);
    }
  }, [selectedFarmId, farms]);

  const openAddCropModal = () => {
    setName("");
    setVariety("");
    setStage("");
    setCropArea("");
    setPlantingDate(new Date().toISOString().slice(0, 10));
    setSelectedModalFarmId(selectedFarmId || farms[0]?.id || "");
    setSelectedFieldId("");
    setOpen(true);
  };

  const modalFields = fields.filter((f) => f.farmId === selectedModalFarmId);
  useEffect(() => {
    if (modalFields.length === 1) setSelectedFieldId(modalFields[0].id);
    else if (!modalFields.some((f) => f.id === selectedFieldId)) setSelectedFieldId("");
  }, [selectedModalFarmId, fields]);

  // Area maths. The new crop must fit in the chosen parcel, or in the farm
  // when the parcel has no size of its own.
  const modalFarm = farms.find((f) => f.id === selectedModalFarmId);
  const modalParcel = fields.find((f) => f.id === selectedFieldId);
  const modalCrops = crops.filter(
    (c) => c.farmId === selectedModalFarmId || fields.find((f) => f.id === c.fieldId)?.farmId === selectedModalFarmId,
  );
  // A harvested or failed crop no longer takes land.
  const holdsLand = (c: Crop) => !["harvested", "completed", "failed"].includes(String(c.status || "").toLowerCase());
  const parcelCrops = crops.filter((c) => c.fieldId === selectedFieldId && holdsLand(c));
  const parcelUsedArea = parcelCrops.reduce((sum, c) => sum + (Number(c.areaAcres) || 0), 0);
  const farmUsedArea = modalCrops.filter(holdsLand).reduce((sum, c) => sum + (Number(c.areaAcres) || 0), 0);
  // A parcel with its own size is the limit. Otherwise the farm is.
  const ownParcelArea = Number(modalParcel?.areaAcres) || 0;
  const parcelArea = ownParcelArea || Number(modalFarm?.totalAreaAcres) || 0;
  const usedArea = ownParcelArea ? parcelUsedArea : farmUsedArea;
  const freeArea = parcelArea > 0 ? Math.max(0, parcelArea - usedArea) : 0;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    // Guard: one save at a time. Without this, fast taps send many requests
    // and each one makes another copy of the crop.
    if (isSavingCrop) return;
    if (!selectedFieldId) {
      onToast(isHindi ? "कृपया भूखंड (Parcel) चुनें।" : "Please select a parcel.");
      return;
    }
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const alreadyThere = crops.some(
      (c) =>
        c.fieldId === selectedFieldId &&
        !["harvested", "completed", "failed"].includes(String(c.status || "").toLowerCase()) &&
        (c.name || "").trim().toLowerCase() === trimmedName.toLowerCase(),
    );
    if (alreadyThere) {
      onToast(
        isHindi
          ? "यह फसल इस भूखंड पर पहले से है।"
          : "This crop is already on this parcel.",
      );
      return;
    }

    const areaValue = cropArea ? Number(cropArea) : undefined;
    if (areaValue !== undefined && (!Number.isFinite(areaValue) || areaValue <= 0)) {
      onToast(isHindi ? "रकबा 0 से बड़ा होना चाहिए।" : "Area must be more than 0.");
      return;
    }
    if (parcelArea > 0 && areaValue !== undefined && areaValue > freeArea + 0.001) {
      onToast(
        isHindi
          ? `इतना रकबा खाली नहीं है। सिर्फ ${freeArea.toFixed(2)} एकड़ बचे हैं।`
          : `That much land is not free. Only ${freeArea.toFixed(2)} acres are left.`,
      );
      return;
    }

    setIsSavingCrop(true);
    try {
      await api.crops.create({
        farmId: selectedModalFarmId,
        fieldId: selectedFieldId,
        name: trimmedName,
        variety: variety.trim() || undefined,
        areaAcres: areaValue,
        stage: stage.trim() || undefined,
        plantingDate: plantingDate || null,
        status: "active",
      });
      setName("");
      setVariety("");
      setStage("");
      setCropArea("");
      setPlantingDate(new Date().toISOString().slice(0, 10));
      setOpen(false);
      onToast(isHindi ? "फसल सफलतापूर्वक जोड़ी गई।" : "Crop added successfully.");
      await onRefresh();
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Unable to create crop.");
    } finally {
      setIsSavingCrop(false);
    }
  };

  // The area a crop may take on the parcel it is being saved to: that parcel
  // if it has a size, else the farm. Areas of the other crops are removed, and
  // the crop being edited never counts against itself.
  const areaLimitFor = (cropId: string, targetParcelId: string) => {
    const crop = crops.find((c) => c.id === cropId);
    const parcel = fields.find((f) => f.id === targetParcelId);
    const farm = farms?.find((f) => f.id === (parcel?.farmId || crop?.farmId));
    const ownParcelArea = Number(parcel?.areaAcres) || 0;
    const limit = ownParcelArea || Number(farm?.totalAreaAcres) || 0;
    const others = crops.filter((c) => {
      if (c.id === cropId) return false;
      if (["harvested", "completed", "failed"].includes(String(c.status || "").toLowerCase())) return false;
      if (ownParcelArea) return c.fieldId === targetParcelId;
      return c.farmId === farm?.id || fields.find((f) => f.id === c.fieldId)?.farmId === farm?.id;
    });
    const usedByOthers = others.reduce((sum, c) => sum + (Number(c.areaAcres) || 0), 0);
    return { limit, free: limit > 0 ? Math.max(0, limit - usedByOthers) : 0 };
  };

  // The area-edit box only changes the area, so it uses the saved parcel.
  const cropAreaLimit = (cropId: string) => {
    const crop = crops.find((c) => c.id === cropId);
    return areaLimitFor(cropId, String(crop?.fieldId || ""));
  };

  const saveCropArea = async () => {
    if (!areaEditing || areaSaving) return;
    const value = Number(areaEditing.area);
    if (!Number.isFinite(value) || value <= 0) {
      onToast(isHindi ? "रकबा 0 से बड़ा होना चाहिए।" : "Area must be more than 0.");
      return;
    }
    const { limit, free } = cropAreaLimit(areaEditing.id);
    if (limit > 0 && value > free + 0.001) {
      onToast(
        isHindi
          ? `इतना रकबा खाली नहीं है। सिर्फ ${free.toFixed(2)} एकड़ बचे हैं।`
          : `That much land is not free. Only ${free.toFixed(2)} acres are left.`,
      );
      return;
    }
    setAreaSaving(true);
    try {
      await api.crops.update(areaEditing.id, { areaAcres: value });
      onToast(isHindi ? "रकबा सहेजा गया।" : "Crop area saved.");
      setAreaEditing(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save the area.");
    } finally {
      setAreaSaving(false);
    }
  };

  const saveCropEdit = async () => {
    if (!cropEditing || cropSaving) return;
    const value = cropEditing.areaAcres !== undefined && String(cropEditing.areaAcres) !== "" ? Number(cropEditing.areaAcres) : undefined;
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
      onToast(isHindi ? "रकबा 0 से बड़ा होना चाहिए।" : "Area must be more than 0.");
      return;
    }
    const targetParcelId = String(cropEditing.fieldId || "");
    const sameName = crops.some(
      (c) =>
        c.id !== cropEditing.id &&
        c.fieldId === targetParcelId &&
        !["harvested", "completed", "failed"].includes(String(c.status || "").toLowerCase()) &&
        String(c.name || "").trim().toLowerCase() === cropEditing.name.trim().toLowerCase(),
    );
    if (cropEditing.name.trim() && sameName) {
      onToast(
        isHindi
          ? "इस भूखंड पर इस नाम की फसल पहले से है।"
          : "A crop with this name is already on this parcel.",
      );
      return;
    }
    const { limit, free } = areaLimitFor(cropEditing.id, targetParcelId);
    if (value !== undefined && limit > 0 && value > free + 0.001) {
      onToast(
        isHindi
          ? `इतना रकबा खाली नहीं है। सिर्फ ${free.toFixed(2)} एकड़ बचे हैं।`
          : `That much land is not free. Only ${free.toFixed(2)} acres are left.`,
      );
      return;
    }
    setCropSaving(true);
    try {
      await api.crops.update(cropEditing.id, {
        name: cropEditing.name.trim(),
        variety: cropEditing.variety?.trim() || undefined,
        stage: cropEditing.stage || undefined,
        plantingDate: cropEditing.plantingDate || null,
        areaAcres: value,
        fieldId: cropEditing.fieldId,
      });
      onToast(isHindi ? "फसल सहेजी गई।" : "Crop saved.");
      setCropEditing(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save the crop.");
    } finally {
      setCropSaving(false);
    }
  };

  const markHarvested = async (crop: Crop) => {
    if (cropSaving) return;
    setCropSaving(true);
    try {
      await api.crops.update(crop.id, { status: "harvested" });
      onToast(isHindi ? "फसल कटी हुई दर्ज की गई। रकबा खाली हो गया।" : "Crop marked harvested. Its land is free again.");
      setCropEditing(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update the crop.");
    } finally {
      setCropSaving(false);
    }
  };

  const removeCrop = async (id: string, cropName: string) => {
    setDeletingId(id);
    try {
      await api.crops.remove(id);
      onToast(isHindi ? `${cropName} फसल हटा दी गई` : `${cropName} removed from farm records.`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to remove crop.");
    } finally {
      setDeletingId(null);
    }
  };

  const displayedCrops = useMemo(
    () => (filterFarmId === "all" ? crops : crops.filter((c) => cropBelongsToFarm(c, filterFarmId, fields))),
    [crops, fields, filterFarmId]
  );

  // Each crop has its own sowing date and its own stage.
  // The page header cards must name the crop they describe. Never borrow
  // the first crop's data when several crops are on the page.
  const datedCrops = displayedCrops.filter((c) => c.plantingDate);
  const dasForCrop = (crop: Crop): number | null => {
    const t = crop.plantingDate ? Date.parse(crop.plantingDate) : NaN;
    return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 86_400_000)) : null;
  };
  const leadCrop =
    datedCrops.length === 1
      ? datedCrops[0]
      : displayedCrops.length === 1
        ? displayedCrops[0]
        : null;
  const leadDas = leadCrop ? dasForCrop(leadCrop) : null;
  const datedDasValues = datedCrops.map(dasForCrop).filter((d): d is number => d !== null);

  const metricCards = [
    {
      variant: "mint" as const,
      icon: <Sprout size={20} />,
      label: isHindi ? "मुख्य वृद्धि अवस्था" : "Growth stage",
      value: leadCrop?.stage || (isHindi ? "कोई डेटा नहीं" : "No data"),
      subtext: leadCrop
        ? `${localizeText(leadCrop.name, language)} · ${isHindi ? "सक्रिय विकास चरण" : "Active Growth Phase"}`
        : displayedCrops.length > 1
          ? isHindi
            ? "एक से अधिक फसलें हैं"
            : "More than one crop"
          : isHindi
            ? "सक्रिय विकास चरण"
            : "Active Growth Phase",
    },
    {
      variant: "blue" as const,
      icon: <Droplets size={20} />,
      label: isHindi ? "सिंचाई कार्यक्रम" : "Irrigation",
      value:
        datedCrops.length > 1
          ? isHindi
            ? `${datedCrops.length} फसलों की तारीखें`
            : `${datedCrops.length} crop dates`
          : leadDas === null
            ? isHindi
              ? "बुवाई तिथि नहीं"
              : "No sowing date"
            : isHindi
              ? `बुवाई के ${leadDas} दिन`
              : `${leadDas} DAS`,
      subtext:
        datedCrops.length > 1
          ? isHindi
            ? `रेंज ${Math.min(...datedDasValues)}–${Math.max(...datedDasValues)} दिन`
            : `Range ${Math.min(...datedDasValues)}–${Math.max(...datedDasValues)} DAS`
          : leadCrop
            ? `${localizeText(leadCrop.name, language)} · CRI`
            : isHindi
              ? "क्राउन रूट इनिशिएशन (CRI)"
              : "Crown Root Initiation (CRI)",
    },
    {
      variant: "amber" as const,
      icon: <ShieldCheck size={20} />,
      label: isHindi ? "फसल स्वास्थ्य" : "Crop health",
      value: isHindi ? "सेट नहीं" : "Not assessed",
      subtext: isHindi ? "स्वास्थ्य केवल पत्ती जांच से तय होता है" : "Health is set only by a leaf scan",
    },
  ];

  return (
    <div className="ref-crops-page universal-page-layout">
      <PageHeader
        title={t.crops || "My Crops"}
        subtitle={t.cropsSubtitle || "Your crops and their stage"}
        icon={<Sprout size={22} />}
      />

      {farms.length > 1 && (
        <FarmTabBar
          farms={[
            { id: "all", name: `${isHindi ? "सभी फार्म" : "All Farms"} (${crops.length})` },
            ...farms.map((f) => ({
              id: f.id,
              name: `${f.name} (${crops.filter((c) => cropBelongsToFarm(c, f.id, fields)).length})`,
            })),
          ]}
          selectedFarmId={filterFarmId}
          onSelectFarm={(id) => {
            setFilterFarmId(id);
            if (id !== "all") onSelectFarm?.(id);
          }}
          isHindi={isHindi}
        />
      )}

      <section className="farm-hero-clean">
        <div className="hero-top-row">
          <span className="hero-location-label">
            {formatLocationParts([targetActiveFarm?.village, targetActiveFarm?.district, targetActiveFarm?.state], " · ", language) ||
              (isHindi ? "सभी पंजीकृत खेत" : "All Registered Holdings")}
          </span>
          <span className="hero-weather-inline">
            <Droplets size={13} />
            <span>{isHindi ? "सिंचाई तैयार" : "Irrigation ready"}</span>
          </span>
        </div>

        <h2 className="hero-farm-title">{localizeText(targetActiveFarm?.name, language) || (isHindi ? "समस्त फसलें" : "All Farm Crops")}</h2>

        <div className="hero-stat-row">
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{displayedCrops.length}</span>
            <span className="hero-stat-label">{isHindi ? "सक्रिय फसलें" : "Active Crops"}</span>
          </div>
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{targetActiveFarm?.totalAreaAcres || farmer?.landAreaAcres || "—"}</span>
            <span className="hero-stat-label">{t.acresUnit || "Acres"}</span>
          </div>
          <div className="hero-stat-cell">
            <span className="hero-stat-value tabular-nums">{farms.length}</span>
            <span className="hero-stat-label">{isHindi ? "फार्म" : "Farms"}</span>
          </div>
        </div>

        <div className="hero-action-pair">
          <button type="button" className="hero-btn-solid" onClick={openAddCropModal}>
            <Plus size={15} />
            <span>{t.addCrop || (isHindi ? "फसल जोड़ें" : "Add Crop")}</span>
          </button>
          {onOpenCropScanner ? (
            <button type="button" className="hero-btn-outline" onClick={onOpenCropScanner}>
              <Camera size={15} />
              <span>{isHindi ? "पत्ती जांच" : "Scan Leaf"}</span>
            </button>
          ) : (
            <button type="button" className="hero-btn-outline" onClick={() => onNavigate?.("soil")}>
              <ShieldCheck size={15} />
              <span>{isHindi ? "मृदा कार्ड" : "Soil Card"}</span>
            </button>
          )}
        </div>
      </section>

      <div className="universal-metric-grid">
        {metricCards.map((c, idx) => (
          <MetricCard key={idx} variant={c.variant} icon={c.icon} label={c.label} value={c.value} subtext={c.subtext} />
        ))}
      </div>

      <section style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "16px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Droplets size={18} color="var(--color-primary-600)" />
            <div>
              <strong style={{ fontSize: "14.5px", color: "#1e293b" }}>
                {isHindi ? "फसल वृद्धि अवस्थाएं एवं वैज्ञानिक सिंचाई कार्यक्रम" : "Crop stage and irrigation"}
              </strong>
              <small style={{ display: "block", color: "#64748b", fontSize: "12px", marginTop: "2px" }}>
                {datedCrops.length > 1
                  ? isHindi
                    ? `हर फसल इस रेंज में अपना स्थान रखती है: ${Math.min(...datedDasValues)}–${Math.max(...datedDasValues)} दिन बुवाई के बाद`
                    : `Each crop must be read on its own card below. Sowing ages here: ${Math.min(...datedDasValues)}–${Math.max(...datedDasValues)} DAS`
                  : leadCrop
                    ? `${localizeText(leadCrop.name, language)} · ${leadDas !== null ? `${leadDas} DAS` : ""}`
                    : isHindi
                      ? "बुवाई तारीख वाली फसल चुनें, फिर अवस्था यहाँ दिखेगी"
                      : "Add a sowing date to a crop, then its stage will show here"}
              </small>
            </div>
          </div>
          <span
            style={{
              fontSize: "11.5px",
              fontWeight: 600,
              background: "#ecfdf5",
              color: "#065f46",
              border: "1px solid #a7f3d0",
              padding: "3px 10px",
              borderRadius: "999px",
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <ShieldCheck size={13} />
            {isHindi ? "मानक सिंचाई सलाह" : "Standard advice"}
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px" }}>
          {GROWTH_STAGES.map((s, idx) => {
            const isActiveStage = datedCrops.length <= 1 && leadCrop !== null && idx === stageIndexForDas(leadDas);
            return (
            <div
              key={idx}
              style={{
                background: isActiveStage ? "#ECFDF5" : "#F8FAFC",
                border: isActiveStage ? "1.5px solid #0F5132" : "1px solid #DCE2D8",
                borderRadius: "12px",
                padding: "10px 12px",
              }}
            >
              <span style={{ fontSize: "11px", fontWeight: 600, color: isActiveStage ? "#0F5132" : "#64748B", display: "block" }}>
                {isActiveStage ? "● " : ""}Stage {idx + 1} · {STAGE_RANGES[idx]}
              </span>
              <strong style={{ fontSize: "14px", color: isActiveStage ? "#0F5132" : "#11181C" }}>
                {isHindi ? s.titleHi : s.titleEn}
              </strong>
              <small style={{ display: "block", color: isActiveStage ? "#14532D" : "#64748B", fontSize: "12px", marginTop: "2px", fontWeight: isActiveStage ? 600 : 400 }}>{isHindi ? s.subHi : s.subEn}</small>
            </div>
            );
          })}
        </div>
      </section>

      <div className="ref-crops-card-list">
        {displayedCrops.length === 0 ? (
          <EmptyState
            icon={<Sprout size={40} />}
            title={
              filterFarmId !== "all"
                ? isHindi
                  ? "इस फार्म के लिए कोई डेटा नहीं है"
                  : "No data for this farm"
                : isHindi
                  ? "कोई फसल दर्ज नहीं है"
                  : "No crops currently tracked"
            }
            message={
              isHindi
                ? "नीचे 'फसल जोड़ें' बटन दबाएं या Farm AI से बोलें: 'मैंने खेत A में गेहूं बोया है'"
                : "Tap Add Crop to add your crop."
            }
            action={
              <Button variant="primary" onClick={openAddCropModal} icon={<Plus size={15} />}>
                {t.addCrop || "Add First Crop"}
              </Button>
            }
          />
        ) : (
          displayedCrops.map((crop) => {
            const linkedField = fields.find((f) => f.id === crop.fieldId);
            const linkedFarm = farms.find((f) => f.id === crop.farmId || f.id === linkedField?.farmId);
            const cropDas = dasForCrop(crop);
            const cropStageIndex = stageIndexForDas(cropDas);
            const cropStage = cropStageIndex >= 0 ? GROWTH_STAGES[cropStageIndex] : null;

            const isDeleting = deletingId === crop.id;

            return (
              <div className="ref-crop-card" key={crop.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <span className="ref-crop-avatar">
                    <Wheat size={22} style={{ color: "#059669" }} />
                  </span>
                  <div className="ref-crop-body">
                    <div className="ref-crop-name-row">
                      <strong>{localizeText(crop.name, language)}</strong>
                      <span className="ref-crop-health">{isHindi ? "जांच नहीं" : "Not checked"}</span>
                    </div>
                    <small>
                      {t.stage || "Stage"}:                       <strong>{localizeText(crop.stage, language) || (isHindi ? "अवस्था दर्ज नहीं" : "Not recorded")}</strong>
                    </small>
                    {(() => {
                      const scans = activities
                        .filter((a) => a.cropId === crop.id && String(a.notes || "").startsWith("Scan:"))
                        .slice(0, 3);
                      if (scans.length === 0) return null;
                      return (
                        <div style={{ marginTop: "6px", paddingTop: "6px", borderTop: "1px dashed #E2E8F0", display: "flex", flexDirection: "column", gap: "2px" }}>
                          <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#475569" }}>
                            {isHindi ? "पिछली जाँच" : "Last scans"}
                          </span>
                          {scans.map((scan) => (
                            <span key={String(scan.id)} style={{ fontSize: "11.5px", color: "#64748B" }}>
                              {String(scan.occurredOn || scan.createdAt || "").slice(0, 10)} ·{" "}
                              {String(scan.notes).replace(/^Scan:\s*/, "")}
                            </span>
                          ))}
                        </div>
                      );
                    })()}

                    <div className="ref-crop-stage-tag" style={{ display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => setAreaEditing({ id: crop.id, name: crop.name, area: crop.areaAcres ? String(crop.areaAcres) : "" })}
                        title={isHindi ? "रकबा बदलें" : "Change area"}
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          cursor: "pointer",
                          fontWeight: 700,
                          color: Number(crop.areaAcres) > 0 ? "#0F5132" : "#B45309",
                          fontSize: "inherit",
                        }}
                      >
                        {Number(crop.areaAcres) > 0
                          ? `${crop.areaAcres} ${isHindi ? "एकड़" : "acres"} ✎ ·`
                          : isHindi
                            ? "रकबा जोड़ें ✎ ·"
                            : "Add area ✎ ·"}{" "}
                      </button>
                      {crop.variety ? <span>{localizeText(crop.variety, language)} · </span> : null}
                      {linkedFarm && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                          <Wheat size={11} /> {localizeText(linkedFarm.name, language)} ·{" "}
                        </span>
                      )}
                      {crop.plantingDate ? (
                        <span>
                          {isHindi ? "बुवाई की तारीख" : "Sown"} {String(crop.plantingDate).slice(0, 10)}
                          {cropDas !== null ? ` · ${cropDas} DAS` : ""}
                          {cropStage ? ` · ${isHindi ? cropStage.titleHi : cropStage.titleEn}` : ""}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <button
                  type="button"
                  onClick={() => setCropEditing(crop)}
                  title={isHindi ? "फसल सुधारें" : "Edit crop"}
                  style={{
                    background: "#ECFDF5",
                    border: "1px solid #A7F3D0",
                    color: "#065F46",
                    borderRadius: "12px",
                    padding: "8px 12px",
                    cursor: "pointer",
                    fontSize: "13px",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  <Pencil size={12} />
                  <span>{isHindi ? "सुधारें" : "Edit"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCropToDelete(crop)}
                  disabled={isDeleting}
                  title={isHindi ? "फसल हटाएं" : "Remove crop"}
                  style={{
                    background: "#FEF2F2",
                    border: "1px solid #FECACA",
                    color: "#991B1B",
                    borderRadius: "12px",
                    padding: "8px 12px",
                    cursor: "pointer",
                    fontSize: "13px",
                    fontWeight: 600,
                    display: "flex",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  {isDeleting ? <RefreshCw size={12} className="animate-spin" /> : <Trash2 size={12} />}
                  <span>{isDeleting ? (isHindi ? "हटाया जा रहा है..." : "Removing...") : isHindi ? "हटाएं" : "Remove"}</span>
                </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {cropEditing && (
        <Modal title={isHindi ? "फसल सुधारें" : "Edit crop"} onClose={() => (cropSaving ? null : setCropEditing(null))}>
          <div style={{ display: "grid", gap: "10px" }}>
            <label>
              <span>{t.crop || "Crop name"}</span>
              <input
                value={cropEditing.name}
                onChange={(e) => setCropEditing({ ...cropEditing, name: e.target.value })}
              />
            </label>
            <label>
              <span>{isHindi ? "भूखंड (Parcel)" : "Parcel"}</span>
              <select
                value={cropEditing.fieldId || ""}
                onChange={(e) => setCropEditing({ ...cropEditing, fieldId: e.target.value })}
              >
                {fields
                  .filter((f) => {
                    const cropFarmId = cropEditing.farmId || fields.find((x) => x.id === cropEditing.fieldId)?.farmId;
                    return f.farmId === cropFarmId;
                  })
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {localizeText(f.name, language)}
                      {Number(f.areaAcres) > 0 ? ` · ${f.areaAcres} ${isHindi ? "एकड़" : "ac"}` : ""}
                    </option>
                  ))}
              </select>
              <small style={{ color: "var(--color-text-muted)", fontSize: "12px" }}>
                {isHindi ? "दूसरा भूखंड चुनने पर रकबा उसी भूखंड से जांचा जाएगा।" : "If you pick another parcel, the area check uses that parcel."}
              </small>
            </label>
            <div className="form-two-col">
              <label>
                <span>{t.variety || "Variety"}</span>
                <input
                  value={cropEditing.variety || ""}
                  onChange={(e) => setCropEditing({ ...cropEditing, variety: e.target.value })}
                />
              </label>
              <label>
                <span>{t.stage || "Stage"}</span>
                <select
                  value={cropEditing.stage || ""}
                  onChange={(e) => setCropEditing({ ...cropEditing, stage: e.target.value })}
                >
                  <option value="">{isHindi ? "अवस्था चुनें" : "Select stage"}</option>
                  {STAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isHindi ? `${opt.hi} (${opt.en})` : opt.en}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-two-col">
              <label>
                <span>{isHindi ? "बुवाई की तारीख" : "Sowing date"}</span>
                <input
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={cropEditing.plantingDate ? String(cropEditing.plantingDate).slice(0, 10) : ""}
                  onChange={(e) => setCropEditing({ ...cropEditing, plantingDate: e.target.value })}
                />
              </label>
              <label>
                <span>{isHindi ? "रकबा (एकड़)" : "Area (acres)"}</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={cropEditing.areaAcres ?? ""}
                  onChange={(e) =>
                    setCropEditing({ ...cropEditing, areaAcres: e.target.value === "" ? undefined : Number(e.target.value) })
                  }
                />
                {(() => {
                  const { limit, free } = areaLimitFor(cropEditing.id, String(cropEditing.fieldId || ""));
                  if (limit <= 0) return null;
                  return (
                    <small style={{ color: "var(--color-text-muted)", fontSize: "12px" }}>
                      {isHindi
                        ? `सीमा ${limit} एकड़ · बाकी खाली ${free.toFixed(2)} एकड़`
                        : `Limit ${limit} acres · ${free.toFixed(2)} acres free`}
                    </small>
                  );
                })()}
              </label>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "4px" }}>
              <button
                type="button"
                onClick={() => void markHarvested(cropEditing)}
                disabled={cropSaving}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "#ECFDF5",
                  border: "1px solid #A7F3D0",
                  color: "#065F46",
                  borderRadius: "10px",
                  padding: "8px 12px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <CheckCircle2 size={14} />
                <span>{isHindi ? "कटाई हो गई" : "Mark harvested"}</span>
              </button>
              <div style={{ display: "flex", gap: "8px" }}>
                <Button variant="outline" size="sm" onClick={() => setCropEditing(null)} disabled={cropSaving}>
                  {isHindi ? "रद्द करें" : "Cancel"}
                </Button>
                <Button variant="primary" size="sm" onClick={() => void saveCropEdit()} loading={cropSaving}>
                  {isHindi ? "सहेजें" : "Save"}
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {cropToDelete && (
        <Modal title={isHindi ? "फसल हटाएं?" : "Remove crop?"} onClose={() => (deletingId ? null : setCropToDelete(null))}>
          <div style={{ display: "grid", gap: "12px" }}>
            <p style={{ margin: 0, fontSize: "14px", color: "#334155", lineHeight: 1.5 }}>
              {isHindi
                ? `क्या आप '${cropToDelete.name}' को अपने फसल रिकॉर्ड से हटाना चाहते हैं? यह वापस नहीं आएगा।`
                : `Are you sure you want to remove '${cropToDelete.name}' from your crop records? This cannot be undone.`}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <Button variant="outline" size="sm" onClick={() => setCropToDelete(null)} disabled={Boolean(deletingId)}>
                {isHindi ? "रद्द करें" : "Cancel"}
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={Boolean(deletingId)}
                onClick={async () => {
                  const target = cropToDelete;
                  await removeCrop(target.id, target.name);
                  setCropToDelete(null);
                }}
                icon={<Trash2 size={14} />}
              >
                {isHindi ? "हाँ, हटाएं" : "Remove crop"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {areaEditing && (
        <Modal title={isHindi ? "फसल का रकबा" : "Crop area"} onClose={() => (areaSaving ? null : setAreaEditing(null))}>
          <div style={{ display: "grid", gap: "10px" }}>
            <p style={{ margin: 0, fontSize: "13.5px", color: "#435049" }}>
              {localizeText(areaEditing.name, language)}
            </p>
            <label>
              <span>{isHindi ? "रकबा (एकड़)" : "Area (acres)"}</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                autoFocus
                value={areaEditing.area}
                onChange={(e) => setAreaEditing({ ...areaEditing, area: e.target.value })}
              />
              {(() => {
                const { limit, free } = cropAreaLimit(areaEditing.id);
                if (limit <= 0) return null;
                return (
                  <small style={{ color: free > 0 ? "var(--color-text-muted)" : "#B45309", fontSize: "12px" }}>
                    {isHindi
                      ? `सीमा ${limit} एकड़ · बाकी खाली ${free.toFixed(2)} एकड़`
                      : `Limit ${limit} acres · ${free.toFixed(2)} acres free`}
                  </small>
                );
              })()}
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <Button variant="outline" size="sm" onClick={() => setAreaEditing(null)} disabled={areaSaving}>
                {isHindi ? "रद्द करें" : "Cancel"}
              </Button>
              <Button variant="primary" size="sm" onClick={saveCropArea} loading={areaSaving}>
                {isHindi ? "सहेजें" : "Save"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {open && (
        <Modal title={t.addCrop || "Add Crop"} onClose={() => setOpen(false)}>
          <form className="form-grid" onSubmit={create}>
            {farms.length > 0 && (
              <label>
                <span>{t.myFarm || "Select Farm"} *</span>
                <select required value={selectedModalFarmId} onChange={(e) => setSelectedModalFarmId(e.target.value)}>
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.totalAreaAcres ? `${f.totalAreaAcres} Ac` : "Farm"}
                      {f.district ? ` · ${toTitleCase(f.district)}` : ""})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label>
              <span>{isHindi ? "भूखंड (Parcel) *" : "Parcel *"}</span>
              <select required value={selectedFieldId} onChange={(e) => setSelectedFieldId(e.target.value)}>
                <option value="">{isHindi ? "भूखंड चुनें" : "Select parcel"}</option>
                {modalFields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}{f.areaAcres ? ` · ${f.areaAcres} ${isHindi ? "एकड़" : "Ac"}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>{t.crop || "Crop Name"} *</span>
              <input
                required
                list="crop-name-options"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isHindi ? "उदा. गेहूं, सरसों, टमाटर" : "e.g. Wheat, Mustard, Tomato"}
              />
              <datalist id="crop-name-options">
                {CROP_NAME_SUGGESTIONS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>

            <div className="form-two-col">
              <label>
                <span>{t.variety || "Variety"}</span>
                <input
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  placeholder={isHindi ? "उदा. एचडी-2967" : "e.g. HD-2967, Pusa"}
                />
              </label>
              <label>
                <span>{t.stage || "Stage"}</span>
                <select value={stage} onChange={(e) => setStage(e.target.value)}>
                  <option value="">{isHindi ? "अवस्था चुनें" : "Select stage"}</option>
                  {STAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isHindi ? `${opt.hi} (${opt.en})` : opt.en}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              <span>
                {isHindi ? "इस फसल का रकबा" : "Area for this crop"} ({isHindi ? "एकड़" : "acres"})
              </span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={cropArea}
                onChange={(e) => setCropArea(e.target.value)}
                placeholder={freeArea > 0 ? String(freeArea) : "1.0"}
              />
              <small style={{ color: "var(--color-text-muted)", fontSize: "12px" }}>
                {parcelArea > 0
                  ? isHindi
                    ? `${ownParcelArea ? "इस भूखंड" : "इस फार्म"} का रकबा ${parcelArea} एकड़ · बाकी खाली ${freeArea.toFixed(2)} एकड़`
                    : `${ownParcelArea ? "This parcel" : "This farm"} has ${parcelArea} acres · ${freeArea.toFixed(2)} acres free`
                  : isHindi
                    ? "रकबा दर्ज नहीं है। आप बाद में जोड़ सकते हैं।"
                    : "No area is saved yet. You can add it later."}
              </small>
            </label>

            <label>
              <span>{isHindi ? "बुवाई की तारीख" : "Sowing date"}</span>
              <input
                type="date"
                value={plantingDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setPlantingDate(e.target.value)}
                aria-describedby="add-crop-sowing-note"
              />
            </label>
            <small id="add-crop-sowing-note" style={{ color: "var(--color-text-muted)", fontSize: "12px" }}>
              {plantingDate
                ? (() => {
                    const das = Math.max(0, Math.floor((Date.now() - Date.parse(plantingDate)) / 86_400_000));
                    const toCri = 21 - das;
                    return isHindi
                      ? toCri > 0
                        ? `बुवाई के ${das} दिन · CRI ${toCri} दिन में`
                        : `बुवाई के ${das} दिन · CRI का समय चल रहा है`
                      : toCri > 0
                        ? `${das} DAS · CRI in ${toCri} days`
                        : `${das} DAS · CRI window is open`;
                  })()
                : isHindi
                  ? "तारीख खाली छोड़ दें यदि फसल अभी बोई नहीं गई है"
                  : "Leave blank if the crop is not sown yet"}
            </small>
            <button
              className="primary-button full-button"
              type="submit"
              disabled={isSavingCrop}
              style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
            >
              {isSavingCrop ? <RefreshCw size={16} className="animate-spin" /> : <Plus size={16} />}
              <span>
                {isSavingCrop
                  ? isHindi
                    ? "सहेजा जा रहा है..."
                    : "Saving..."
                  : t.saveCropBtn || t.addCrop || "Save Crop"}
              </span>
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export default CropsPage;
