import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import {
  MapPin,
  Map,
  Satellite,
  Sprout,
  Edit3,
  X,
  Download,
  Target,
  RotateCcw,
  Trash2,
  Save,
  Lightbulb,
  Droplets,
  Package,
  CheckCircle,
  ExternalLink,
} from 'lucide-react';
import { api, type Farm, type Field, type Crop } from '../api';
import { DISTRICT_COORDINATES } from '../constants/districtCoordinates';
import { calculateNDVIAndYield } from './NDVIYieldForecaster';
import {
  calculateGeodesicPolygonAreaAcres,
  polygonCentroidGeo,
  polygonOutsideGeo,
  polygonSelfCrossGeo,
  polygonsOverlapGeo,
  type LatLon,
} from '../utils/geodesy';
import { formatLocationParts, localizeText } from '../utils/format';
import {
  NDVI_LEGEND_ITEMS,
  SOIL_LEGEND_ITEMS,
  buildFarmPopupHtml,
  createFarmPinIcon,
  createMapTileLayer,
  exportFieldsGeoJson,
  renderFieldPolygons,
  type MapLayerMode,
} from './farmMapHelpers';

interface FarmMapModalProps {
  farm: Farm;
  onClose: () => void;
  language?: string;
  onRefresh?: () => Promise<void>;
  /** Parcel to open directly in edit mode (from the parcel list "Map" button). */
  initialFieldId?: string;
}

const drawToolButtonStyle = (disabled: boolean) => ({
  padding: '4px 8px',
  borderRadius: '6px',
  border: '1px solid #d97706',
  background: 'var(--color-bg-surface)',
  color: 'var(--color-warning-text)',
  fontSize: '11px',
  fontWeight: 700,
  cursor: disabled ? 'not-allowed' : 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '3px',
});

export default function FarmMapModal({ farm, onClose, language = 'en', onRefresh, initialFieldId }: FarmMapModalProps) {
  const isHindi = language === 'hi';
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const polygonsGroupRef = useRef<L.FeatureGroup | null>(null);
  const drawLayerRef = useRef<L.FeatureGroup | null>(null);

  const [mapLayer, setMapLayer] = useState<MapLayerMode>('satellite');
  const [fields, setFields] = useState<Field[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);

  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [targetFieldId, setTargetFieldId] = useState<string>('');
  const [selectedFieldForNdvi, setSelectedFieldForNdvi] = useState<string>('');
  const [drawnPoints, setDrawnPoints] = useState<[number, number][]>([]);
  const [savingBoundary, setSavingBoundary] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const distCoords = DISTRICT_COORDINATES[(farm.district || '').toLowerCase().trim()];
  const farmLat = farm.latitude || distCoords?.lat || 23.3441;
  const farmLon = farm.longitude || distCoords?.lon || 85.3096;

  const activeField = fields.find((f) => f.id === (selectedFieldForNdvi || targetFieldId)) || fields[0];
  const activeCropForField = crops.find((c) => c.fieldId === activeField?.id);
  const activeNdviAnalysis = useMemo(
    () =>
      calculateNDVIAndYield({
        cropName: activeCropForField?.name,
        variety: activeCropForField?.variety,
        stage: activeCropForField?.stage,
        areaAcres: activeField?.areaAcres || farm.totalAreaAcres || 1.5,
        soilType: activeField?.soilType,
        irrigationType: activeField?.irrigationType,
        parcelIndex: 0,
      }),
    [activeField, activeCropForField, farm.totalAreaAcres]
  );

  const liveStats = useMemo(() => calculateGeodesicPolygonAreaAcres(drawnPoints), [drawnPoints]);

  // Load fields and crops for this farm
  useEffect(() => {
    let active = true;
    Promise.all([
      api.fields.list(farm.id).catch(() => ({ fields: [] })),
      api.crops.list().catch(() => ({ crops: [] })),
    ]).then(([fRes, cRes]) => {
      if (!active) return;
      const loadedFields = fRes.fields || [];
      setFields(loadedFields);
      if (loadedFields.length > 0 && !targetFieldId) {
        const startId = initialFieldId && loadedFields.some((f) => f.id === initialFieldId)
          ? initialFieldId
          : loadedFields[0].id;
        setTargetFieldId(startId);
        if (initialFieldId) {
          const target = loadedFields.find((f) => f.id === startId);
          setDrawnPoints(target?.polygon && target.polygon.length >= 3 ? (target.polygon as LatLon[]) : []);
          setIsDrawingMode(true);
        }
      }
      setCrops(cRes.crops || []);
    });
    return () => {
      active = false;
    };
  }, [farm.id]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [farmLat, farmLon],
      zoom: 16,
      zoomControl: true,
      attributionControl: false,
    });

    tileLayerRef.current = createMapTileLayer(mapLayer).addTo(map);
    polygonsGroupRef.current = L.featureGroup().addTo(map);
    drawLayerRef.current = L.featureGroup().addTo(map);

    L.marker([farmLat, farmLon], { icon: createFarmPinIcon() })
      .bindPopup(buildFarmPopupHtml(farm, language))
      .addTo(map);

    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Tile Layer on toggle
  useEffect(() => {
    if (!tileLayerRef.current || !mapInstanceRef.current) return;
    mapInstanceRef.current.removeLayer(tileLayerRef.current);
    tileLayerRef.current = createMapTileLayer(mapLayer).addTo(mapInstanceRef.current);
  }, [mapLayer]);

  // Render Saved Field Polygons
  useEffect(() => {
    if (!polygonsGroupRef.current || !mapInstanceRef.current) return;
    renderFieldPolygons({
      group: polygonsGroupRef.current,
      fields,
      crops,
      farmLat,
      farmLon,
      mapLayer,
      language,
    });
  }, [fields, crops, farmLat, farmLon, mapLayer, language]);

  // Click Handler on map when in Drawing Mode
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const handleMapClick = (e: L.LeafletMouseEvent) => {
      if (!isDrawingMode) return;
      setDrawnPoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
    };
  }, [isDrawingMode]);

  // Render drawn boundary live on drawLayer. Corners are draggable so the
  // farmer can fix a misplaced tap instead of undoing and re-tapping.
  useEffect(() => {
    const layer = drawLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    drawnPoints.forEach(([lat, lon], index) => {
      const marker = L.marker([lat, lon], {
        draggable: true,
        icon: L.divIcon({
          className: 'boundary-vertex',
          html: `<div style="width:26px;height:26px;background:#dc2626;color:#fff;border:2px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:translate(-50%,-50%);cursor:grab;">${index + 1}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(layer);
      marker.on('drag', (event: L.LeafletEvent) => {
        const ll = (event.target as L.Marker<unknown>).getLatLng();
        setDrawnPoints((prev) => prev.map((pt, i) => (i === index ? ([ll.lat, ll.lng] as LatLon) : pt)));
      });
    });
    if (drawnPoints.length >= 3) {
      L.polygon(drawnPoints, { color: '#b91c1c', weight: 2.5, fillColor: '#f87171', fillOpacity: 0.35 }).addTo(layer);
    } else if (drawnPoints.length === 2) {
      L.polyline(drawnPoints, { color: '#b91c1c', weight: 2.5 }).addTo(layer);
    }
  }, [drawnPoints]);

  const loadTargetPolygon = (fieldId: string) => {
    const target = fields.find((f) => f.id === fieldId);
    setDrawnPoints(target?.polygon && target.polygon.length >= 3 ? target.polygon : []);
  };

  const handleStartDrawing = () => {
    setIsDrawingMode(true);
    setSaveSuccess(null);
    loadTargetPolygon(targetFieldId);
  };

  const handleSaveBoundary = async () => {
    if (!targetFieldId || drawnPoints.length < 3) return;
    setSavingBoundary(true);
    setSaveSuccess(null);

    try {
      const centroid = polygonCentroidGeo(drawnPoints);
      const updatedField = await api.fields.update(targetFieldId, {
        polygon: drawnPoints,
        perimeterMeters: liveStats.perimeterMeters,
        latitude: centroid[0],
        longitude: centroid[1],
      });

      setFields((prev) => prev.map((f) => (f.id === targetFieldId ? { ...f, ...updatedField } : f)));
      setSaveSuccess(isHindi ? 'खेत सीमा सफलतापूर्वक सहेजी गई!' : 'Field boundary saved successfully!');
      setIsDrawingMode(false);
      if (onRefresh) void onRefresh();
    } catch (err) {
      console.error('[FarmMapModal] Failed to save boundary:', err);
      const message = err instanceof Error && err.message ? err.message : null;
      alert(message || (isHindi ? 'सीमा सहेजने में त्रुटि आई।' : 'Failed to save field boundary. Please try again.'));
    } finally {
      setSavingBoundary(false);
    }
  };

  const layerOptions: { id: MapLayerMode; icon: ReactNode; label: string; activeBg?: string }[] = [
    { id: 'satellite', icon: <Satellite size={13} />, label: isHindi ? 'सैटेलाइट' : 'Satellite' },
    { id: 'map', icon: <Map size={13} />, label: isHindi ? 'रोड मैप' : 'Road Map' },
    { id: 'ndvi', icon: <Sprout size={13} />, label: isHindi ? 'NDVI सूचकांक व उपज' : 'NDVI & Yield', activeBg: '#059669' },
  ];

  const legendItems = mapLayer === 'ndvi' ? NDVI_LEGEND_ITEMS : SOIL_LEGEND_ITEMS;
  const totalAcresDisplay =
    farm.totalAreaAcres || fields.reduce((acc, f) => acc + (f.areaAcres || 0), 0) || 5.0;
  const parcelAcres = Math.round(fields.reduce((acc, f) => acc + Number(f.areaAcres || 0), 0) * 100) / 100;
  const parcelMismatch = Boolean(farm.totalAreaAcres) && Math.abs(parcelAcres - Number(farm.totalAreaAcres)) > 0.01;

  const modalTree = (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        style={{ maxHeight: '92vh' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header" style={{ padding: '14px 18px', background: 'var(--color-bg-surface)', borderBottom: '1px solid var(--card-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Map size={24} color="#059669" />
            <div>
              <h2 style={{ fontSize: '16px', margin: 0, color: 'var(--color-text-primary)', fontWeight: 700 }}>
                {localizeText(farm.name, language)} — {isHindi ? 'सैटेलाइट भू-सीमा' : 'Farm Boundary'}
              </h2>
              <small style={{ color: 'var(--color-text-muted)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MapPin size={12} color="var(--color-text-muted)" />{' '}
                {formatLocationParts([farm.village, farm.district, farm.state], ' · ', language) || 'Location not set'} ·{' '}
                {farm.totalAreaAcres
                  ? `${farm.totalAreaAcres} ${isHindi ? 'एकड़' : 'Acres'}`
                  : isHindi
                    ? 'कृषि भूमि'
                    : 'Farmland'}
              </small>
            </div>
          </div>
          <button
            className="close-btn border-0 bg-transparent text-muted cursor-pointer d-flex align-items-center justify-content-center p-1 rounded-2"
            onClick={onClose}
            type="button"
            title="Close"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Toolbar: Map Layer Switcher, Draw Mode, Export */}
        <div style={{ padding: '10px 18px', background: 'var(--color-bg-subtle)', borderBottom: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', background: 'var(--color-bg-muted)', padding: '2px', borderRadius: '8px', gap: '2px' }}>
            {layerOptions.map(({ id, icon, label, activeBg }) => {
              const active = mapLayer === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMapLayer(id)}
                  style={{
                    padding: '4px 10px',
                    fontSize: '11.5px',
                    fontWeight: 650,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: active ? activeBg || 'var(--color-bg-surface)' : 'transparent',
                    color: active ? (activeBg ? 'var(--color-bg-surface)' : '#0f172a') : 'var(--color-text-muted)',
                    boxShadow: active ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  {icon} {label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {!isDrawingMode ? (
              <button
                type="button"
                onClick={handleStartDrawing}
                disabled={fields.length === 0}
                style={{
                  padding: '5px 12px',
                  borderRadius: '8px',
                  border: '1px solid #059669',
                  background: '#ecfdf5',
                  color: 'var(--green-900)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: fields.length === 0 ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Edit3 size={13} /> {isHindi ? 'खेत सीमा बनाएं / संपादित करें' : 'Draw / Edit Field Boundary'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsDrawingMode(false);
                  setDrawnPoints([]);
                }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--color-border-strong)',
                  background: 'var(--color-bg-surface)',
                  color: '#475569',
                  fontSize: '12px',
                  fontWeight: 650,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <X size={13} /> {isHindi ? 'ड्राइंग रद्द करें' : 'Cancel Drawing'}
              </button>
            )}

            <button
              type="button"
              onClick={() => exportFieldsGeoJson(farm, fields, farmLat, farmLon)}
              disabled={fields.length === 0}
              style={{
                padding: '5px 10px',
                borderRadius: '8px',
                border: '1px solid var(--color-border-strong)',
                background: 'var(--color-bg-surface)',
                color: '#334155',
                fontSize: '11.5px',
                fontWeight: 650,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
              title="Download RFC 7946 GeoJSON"
            >
              <Download size={13} /> {isHindi ? 'GeoJSON' : 'Export GeoJSON'}
            </button>
          </div>
        </div>

        {/* Drawing Mode Active Instructions & Live Geodesy Bar */}
        {isDrawingMode && (
          <div style={{ background: '#fffbeb', padding: '10px 18px', borderBottom: '1px solid var(--color-warning-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--color-warning-text)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Target size={13} /> {isHindi ? 'फार्म भू-भाग:' : 'Farm Parcel:'}
                </span>
                <select
                  value={targetFieldId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTargetFieldId(id);
                    loadTargetPolygon(id);
                  }}
                  style={{ height: '30px', padding: '0 8px', borderRadius: '6px', border: '1px solid #d97706', fontSize: '12px', background: 'var(--color-bg-surface)', color: 'var(--color-warning-text)', fontWeight: 700 }}
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {localizeText(f.name, language)} ({f.areaAcres || farm.totalAreaAcres || 1.0} Ac)
                    </option>
                  ))}
                </select>
                <small style={{ color: '#b45309', fontSize: '11px' }}>
                  ({isHindi ? 'नक्शे पर टैप कर कोने जोड़ें, नंबर वाला कोना खींचकर ठीक करें' : 'Tap the map to add corners. Drag a numbered corner to fix it'})
                </small>
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setDrawnPoints((prev) => prev.slice(0, -1))}
                  disabled={drawnPoints.length === 0}
                  style={drawToolButtonStyle(drawnPoints.length === 0)}
                >
                  <RotateCcw size={11} /> {isHindi ? 'पूर्ववत' : 'Undo'}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawnPoints([])}
                  disabled={drawnPoints.length === 0}
                  style={drawToolButtonStyle(drawnPoints.length === 0)}
                >
                  <Trash2 size={11} /> {isHindi ? 'साफ़ करें' : 'Clear'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveBoundary}
                  disabled={drawnPoints.length < 3 || savingBoundary}
                  style={{
                    padding: '4px 12px',
                    borderRadius: '6px',
                    border: 'none',
                    background: drawnPoints.length >= 3 ? '#059669' : 'var(--color-border-strong)',
                    color: 'var(--color-bg-surface)',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    cursor: drawnPoints.length >= 3 && !savingBoundary ? 'pointer' : 'not-allowed',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Save size={12} />{' '}
                  {savingBoundary ? (isHindi ? 'सहेजा जा रहा है...' : 'Saving...') : isHindi ? 'सीमा सहेजें' : 'Save Boundary'}
                </button>
              </div>
            </div>

            {(() => {
              const crosses = polygonSelfCrossGeo(drawnPoints);
              const farmBoundary = farm.boundary && farm.boundary.length >= 3 ? (farm.boundary as LatLon[]) : null;
              const outside = farmBoundary && drawnPoints.length >= 3 ? polygonOutsideGeo(drawnPoints, farmBoundary) : false;
              const siblingRings = fields.filter((f) => f.id !== targetFieldId && f.polygon && f.polygon.length >= 3).map((f) => f.polygon as LatLon[]);
              const overlaps = drawnPoints.length >= 3 && siblingRings.some((ring) => polygonsOverlapGeo(drawnPoints, ring));
              if (!crosses && !outside && !overlaps) return null;
              return (
                <div style={{ marginTop: '8px', fontSize: '12px', fontWeight: 700, color: '#b91c1c', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {crosses && <span>{isHindi ? 'सीमा अपने आप को काटती है। आख़िरी कोना हटाएँ या खींचकर ठीक करें।' : 'The boundary crosses itself. Remove the last corner or drag it to fix.'}</span>}
                  {outside && <span>{isHindi ? 'यह सीमा फार्म की सीमा से बाहर जाती है। कोनों को फार्म के अंदर खींचें।' : 'This boundary goes outside the farm boundary. Drag the corners inside the farm line.'}</span>}
                  {overlaps && <span>{isHindi ? 'यह भूखंड दूसरे भूखंड की ज़मीन लेता है। किनारों को मिलाएँ, ज़मीन न बाँटें।' : 'This parcel takes land from another parcel. Edges may touch, land may not be shared.'}</span>}
                </div>
              );
            })()}
            {drawnPoints.length >= 3 && (
              <div style={{ marginTop: '8px', display: 'flex', gap: '14px', fontSize: '12px', color: 'var(--color-warning-text)', fontWeight: 700 }}>
                <span>
                  <strong>{isHindi ? 'गणना किया गया रकबा:' : 'Calculated Area:'}</strong>{' '}
                  <span style={{ color: '#047857' }}>{liveStats.areaAcres} Acres</span> ({liveStats.areaSqM} m²)
                </span>
                <span>
                  <strong>{isHindi ? 'परिधि (Perimeter):' : 'Perimeter:'}</strong>{' '}
                  <span style={{ color: '#047857' }}>{liveStats.perimeterMeters} m</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                  <MapPin size={12} /> {drawnPoints.length} {isHindi ? 'कोने (Vertices)' : 'Vertices'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Success Alert */}
        {saveSuccess && (
          <div style={{ background: '#ecfdf5', color: 'var(--green-900)', padding: '8px 18px', fontSize: '12px', fontWeight: 700, borderBottom: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle size={14} />
            <span>{saveSuccess}</span>
          </div>
        )}

        {/* Leaflet Map Body */}
        <div style={{ position: 'relative', height: '360px', width: '100%', background: '#0f172a' }}>
          <div
            ref={mapContainerRef}
            style={{
              height: '100%',
              width: '100%',
              cursor: isDrawingMode ? 'crosshair' : 'grab',
            }}
          />

          {/* Map Overlay Legend */}
          <div
            style={{
              position: 'absolute',
              bottom: '12px',
              right: '12px',
              background: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(4px)',
              border: '1px solid var(--color-border-strong)',
              borderRadius: '8px',
              padding: '6px 10px',
              fontSize: '10.5px',
              color: '#334155',
              zIndex: 1000,
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
              boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
            }}
          >
            <strong style={{ fontSize: '10.5px', color: mapLayer === 'ndvi' ? 'var(--green-900)' : '#0f172a' }}>
              {mapLayer === 'ndvi' ? 'NDVI Spectral Scale' : 'Soil Zone Legend'}
            </strong>
            {legendItems.map((item) => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: item.color, borderRadius: '2px', display: 'inline-block' }} />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Satellite NDVI & Crop Yield Intelligence Panel */}
        {mapLayer === 'ndvi' && (
          <div style={{ background: '#f0fdf4', padding: '12px 18px', borderTop: '1px solid var(--color-primary-100)', borderBottom: '1px solid var(--color-primary-100)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--green-900)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Satellite size={14} /> {isHindi ? 'उपग्रह फसल स्वास्थ्य एवं उपज पूर्वानुमान' : 'Satellite Crop Health & Yield Forecast'}
                </span>
                <span style={{ fontSize: '10px', background: 'var(--color-primary-50)', color: 'var(--color-primary-700)', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                  Farm benchmark
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                <span>{isHindi ? 'पार्सल चुनें:' : 'Select Parcel:'}</span>
                <select
                  value={selectedFieldForNdvi || activeField?.id}
                  onChange={(e) => setSelectedFieldForNdvi(e.target.value)}
                  style={{ height: '24px', padding: '0 6px', borderRadius: '4px', border: '1px solid #86efac', fontSize: '11px', background: 'var(--color-bg-surface)', color: 'var(--green-900)', fontWeight: 700 }}
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.areaAcres || farm.totalAreaAcres || 1.5} Ac)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 3 Metric Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              {[
                {
                  key: 'ndvi',
                  title: isHindi ? 'वनस्पति घनत्व (NDVI)' : 'Canopy Vigor (NDVI)',
                  badgeBg: '#ecfdf5',
                  badgeColor: activeNdviAnalysis.color,
                  badgeText: isHindi ? activeNdviAnalysis.statusHi : activeNdviAnalysis.statusEn,
                  valueColor: activeNdviAnalysis.color,
                  valueContent: (
                    <>
                      {activeNdviAnalysis.ndvi}{' '}
                      <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 500 }}>/ 1.00</span>
                    </>
                  ),
                  footerContent: (
                    <>
                      <Droplets size={12} /> {isHindi ? activeNdviAnalysis.waterStatusHi : activeNdviAnalysis.waterStatusEn}
                    </>
                  ),
                },
                {
                  key: 'yield',
                  title: isHindi ? 'अनुमानित कुल उपज' : 'Projected Harvest Yield',
                  badgeBg: activeNdviAnalysis.yield.variancePct >= 0 ? '#ecfdf5' : '#fffbeb',
                  badgeColor: activeNdviAnalysis.yield.variancePct >= 0 ? '#047857' : '#b45309',
                  badgeText: `${activeNdviAnalysis.yield.variancePct >= 0 ? '+' : ''}${activeNdviAnalysis.yield.variancePct}% vs avg`,
                  valueColor: '#0f172a',
                  valueContent: (
                    <>
                      {activeNdviAnalysis.yield.totalProductionQtl}{' '}
                      <span style={{ fontSize: '12px', color: '#047857', fontWeight: 700 }}>
                        {isHindi ? 'कुंतल' : 'Quintals'}
                      </span>
                    </>
                  ),
                  footerContent: (
                    <>
                      <Package size={12} /> {activeNdviAnalysis.yield.totalBags50kg}{' '}
                      {isHindi ? 'बोरी (50 किग्रा)' : 'Bags (50kg)'} · ~
                      {activeNdviAnalysis.yield.harvestTimelineDays}{' '}
                      {isHindi ? 'दिन में कटाई' : 'days to harvest'}
                    </>
                  ),
                },
                {
                  key: 'msp',
                  title: isHindi ? 'न्यूनतम समर्थन मूल्य (MSP) मूल्य' : 'Estimated Value at MSP',
                  badgeBg: '#eff6ff',
                  badgeColor: '#1d4ed8',
                  badgeText: `₹${activeNdviAnalysis.yield.mspPerQtl}/qtl`,
                  valueColor: '#047857',
                  valueContent: `₹${activeNdviAnalysis.yield.estimatedGrossRevenue.toLocaleString('en-IN')}`,
                  footerContent: (
                    <>
                      <Sprout size={12} /> {activeCropForField ? activeCropForField.name : 'Crop'} ·{' '}
                      {activeField?.areaAcres || farm.totalAreaAcres || 1.5} {isHindi ? 'एकड़' : 'Acres'}
                    </>
                  ),
                },
              ].map((card) => (
                <div
                  key={card.key}
                  style={{ background: 'var(--color-bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--color-primary-100)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontWeight: 650 }}>{card.title}</span>
                    <span style={{ fontSize: '10px', padding: '1px 5px', borderRadius: '4px', background: card.badgeBg, color: card.badgeColor, fontWeight: 800 }}>
                      {card.badgeText}
                    </span>
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: card.valueColor, marginTop: '4px' }}>
                    {card.valueContent}
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--color-text-muted)', marginTop: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {card.footerContent}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: '8px', padding: '7px 10px', borderRadius: '6px', background: '#ecfdf5', border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--green-900)' }}>
              <Lightbulb size={14} color="#059669" />
              <span>
                <strong>{isHindi ? 'सस्य वैज्ञानिक परामर्श:' : 'Agronomic Action:'}</strong>{' '}
                {isHindi ? activeNdviAnalysis.yield.actionAdvisoryHi : activeNdviAnalysis.yield.actionAdvisoryEn}
              </span>
            </div>
          </div>
        )}

        {/* Footer Details & Fields Summary */}
        <div style={{ padding: '12px 18px', background: 'var(--color-bg-surface)', borderTop: '1px solid var(--card-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>GPS Center: </span>
            <strong style={{ fontSize: '12.5px', color: '#0f172a' }}>
              {farmLat.toFixed(5)}° N, {farmLon.toFixed(5)}° E
            </strong>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', color: 'var(--green-900)', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: '6px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Sprout size={12} /> {totalAcresDisplay} {isHindi ? 'एकड़ कुल रकबा' : 'Acres Total Farm Area'}
            </span>
            <span
              title={
                parcelMismatch
                  ? isHindi
                    ? 'भूखंडों का कुल रकबा फार्म के कुल रकबे से मेल नहीं खाता'
                    : 'Parcel areas do not add up to the farm total'
                  : undefined
              }
              style={{
                fontSize: '12px',
                fontWeight: 650,
                color: parcelMismatch ? '#b45309' : 'var(--color-text-muted)',
                background: parcelMismatch ? '#fffbeb' : 'transparent',
                border: parcelMismatch ? '1px solid var(--color-warning-border)' : '1px solid transparent',
                padding: '3px 8px',
                borderRadius: '6px',
              }}
            >
              {isHindi
                ? `भूखंड: ${parcelAcres} / ${totalAcresDisplay} एकड़`
                : `Parcels: ${parcelAcres} of ${totalAcresDisplay} Acres`}
            </span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${farmLat},${farmLon}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: '12px', color: '#2563eb', textDecoration: 'none', fontWeight: 650, display: 'flex', alignItems: 'center', gap: '3px' }}
            >
              <span>{isHindi ? 'गूगल मैप्स' : 'Google Maps'}</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalTree, document.body) : modalTree;
}
