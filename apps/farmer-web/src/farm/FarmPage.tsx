import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Tractor, Wheat, Plus, Globe, Sprout, Layers, Map, Trash2, Droplets, Pencil, CheckCircle2, WifiOff, ClipboardList, Clock, ChevronDown, BookOpen, Printer, Share2 } from "lucide-react";
import { PageHeader, Modal, Button, EmptyState, FarmTabBar, SegmentedControl } from "../components/CommonUI";
import FarmMapModal from "../components/FarmMapModal";
import FarmLocationPicker from "../components/FarmLocationPicker";
import FarmFormFields from "./FarmFormFields";
import BoundaryDrawer from "../components/BoundaryDrawer";
import { calculateGeodesicPolygonAreaAcres, polygonCentroidGeo, type LatLon } from "../utils/geodesy";
import { api, type Farm, type Field, type Crop, type FarmReminder, type SoilTest } from "../api";
import { useFarmerAuth } from "../auth/authContext";
import { useLanguage } from "../i18n";
import type { Page } from "../types";
import { DISTRICT_COORDINATES } from "../constants/districtCoordinates";
import { formatLocationParts, localizeText } from "../utils/format";

export interface FarmPageProps {
  farm?: Farm;
  farms: Farm[];
  fields: Field[];
  crops: Crop[];
  soilTests?: SoilTest[];
  selectedFarmId: string;
  onSelectFarm: (farmId: string) => void;
  t: ReturnType<typeof useLanguage>["t"];
  onRefresh: () => Promise<void>;
  onToast: (s: string) => void;
  onNavigate: (page: Page, query?: string) => void;
  isOnline?: boolean;
  lastSyncedAt?: number;
  reminders?: FarmReminder[];
  onCompleteReminder?: (id: string) => void | Promise<void>;
}

const SOIL_TYPE_OPTIONS = [
  { value: "Loam / Alluvial (दोमट मिट्टी)", label: "Loam / Alluvial (दोमट)" },
  { value: "Clay / Black Soil (काली / चिकनी मिट्टी)", label: "Clay / Black (काली मिट्टी)" },
  { value: "Sandy Loam (बलुई दोमट)", label: "Sandy Loam (बलुई दोमट)" },
  { value: "Red / Laterite (लाल मिट्टी)", label: "Red / Laterite (लाल मिट्टी)" },
];

const IRRIGATION_OPTIONS = [
  { value: "Tube Well (नलकूप / बोरवेल)", label: "Tube Well (नलकूप / बोरवेल)" },
  { value: "Canal (नहरी सिंचाई)", label: "Canal (नहर)" },
  { value: "Drip / Sprinkler (टपक / फव्वारा)", label: "Drip / Sprinkler (ड्रिप)" },
  { value: "Rainfed (वर्षा आधारित)", label: "Rainfed (वर्षा आधारित)" },
];

export function FarmPage({
  farm,
  farms,
  fields,
  crops,
  soilTests = [],
  onSelectFarm,
  t,
  onRefresh,
  onToast,
  onNavigate,
  isOnline = true,
  lastSyncedAt,
  reminders = [],
  onCompleteReminder,
}: FarmPageProps) {
  const { farmer } = useFarmerAuth();
  const { language } = useLanguage();
  const isHindi = language === "hi";
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  // The farm page is three short screens, not one long stack: the summary,
  // the parcels, and the work diary.
  const [farmTab, setFarmTab] = useState<"overview" | "parcels" | "diary">("overview");

  const [addFarmOpen, setAddFarmOpen] = useState(false);
  const [deleteConfirmFarm, setDeleteConfirmFarm] = useState<Farm | null>(null);
  const [viewingMapFarm, setViewingMapFarm] = useState<Farm | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const districtFallback = DISTRICT_COORDINATES[(farmer?.district || "").trim().toLowerCase()];


  // Parcels (fields) live inside a farm. A farmer can add or correct them
  // here instead of being stuck with the first one.
  const [parcelOpen, setParcelOpen] = useState(false);
  const [parcelEditId, setParcelEditId] = useState<string | null>(null);
  const [parcelName, setParcelName] = useState("");
  const [parcelArea, setParcelArea] = useState("");
  const [parcelSoil, setParcelSoil] = useState("");
  const [parcelIrrigation, setParcelIrrigation] = useState("");
  const [savingParcel, setSavingParcel] = useState(false);
  const [parcelPolygon, setParcelPolygon] = useState<LatLon[]>([]);
  const [parcelMapLayer, setParcelMapLayer] = useState<'satellite' | 'map' | 'ndvi'>('satellite');
  const [showParcelMap, setShowParcelMap] = useState(false);
  const [moreOpen2, setMoreOpen2] = useState(false);
  const [mapTarget, setMapTarget] = useState<{ fieldId: string; mode: 'edit' | 'new' } | null>(null);
  // Work items the farmer marked done in this visit.
  const [doneWork, setDoneWork] = useState<Set<string>>(new Set());
  const [diaryFieldId, setDiaryFieldId] = useState<string>("");
  const [diaryActivities, setDiaryActivities] = useState<Array<Record<string, any>>>([]);

  useEffect(() => {
    if (!farm?.id) return;
    let live = true;
    api.activities
      .list({ farmId: farm.id })
      .then((r) => { if (live && Array.isArray(r?.activities)) setDiaryActivities(r.activities); })
      .catch(() => {});
    return () => { live = false; };
  }, [farm?.id]);

  const diaryRows = useMemo(() => {
    if (!farm) return [];
    const farmFieldIds = new Set(fields.filter((f) => f.farmId === farm.id).map((f) => f.id));
    const rows: Array<{ date: string; kind: string; text: string; fieldName: string }> = [];
    for (const a of diaryActivities) {
      const fieldId = String(a.fieldId || "");
      if (diaryFieldId && fieldId !== diaryFieldId) continue;
      const field = fields.find((f) => f.id === fieldId);
      const crop = crops.find((c) => c.id === String(a.cropId || ""));
      const notes = String(a.notes || "").trim();
      rows.push({
        date: String(a.occurredOn || a.createdAt || "").slice(0, 10),
        kind: a.type || "other",
        text: [crop?.name, notes].filter(Boolean).join(" — ") || String(a.type || ""),
        fieldName: field ? localizeText(field.name, language) : "",
      });
    }
    for (const t of soilTests) {
      const fieldId = String(t.fieldId || "");
      if (t.farmId !== farm.id && !farmFieldIds.has(fieldId)) continue;
      if (diaryFieldId && fieldId !== diaryFieldId) continue;
      const field = fields.find((f) => f.id === fieldId);
      rows.push({
        date: String(t.testedAt || t.createdAt || "").slice(0, 10),
        kind: "soil",
        text: `pH ${t.ph ?? "—"} · N ${t.n ?? "—"} · P ${t.p ?? "—"} · K ${t.k ?? "—"}`,
        fieldName: field ? localizeText(field.name, language) : "",
      });
    }
    return rows.sort((x, y) => y.date.localeCompare(x.date)).slice(0, 40);
  }, [farm, diaryActivities, soilTests, fields, crops, diaryFieldId, language]);

  const openAddFarmModal = () => {
    // The shared form starts from the farmer profile each time it mounts.
    setAddFarmOpen(true);
  };

  const selectAndPersistFarm = (farmId: string) => {
    onSelectFarm(farmId);
    localStorage.setItem("selected_farm_id", farmId);
  };

  const handleFarmFormSuccess = async (created: Farm) => {
      setAddFarmOpen(false);
      onToast(isHindi ? "फार्म व मुख्य भूखंड सफलतापूर्वक पंजीकृत किया गया!" : "Farm & primary parcel registered successfully!");
      if (created?.id) selectAndPersistFarm(created.id);
      await onRefresh();
      if (created?.id) selectAndPersistFarm(created.id);
  };

  const handleDeleteFarm = async () => {
    if (!deleteConfirmFarm) return;
    setIsDeleting(true);
    try {
      await api.farms.remove(deleteConfirmFarm.id);
      onToast(isHindi ? `फार्म '${deleteConfirmFarm.name}' हटा दिया गया` : `Farm '${deleteConfirmFarm.name}' deleted.`);
      setDeleteConfirmFarm(null);
      await onRefresh();
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Failed to delete farm.");
    } finally {
      setIsDeleting(false);
    }
  };

  const currentFarmFields = farm ? fields.filter((f) => f.farmId === farm.id) : [];
  const currentFarmCrops = farm
    ? crops.filter((c) => c.farmId === farm.id || currentFarmFields.some((f) => f.id === c.fieldId))
    : [];
  // Area shared between crops. Some crops may not have an area yet, so both
  // numbers are shown instead of a silent total.
  const plantedArea = currentFarmCrops
    .filter((c) => !["harvested", "completed", "failed"].includes(String(c.status || "").toLowerCase()))
    .reduce((sum, c) => sum + (Number(c.areaAcres) || 0), 0);
  const printFarmDocument = () => window.print();
  const shareFarmDocument = async () => {
    if (!farm) return;
    const lines = [
      `${localizeText(farm.name, language)} — ${formatLocationParts([farm.village, farm.district, farm.state], ", ", language)}`,
      `${farm.totalAreaAcres ?? "—"} ${isHindi ? "एकड़" : "acres"}`,
      ...currentFarmFields.map((f) => `${localizeText(f.name, language)}: ${f.areaAcres ?? "—"} ${isHindi ? "एकड़" : "acres"}`),
      ...currentFarmCrops.map((c) => `${isHindi ? "फसल" : "Crop"}: ${localizeText(c.name, language)}`),
    ];
    const text = lines.join("\n");
    try {
      if (navigator.share) await navigator.share({ title: localizeText(farm.name, language), text });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(text); onToast(isHindi ? "खेत विवरण कॉपी किया गया।" : "Farm details copied."); }
    } catch {}
  };

  const farmAreaTotal = Number(farm?.totalAreaAcres) || 0;
  const cropsWithoutArea = currentFarmCrops.filter((c) => !(Number(c.areaAcres) > 0)).length;
  const areaOver = farmAreaTotal > 0 && plantedArea > farmAreaTotal + 0.001;
  const AREA_COLORS = ["#059669", "#0ea5e9", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6", "#f97316"];

  const soilShort =
    localizeText(farm?.soilType || currentFarmFields[0]?.soilType, language)?.split(" (")[0].trim() || (isHindi ? "दर्ज नहीं" : "Not set");
  const irrigationShort =
    localizeText(farm?.irrigationType || currentFarmFields[0]?.irrigationType, language)?.split(" (")[0].trim() || (isHindi ? "दर्ज नहीं" : "Not set");

  const parcelCenter: LatLon = [
    farm?.latitude || districtFallback?.lat || 23.3441,
    farm?.longitude || districtFallback?.lon || 85.3096,
  ];
  const parcelSiblings: LatLon[][] = currentFarmFields
    .filter((f) => f.id !== parcelEditId && f.polygon && f.polygon.length >= 3)
    .map((f) => f.polygon as LatLon[]);
  const parcelMapped = calculateGeodesicPolygonAreaAcres(parcelPolygon);
  const parcelHasMap = parcelPolygon.length >= 3 && parcelMapped.areaAcres > 0;

  const openAddParcel = () => {
    setParcelEditId(null);
    setParcelName("");
    setParcelArea("");
    setParcelSoil(farm?.soilType || "");
    setParcelIrrigation(farm?.irrigationType || "");
    setParcelPolygon([]);
    setShowParcelMap(false);
    setMoreOpen2(false);
    setParcelOpen(true);
  };

  const openEditParcel = (field: Field) => {
    setParcelEditId(field.id);
    setParcelName(field.name || "");
    setParcelArea(field.areaAcres ? String(field.areaAcres) : "");
    setParcelSoil(field.soilType || "");
    setParcelIrrigation(field.irrigationType || "");
    setParcelPolygon(field.polygon && field.polygon.length >= 3 ? (field.polygon as LatLon[]) : []);
    setShowParcelMap(field.polygon && field.polygon.length >= 3 ? true : false);
    setMoreOpen2(false);
    setParcelOpen(true);
  };

  const openParcelOnMap = (field: Field) => {
    setMapTarget({ fieldId: field.id, mode: 'edit' });
    setViewingMapFarm(farm || null);
  };

  const saveParcel = async (e: FormEvent) => {
    e.preventDefault();
    if (!farm || savingParcel) return;
    if (!parcelName.trim()) {
      onToast(isHindi ? "भूखंड का नाम भरें।" : "Give the parcel a name.");
      return;
    }
    const mapped = calculateGeodesicPolygonAreaAcres(parcelPolygon);
    const hasPolygon = parcelPolygon.length >= 3 && mapped.areaAcres > 0;
    const area = hasPolygon ? mapped.areaAcres : Number(parcelArea);
    if (!Number.isFinite(area) || area <= 0) {
      onToast(isHindi ? "भूखंड का रकबा भरें या नक्शे पर सीमा खींचें।" : "Enter the parcel area, or draw its boundary on the map.");
      return;
    }
    const otherArea = currentFarmFields
      .filter((f) => f.id !== parcelEditId)
      .reduce((sum, f) => sum + (Number(f.areaAcres) || 0), 0);
    if (farmAreaTotal > 0 && otherArea + area > farmAreaTotal + 0.001) {
      onToast(
        isHindi
          ? `सारे भूखंड फार्म से बड़े नहीं हो सकते। सिर्फ ${Math.max(0, farmAreaTotal - otherArea).toFixed(2)} एकड़ बचे हैं।`
          : `Parcels cannot be bigger than the farm. Only ${Math.max(0, farmAreaTotal - otherArea).toFixed(2)} acres are left.`,
      );
      return;
    }
    setSavingParcel(true);
    try {
      const centroid = hasPolygon ? polygonCentroidGeo(parcelPolygon) : null;
      if (parcelEditId) {
        await api.fields.update(parcelEditId, {
          name: parcelName.trim(),
          areaAcres: hasPolygon ? undefined : area,
          polygon: hasPolygon ? parcelPolygon : undefined,
          perimeterMeters: hasPolygon ? mapped.perimeterMeters : undefined,
          latitude: centroid ? centroid[0] : undefined,
          longitude: centroid ? centroid[1] : undefined,
          soilType: parcelSoil || undefined,
          irrigationType: parcelIrrigation || undefined,
        });
      } else {
        await api.fields.create({
          farmId: farm.id,
          name: parcelName.trim(),
          areaAcres: hasPolygon ? undefined : area,
          polygon: hasPolygon ? parcelPolygon : undefined,
          perimeterMeters: hasPolygon ? mapped.perimeterMeters : undefined,
          latitude: centroid ? centroid[0] : undefined,
          longitude: centroid ? centroid[1] : undefined,
          soilType: parcelSoil || undefined,
          irrigationType: parcelIrrigation || undefined,
        });
      }
      onToast(isHindi ? "भूखंड सहेजा गया।" : "Parcel saved.");
      setParcelOpen(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save the parcel.");
    } finally {
      setSavingParcel(false);
    }
  };

  // One simple next step per crop, taken from the stage the farmer saved.
  // It is a reminder, not a promise of agronomic timing.
  const stageWork = (crop: Crop): { label: string; type: string } | null => {
    const s = String(crop.stage || "").toLowerCase();
    if (!s) return null;
    if (s.includes("sow") || s.includes("germ"))
      return { label: isHindi ? "अंकुरण व खाली जगह जांचें" : "Check germination and gaps", type: "observation" };
    if (s.includes("veg"))
      return { label: isHindi ? "निराई करें, मृदा परीक्षण अनुसार खाद दें" : "Weed, then top-dress as per your soil test", type: "fertilizer" };
    if (s.includes("flower"))
      return { label: isHindi ? "कीट जांचें व सिंचाई की जरूरत देखें" : "Check for pests and the irrigation need", type: "observation" };
    if (s.includes("fruit") || s.includes("grain"))
      return { label: isHindi ? "दाना भराव के समय सिंचाई रखें" : "Keep one irrigation during grain or fruit filling", type: "irrigation" };
    if (s.includes("matur") || s.includes("harvest"))
      return { label: isHindi ? "कटाई व मंडी भाव की तैयारी करें" : "Plan the harvest and check mandi prices", type: "harvest" };
    return null;
  };

  const workItems = currentFarmCrops
    .filter((c) => !["harvested", "completed", "failed"].includes(String(c.status || "").toLowerCase()))
    .map((c) => {
      const work = stageWork(c);
      return work ? { crop: c, ...work, key: `${c.id}:${work.type}` } : null;
    })
    .filter((item): item is { crop: Crop; label: string; type: string; key: string } => item !== null)
    .filter((item) => !doneWork.has(item.key))
    .slice(0, 4);

  const markWorkDone = async (item: { crop: Crop; label: string; type: string; key: string }) => {
    setDoneWork((prev) => new Set(prev).add(item.key));
    try {
      await api.activities.create({
        farmId: farm?.id,
        cropId: item.crop.id,
        type: item.type,
        notes: item.label,
        occurredOn: new Date().toISOString().slice(0, 10),
      });
      onToast(isHindi ? "काम दर्ज हो गया।" : "Work saved.");
    } catch (err) {
      setDoneWork((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
      onToast(err instanceof Error ? err.message : "Could not save the work.");
    }
  };

  return (
    <div className="universal-page-layout">
      <PageHeader
        title={t.myFarm || "My Farm"}
        subtitle={t.farmSubtitle || "Your land and fields"}
        icon={<Tractor size={22} />}
        action={
          <Button variant="primary" size="sm" onClick={openAddFarmModal} icon={<Plus size={15} />}>
            {t.addFarm || (isHindi ? "नया फार्म जोड़ें" : "Add Farm")}
          </Button>
        }
      />

      {!isOnline && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 14px",
            marginBottom: "10px",
            borderRadius: "12px",
            border: "1px solid #fde68a",
            background: "#fffbeb",
            color: "#92400e",
            fontSize: "12.5px",
            fontWeight: 600,
          }}
        >
          <WifiOff size={15} />
          <span>
            {isHindi ? "इंटरनेट नहीं है। पिछला सहेजा डेटा दिख रहा है" : "No internet. You are seeing the last saved data"}
            {lastSyncedAt ? ` · ${new Date(lastSyncedAt).toLocaleTimeString()}` : ""}
          </span>
        </div>
      )}

      <FarmTabBar farms={farms} selectedFarmId={farm?.id} onSelectFarm={onSelectFarm} onAddFarm={openAddFarmModal} isHindi={isHindi} />

      {!farm && farms.length === 0 ? (
        <EmptyState
          icon={<Tractor size={40} />}
          title={bi("अभी तक कोई फार्म पंजीकृत नहीं है", "No farm registered yet")}
          message={bi(
            "अपनी ज़मीन दर्ज करें। फिर भूखंड, फसल और मिट्टी जांच एक-एक करके जोड़ें।",
            "Register your land first. Then add parcels, crops and soil tests one by one."
          )}
          action={
            <Button variant="primary" onClick={openAddFarmModal} icon={<Plus size={15} />}>
              {bi("पहला फार्म जोड़ें", "Register your first farm")}
            </Button>
          }
        />
      ) : farm ? (
        <>
          <section className="farm-hero-clean">
            <div className="hero-top-row">
              <span className="hero-location-label">
                {formatLocationParts([farm.village, farm.district, farm.state], " · ", language) ||
                  bi("स्थान दर्ज नहीं", "Location not set")}
              </span>
              {farm.latitude && farm.longitude && (
                <span className="hero-weather-inline tabular-nums">
                  <Globe size={13} />
                  <span>
                    {farm.latitude.toFixed(2)}° N, {farm.longitude.toFixed(2)}° E
                  </span>
                </span>
              )}
            </div>

            <h2 className="hero-farm-title">{localizeText(farm.name, language)}</h2>

            <p className="hero-farm-meta">
              {[soilShort, irrigationShort].filter(Boolean).join(" · ")}
            </p>

            <div className="hero-stat-row">
              <div className="hero-stat-cell">
                <span className="hero-stat-value tabular-nums">{farm.totalAreaAcres ?? "—"}</span>
                <span className="hero-stat-label">{t.acresUnit || bi("एकड़", "Acres")}</span>
              </div>
              <div className="hero-stat-cell">
                <span className="hero-stat-value tabular-nums">{currentFarmCrops.length}</span>
                <span className="hero-stat-label">{bi("सक्रिय फसलें", "Active crops")}</span>
              </div>
              <div className="hero-stat-cell">
                <span className="hero-stat-value tabular-nums">{currentFarmFields.length}</span>
                <span className="hero-stat-label">{bi("भूखंड", "Parcels")}</span>
              </div>
            </div>

            <div className="hero-action-pair">
              <button type="button" className="hero-btn-solid" onClick={() => setViewingMapFarm(farm)}>
                <Map size={15} />
                <span>{bi("खेत नक्शा", "View map")}</span>
              </button>
              <button type="button" className="hero-btn-outline" onClick={() => onNavigate("crops")}>
                <Plus size={15} />
                <span>{bi("फसल जोड़ें", "Plant crop")}</span>
              </button>
            </div>
          </section>

          <div className="page-toolbar">
            <SegmentedControl
              activeId={farmTab}
              onChange={(id) => setFarmTab(id as "overview" | "parcels" | "diary")}
              options={[
                { id: "overview", label: bi("सार", "Overview"), icon: <Sprout size={15} /> },
                { id: "parcels", label: bi("भूखंड", "Parcels"), icon: <Layers size={15} />, count: currentFarmFields.length },
                { id: "diary", label: bi("डायरी", "Diary"), icon: <BookOpen size={15} />, count: diaryRows.length },
              ]}
            />
            <button type="button" className="btn-quiet only-phone" onClick={openAddFarmModal}>
              <Plus size={14} />
              {bi("फार्म जोड़ें", "Add farm")}
            </button>
          </div>

          {farmTab === "overview" && (
            <>
              {(reminders.length > 0 || workItems.length > 0) && (
                <section className="section-card">
                  <div className="section-head">
                    <div>
                      <h3 className="section-title">{bi("आज के काम", "Today")}</h3>
                      <p className="section-sub">
                        {bi("सलाह और फसल की अवस्था से बने काम", "Jobs made from advice and crop stage")}
                      </p>
                    </div>
                  </div>

                  <div className="row-list">
                    {reminders.slice(0, 6).map((reminder) => {
                      const today = new Date().toISOString().slice(0, 10);
                      const overdue = String(reminder.dueOn) < today;
                      const crop = currentFarmCrops.find((c) => c.id === reminder.cropId);
                      return (
                        <div className="row-item" key={reminder.id}>
                          <div className="row-main">
                            <div className="row-title">{reminder.title}</div>
                            <div className={`row-meta ${overdue ? "is-overdue" : ""}`}>
                              {new Date(`${reminder.dueOn}T00:00:00`).toLocaleDateString()}
                              {overdue ? bi(" · देर हो गई", " · overdue") : ""}
                              {crop ? ` · ${localizeText(crop.name, language)}` : ""}
                            </div>
                          </div>
                          <div className="row-actions">
                            <button type="button" className="btn-quiet" onClick={() => void onCompleteReminder?.(reminder.id)}>
                              <CheckCircle2 size={13} />
                              {bi("हो गया", "Done")}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {workItems.map((item) => (
                      <div className="row-item" key={item.key}>
                        <div className="row-main">
                          <div className="row-title">{item.label}</div>
                          <div className="row-meta">{localizeText(item.crop.name, language)}</div>
                        </div>
                        <div className="row-actions">
                          <button type="button" className="btn-quiet" onClick={() => void markWorkDone(item)}>
                            <CheckCircle2 size={13} />
                            {bi("हो गया", "Done")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="section-card">
                <div className="section-head">
                  <div>
                    <h3 className="section-title">{bi("फसलें", "Crops")}</h3>
                    <p className="section-sub">
                      {bi(`इस फार्म में ${currentFarmCrops.length} फसल`, `${currentFarmCrops.length} crop${currentFarmCrops.length === 1 ? "" : "s"} on this farm`)}
                    </p>
                  </div>
                  <button type="button" className="btn-quiet" onClick={() => onNavigate("crops")}>
                    <Plus size={14} />
                    {bi("फसल जोड़ें", "Add crop")}
                  </button>
                </div>

                {currentFarmCrops.length === 0 ? (
                  <div className="empty-inline">
                    <strong>{bi("अभी कोई फसल दर्ज नहीं है", "No crop recorded yet")}</strong>
                    <p>
                      {bi(
                        "फसल जोड़ें ताकि अवस्था के हिसाब से सिंचाई और खाद की सलाह मिले।",
                        "Add a crop to get stage-wise irrigation and fertiliser advice."
                      )}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="area-bar-block">
                      <div className="area-bar-head">
                        <strong>
                          {bi(
                            `फसलों में बंटा रकबा: ${plantedArea.toFixed(2)}${farmAreaTotal ? ` / ${farmAreaTotal}` : ""} एकड़`,
                            `Area used by crops: ${plantedArea.toFixed(2)}${farmAreaTotal ? ` of ${farmAreaTotal}` : ""} acres`
                          )}
                        </strong>
                        {cropsWithoutArea > 0 && (
                          <span className="status-pill warn">
                            {bi(`${cropsWithoutArea} फसल का रकबा नहीं भरा`, `${cropsWithoutArea} crop${cropsWithoutArea === 1 ? "" : "s"} without area`)}
                          </span>
                        )}
                      </div>

                      {farmAreaTotal > 0 && (
                        <div className="area-bar-track">
                          {currentFarmCrops.map((c, i) => {
                            const share = farmAreaTotal > 0 ? Math.min(100, ((Number(c.areaAcres) || 0) / farmAreaTotal) * 100) : 0;
                            return share > 0 ? (
                              <span
                                key={c.id}
                                title={`${c.name}: ${c.areaAcres} acres`}
                                style={{ width: `${share}%`, background: AREA_COLORS[i % AREA_COLORS.length] }}
                              />
                            ) : null;
                          })}
                        </div>
                      )}

                      <div className="area-legend">
                        {currentFarmCrops.filter((c) => Number(c.areaAcres) > 0).map((c, i) => (
                          <span key={c.id}>
                            <span className="dot" style={{ background: AREA_COLORS[i % AREA_COLORS.length] }} />
                            {localizeText(c.name, language)} · {c.areaAcres} {bi("एकड़", "ac")}
                          </span>
                        ))}
                      </div>

                      {areaOver && (
                        <p className="row-meta is-overdue">
                          {bi(
                            "फसलों का रकबा फार्म से ज्यादा है। फसल पेज पर रकबा ठीक करें।",
                            "Crop areas add up to more than the farm size. Fix them on the Crops page."
                          )}
                        </p>
                      )}
                    </div>

                    <div className="row-list">
                      {currentFarmCrops.map((c) => (
                        <div
                          className="row-item"
                          key={c.id}
                          onClick={() => onNavigate("crops")}
                          style={{ cursor: "pointer" }}
                        >
                          <div className="row-main">
                            <div className="row-title">
                              {localizeText(c.name, language)}
                              {c.variety ? <span className="row-title-soft"> {localizeText(c.variety, language)}</span> : null}
                            </div>
                            <div className="row-meta">
                              {Number(c.areaAcres) > 0 ? `${c.areaAcres} ${bi("एकड़", "acres")}` : bi("रकबा दर्ज नहीं", "Area not set")}
                              {" · "}
                              {c.plantingDate
                                ? `${bi("बुवाई", "Sown")}: ${new Date(c.plantingDate).toLocaleDateString()}`
                                : bi("सक्रिय मौसम", "Active season")}
                            </div>
                          </div>
                          <div className="row-actions">
                            <span className="status-pill">{c.stage || bi("सक्रिय", "Active")}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>

              <div className="page-footer-link">
                <button type="button" className="btn-quiet danger" onClick={() => setDeleteConfirmFarm(farm)}>
                  <Trash2 size={14} />
                  {bi("फार्म हटाएं", "Delete farm")}
                </button>
              </div>
            </>
          )}

          {farmTab === "parcels" && (
            <section className="section-card">
              <div className="section-head">
                <div>
                  <h3 className="section-title">{bi("भूखंड", "Parcels")}</h3>
                  <p className="section-sub">
                    {bi("हर भूखंड का अपना रकबा, मिट्टी और सिंचाई", "Each parcel has its own area, soil and irrigation")}
                  </p>
                </div>
                <button type="button" className="btn-quiet" onClick={openAddParcel}>
                  <Plus size={14} />
                  {bi("भूखंड जोड़ें", "Add parcel")}
                </button>
              </div>

              {currentFarmFields.length === 0 ? (
                <p className="section-sub">
                  {bi("अभी कोई भूखंड नहीं है। फसल जोड़ने से पहले एक भूखंड बनाएं।", "No parcel yet. Add one before you plant a crop.")}
                </p>
              ) : (
                <div className="row-list">
                  {currentFarmFields.map((f) => (
                    <div className="row-item" key={f.id}>
                      <div className="row-main">
                        <div className="row-title">{localizeText(f.name, language)}</div>
                        <div className="row-meta">
                          {f.areaAcres ? `${f.areaAcres} ${bi("एकड़", "acres")}` : bi("रकबा दर्ज नहीं", "Area not set")}
                          {f.soilType ? ` · ${localizeText(f.soilType, language).split(" (")[0]}` : ""}
                          {f.irrigationType ? ` · ${localizeText(f.irrigationType, language).split(" (")[0]}` : ""}
                        </div>
                      </div>
                      <div className="row-actions">
                        <button type="button" className="btn-quiet" onClick={() => openParcelOnMap(f)} title={bi("नक्शे पर देखें", "See on the map")}>
                          <Map size={13} />
                          {bi("नक्शा", "Map")}
                        </button>
                        <button type="button" className="btn-quiet" onClick={() => openEditParcel(f)} title={bi("भूखंड सुधारें", "Edit parcel")}>
                          <Pencil size={13} />
                          {bi("सुधारें", "Edit")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {farmTab === "diary" && (
            <section className="section-card">
              <div className="section-head">
                <div>
                  <h3 className="section-title">{bi("भूखंड डायरी", "Parcel diary")}</h3>
                  <p className="section-sub">
                    {bi("हर काम तारीख के साथ — स्कैन, स्प्रे, सिंचाई, मृदा जांच", "Every job with its date — scans, spray, irrigation, soil tests")}
                  </p>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn-quiet" onClick={printFarmDocument}>
                    <Printer size={13} />
                    {bi("खेत दस्तावेज़", "Farm document")}
                  </button>
                  <button type="button" className="btn-quiet" onClick={() => void shareFarmDocument()}>
                    <Share2 size={13} />
                    {bi("साझा करें", "Share")}
                  </button>
                </div>
              </div>

              <label className="diary-filter">
                <span>{bi("भूखंड", "Parcel")}</span>
                <select value={diaryFieldId} onChange={(e) => setDiaryFieldId(e.target.value)} aria-label={bi("भूखंड चुनें", "Choose parcel")}>
                  <option value="">{bi("सभी भूखंड", "All parcels")}</option>
                  {currentFarmFields.map((f) => (
                    <option key={f.id} value={f.id}>{localizeText(f.name, language)}</option>
                  ))}
                </select>
              </label>

              {diaryRows.length === 0 ? (
                <p className="section-sub">
                  {bi("अभी कोई प्रविष्टि नहीं है। स्कैन या काम दर्ज होते ही यहां दिखेंगे।", "No entry yet. Scans and jobs appear here.")}
                </p>
              ) : (
                <div className="row-list">
                  {diaryRows.map((r, i) => (
                    <div className="row-item" key={`${r.date}-${r.kind}-${i}`}>
                      <div className="row-main">
                        <div className="row-title">
                          {r.fieldName ? <span className="row-title-soft">{r.fieldName} · </span> : null}
                          {r.text}
                        </div>
                        <div className="row-meta tabular-nums">{r.date}</div>
                      </div>
                      <div className="row-actions">
                        <span className="status-pill">{r.kind}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      ) : null}

      {farm && (
        <div className="farm-document-print" aria-hidden="true">
          <h1>{localizeText(farm.name, language)}</h1>
          <p>{formatLocationParts([farm.village, farm.district, farm.state], ", ", language)} · {farm.totalAreaAcres ?? "—"} {isHindi ? "एकड़" : "acres"}</p>

          <h2>{isHindi ? "भूखंड" : "Parcels"}</h2>
          <table>
            <thead><tr><th>{isHindi ? "नाम" : "Name"}</th><th>{isHindi ? "रकबा (एकड़)" : "Area (acres)"}</th><th>{isHindi ? "मिट्टी" : "Soil"}</th><th>{isHindi ? "सिंचाई" : "Irrigation"}</th></tr></thead>
            <tbody>
              {currentFarmFields.map((f) => (
                <tr key={f.id}>
                  <td>{localizeText(f.name, language)}</td>
                  <td>{f.areaAcres ?? "—"}</td>
                  <td>{f.soilType ? localizeText(f.soilType, language).split(" (")[0] : "—"}</td>
                  <td>{f.irrigationType ? localizeText(f.irrigationType, language).split(" (")[0] : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>{isHindi ? "फसलें" : "Crops"}</h2>
          {currentFarmCrops.length === 0 ? <p>—</p> : (
            <table>
              <thead><tr><th>{isHindi ? "फसल" : "Crop"}</th><th>{isHindi ? "रकबा" : "Area"}</th><th>{isHindi ? "अवस्था" : "Stage"}</th></tr></thead>
              <tbody>
                {currentFarmCrops.map((c) => (
                  <tr key={c.id}>
                    <td>{localizeText(c.name, language)}</td>
                    <td>{c.areaAcres ?? "—"}</td>
                    <td>{localizeText(String(c.stage || c.status || ""), language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>{isHindi ? "मृदा जांचें" : "Soil tests"}</h2>
          {soilTests.filter((t) => t.farmId === farm.id).length === 0 ? <p>—</p> : (
            <table>
              <thead><tr><th>{isHindi ? "तारीख" : "Date"}</th><th>pH</th><th>N</th><th>P</th><th>K</th></tr></thead>
              <tbody>
                {soilTests.filter((t) => t.farmId === farm.id).slice(0, 10).map((t) => (
                  <tr key={t.id}>
                    <td>{String(t.testedAt || t.createdAt || "").slice(0, 10)}</td>
                    <td>{t.ph ?? "—"}</td><td>{t.n ?? "—"}</td><td>{t.p ?? "—"}</td><td>{t.k ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>{isHindi ? "हाल के काम" : "Recent work"}</h2>
          {diaryRows.length === 0 ? <p>—</p> : (
            <ul>
              {diaryRows.slice(0, 12).map((r, i) => (
                <li key={`doc-${i}`}>{r.date} — {r.fieldName ? `${r.fieldName}: ` : ""}{r.text}</li>
              ))}
            </ul>
          )}
          <p style={{ fontSize: "11px" }}>{farmer?.name || ""} · {new Date().toISOString().slice(0, 10)}</p>
        </div>
      )}

      {parcelOpen && (
        <Modal title={parcelEditId ? (isHindi ? "भूखंड सुधारें" : "Edit parcel") : isHindi ? "नया भूखंड" : "New parcel"} onClose={() => (savingParcel ? null : setParcelOpen(false))}>
          <form className="form-grid" onSubmit={saveParcel}>
            <label>
              <span>{isHindi ? "भूखंड का नाम" : "Parcel name"} *</span>
              <input
                required
                value={parcelName}
                onChange={(e) => setParcelName(e.target.value)}
                placeholder={isHindi ? "उदा. उत्तर वाला खेत" : "e.g. North plot"}
              />
            </label>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <strong style={{ fontSize: '13px', color: '#1e293b' }}>
                  {isHindi ? 'नक्शे पर सीमा' : 'Boundary on the map'}
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#94a3b8' }}> · {isHindi ? 'वैकल्पिक' : 'optional'}</span>
                </strong>
                <button
                  type="button"
                  onClick={() => setShowParcelMap(!showParcelMap)}
                  aria-expanded={showParcelMap}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 4px', background: 'none', border: 'none', color: '#0f5132', fontSize: '12.5px', fontWeight: 650, cursor: 'pointer' }}
                >
                  {showParcelMap ? (isHindi ? 'छिपाएँ' : 'Hide') : isHindi ? 'नक्शा खोलें' : 'Open map'}
                  <ChevronDown size={14} style={{ transform: showParcelMap ? 'rotate(180deg)' : 'none', transitionProperty: 'transform', transitionDuration: 'var(--duration-fade, 180ms)' }} />
                </button>
              </div>

              {!showParcelMap && (
                <>
                  <label>
                    <span>{isHindi ? "रकबा (एकड़)" : "Area (acres)"} *</span>
                    <input
                      required={!parcelHasMap}
                      type="number"
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      value={parcelHasMap ? "" : parcelArea}
                      disabled={parcelHasMap}
                      onChange={(e) => setParcelArea(e.target.value)}
                      placeholder={parcelHasMap ? `${parcelMapped.areaAcres} ${isHindi ? 'एकड़ (नक्शे से)' : 'acres (mapped)'}` : undefined}
                    />
                  </label>
                  <small style={{ color: '#64748b', fontSize: '11.5px', display: 'block', marginTop: '4px' }}>
                    {isHindi ? 'नक्शा खोलकर सीमा खींचें तो रकबा वहीं से आएगा। दोनों में से एक काफी है।' : 'Open the map and draw the boundary, and the area comes from there. Either one is enough.'}
                  </small>
                </>
              )}

              {showParcelMap && (
                <>
                  <small style={{ color: '#64748b', fontSize: '11.5px', display: 'block', marginBottom: '6px' }}>
                    {isHindi ? 'फार्म की सीमा के अंदर इस भूखंड के कोने टैप करें। मापा रकबा ही सहेजा जाएगा।' : 'Tap this parcel corners inside the farm boundary. The mapped area is what gets saved.'}
                  </small>
                  <div style={{ display: 'flex', gap: '4px', marginBottom: '6px' }} role="group" aria-label={isHindi ? 'नक्शा परत' : 'Map layer'}>
                    {(['satellite', 'map', 'ndvi'] as const).map((mode) => (
                      <button key={mode} type="button" aria-pressed={parcelMapLayer === mode} onClick={() => setParcelMapLayer(mode)} style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', background: parcelMapLayer === mode ? '#0f5132' : '#fff', color: parcelMapLayer === mode ? '#fff' : '#334155', fontSize: '12px', fontWeight: 650, cursor: 'pointer' }}>
                        {mode === 'satellite' ? (isHindi ? 'सैटेलाइट' : 'Satellite') : mode === 'map' ? (isHindi ? 'रोड' : 'Road') : 'NDVI'}
                      </button>
                    ))}
                  </div>
                  <BoundaryDrawer center={parcelCenter} points={parcelPolygon} onChange={setParcelPolygon} outerBoundary={farm?.boundary && farm.boundary.length >= 3 ? (farm.boundary as LatLon[]) : null} siblings={parcelSiblings} mapLayer={parcelMapLayer} height={260} language={language} largeHandles />
                </>
              )}

              {!showParcelMap && parcelHasMap && (
                <p style={{ fontSize: '12px', color: '#047857', fontWeight: 700, margin: '4px 0 0' }}>{isHindi ? 'सीमा खींची गई:' : 'Boundary drawn:'} {parcelMapped.areaAcres} {isHindi ? 'एकड़' : 'acres'} · {parcelPolygon.length} {isHindi ? 'कोने' : 'corners'}</p>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setMoreOpen2(!moreOpen2)}
                aria-expanded={moreOpen2}
                style={{ background: 'none', border: 'none', padding: '4px 0', color: '#0f5132', fontSize: '13px', fontWeight: 650, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                {isHindi ? 'और विवरण' : 'More details'}
                <ChevronDown size={15} style={{ transform: moreOpen2 ? 'rotate(180deg)' : 'none', transitionProperty: 'transform', transitionDuration: 'var(--duration-fade, 180ms)' }} />
              </button>
              {moreOpen2 && (
                <div className="form-two-col">
                  <label>
                    <span>{isHindi ? "मिट्टी" : "Soil"}</span>
                    <select value={parcelSoil} onChange={(e) => setParcelSoil(e.target.value)}>
                      <option value="">{isHindi ? "चुना नहीं गया" : "Not selected"}</option>
                      {SOIL_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>{isHindi ? "सिंचाई" : "Irrigation"}</span>
                    <select value={parcelIrrigation} onChange={(e) => setParcelIrrigation(e.target.value)}>
                      <option value="">{isHindi ? "चुना नहीं गया" : "Not selected"}</option>
                      {IRRIGATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>

            <Button variant="primary" fullWidth type="submit" icon={<Plus size={15} />} loading={savingParcel}>
              {isHindi ? "भूखंड सहेजें" : "Save parcel"}
            </Button>
          </form>
        </Modal>
      )}

      {addFarmOpen && (
        <Modal title={isHindi ? "नया फार्म पंजीकृत करें" : "Register New Farm"} onClose={() => setAddFarmOpen(false)}>
          <FarmFormFields language={language} farmer={farmer} t={t as unknown as Record<string, string>} onClose={() => setAddFarmOpen(false)} onSuccess={handleFarmFormSuccess} />
        </Modal>
      )}

      {deleteConfirmFarm && (
        <Modal title={isHindi ? "फार्म हटाएं?" : "Delete Farm?"} onClose={() => setDeleteConfirmFarm(null)}>
          <div style={{ padding: "8px 0" }}>
            <p style={{ color: "#334155", fontSize: "14px", lineHeight: "1.5", margin: "0 0 16px" }}>
              {isHindi
                ? `क्या आप निश्चित रूप से '${deleteConfirmFarm.name}' को हटाना चाहते हैं? इसके अंतर्गत आने वाले सभी फसल रिकॉर्ड भी हटा दिए जाएंगे।`
                : `Are you sure you want to delete '${deleteConfirmFarm.name}'? All crop records linked to this farm will be permanently deleted.`}
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <Button variant="outline" size="sm" onClick={() => setDeleteConfirmFarm(null)} disabled={isDeleting}>
                {isHindi ? "रद्द करें" : "Cancel"}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleDeleteFarm}
                loading={isDeleting}
                loadingText={isHindi ? "हटाया जा रहा है..." : "Deleting..."}
                icon={<Trash2 size={14} />}
              >
                {isHindi ? "हाँ, फार्म हटाएं" : "Delete Farm"}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {viewingMapFarm && (
        <FarmMapModal farm={viewingMapFarm} onClose={() => { setViewingMapFarm(null); setMapTarget(null); }} language={language} onRefresh={onRefresh} initialFieldId={mapTarget?.fieldId} />
      )}
    </div>
  );
}

export default FarmPage;
