import L from 'leaflet';
import type { Farm, Field, Crop } from '../api';
import { calculateNDVIAndYield } from './NDVIYieldForecaster';
import { getSoilColor } from '../utils/geodesy';
import { formatLocationParts, localizeText } from '../utils/format';

export type MapLayerMode = 'satellite' | 'map' | 'ndvi';

export interface LegendEntry {
  color: string;
  label: string;
}

export const NDVI_LEGEND_ITEMS: LegendEntry[] = [
  { color: '#047857', label: '> 0.75 (Vigorous Canopy)' },
  { color: '#10b981', label: '0.60 - 0.75 (Healthy)' },
  { color: '#84cc16', label: '0.45 - 0.60 (Moderate)' },
  { color: '#f59e0b', label: '0.30 - 0.45 (Moisture Stress)' },
  { color: '#ef4444', label: '< 0.30 (Critical Deficit)' },
];

export const SOIL_LEGEND_ITEMS: LegendEntry[] = [
  { color: '#10b981', label: 'Alluvial / Loam' },
  { color: '#d97706', label: 'Clay / Black Soil' },
  { color: '#ea580c', label: 'Sandy / Red Soil' },
];

/**
 * Escapes HTML special characters before interpolating user/domain data into Leaflet HTML popups.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Creates the Leaflet tile layer matching the active map view (Satellite, Road Map, or NDVI base).
 */
export function createMapTileLayer(mapLayer: MapLayerMode): L.TileLayer {
  const tileUrl =
    mapLayer === 'map'
      ? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  return L.tileLayer(tileUrl, { maxZoom: 19 });
}

/**
 * Creates the emerald pin icon used for the farm center marker.
 */
export function createFarmPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'farm-view-pin',
    html: `
      <div style="position: relative; width: 36px; height: 36px;">
        <div style="
          position: absolute;
          top: 0; left: 0;
          width: 36px; height: 36px;
          border-radius: 50% 50% 50% 0;
          background: linear-gradient(135deg, #10b981 0%, #047857 100%);
          transform: rotate(-45deg);
          border: 2px solid #ffffff;
          box-shadow: 0 4px 12px rgba(6, 95, 70, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <span style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center;">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg>
          </span>
        </div>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
  });
}

/**
 * Builds an XSS-safe HTML popup for the farm center marker.
 */
export function buildFarmPopupHtml(farm: Farm, language: string): string {
  const locationText = formatLocationParts([farm.village, farm.district, farm.state], ', ', language);
  const areaLine = farm.totalAreaAcres
    ? `<span style="font-weight: 700; color: var(--color-primary-700); font-size: 11px;">${escapeHtml(farm.totalAreaAcres)} Acres Total</span>`
    : '';

  return `
    <div style="font-family: inherit; font-size: 12px; text-align: center; padding: 4px; max-width: 210px;">
      <strong style="color: var(--color-primary-800); font-size: 13px;">${escapeHtml(localizeText(farm.name, language))}</strong>
      <div style="color: var(--color-text-muted); font-size: 11px; margin-top: 2px;">
        ${escapeHtml(locationText)}
      </div>
      ${areaLine}
    </div>
  `;
}

function createCentroidBadgeIcon(
  field: Field,
  mapLayer: MapLayerMode,
  ndviInfo: ReturnType<typeof calculateNDVIAndYield>,
  soilStroke: string,
  language: string
): L.DivIcon {
  const isHindi = language === 'hi';
  const html =
    mapLayer === 'ndvi'
      ? `
        <div style="
          background: var(--color-bg-surface);
          border: 2px solid ${escapeHtml(ndviInfo.color)};
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 11px;
          font-weight: 700;
          color: var(--color-text-primary);
          white-space: nowrap;
          width: max-content;
          max-width: 210px;
          box-shadow: 0 2px 6px rgba(0,0,0,0.2);
          display: inline-flex;
          align-items: center;
          gap: 4px;
          transform: translate(-50%, -140%);
        ">
          <span>NDVI ${escapeHtml(ndviInfo.ndvi)}</span>
          <span style="color: ${escapeHtml(ndviInfo.color)};">(${escapeHtml(isHindi ? ndviInfo.statusHi : ndviInfo.statusEn)})</span>
        </div>
      `
      : `
        <div style="
          background: var(--color-bg-surface);
          border: 1.5px solid ${escapeHtml(soilStroke)};
          border-radius: 999px;
          padding: 3px 10px;
          font-size: 11px;
          font-weight: 700;
          color: var(--color-text-primary);
          white-space: nowrap;
          width: max-content;
          max-width: 250px;
          overflow: hidden;
          text-overflow: ellipsis;
          box-shadow: 0 2px 6px rgba(0,0,0,0.2);
          display: inline-flex;
          align-items: center;
          gap: 4px;
          transform: translate(-50%, -140%);
        ">
          <span style="overflow: hidden; text-overflow: ellipsis;">${escapeHtml(localizeText(field.name, language))}</span>
          <span style="color: var(--color-primary-800); flex-shrink: 0;">(${escapeHtml(field.areaAcres ?? '—')} Ac)</span>
        </div>
      `;

  return L.divIcon({
    className: 'field-centroid-badge',
    html,
    iconSize: [0, 0],
  });
}

/**
 * Builds an XSS-safe HTML popup for an individual field polygon (NDVI or standard view).
 */
export function buildFieldPopupHtml(params: {
  field: Field;
  activeCrop?: Crop;
  mapLayer: MapLayerMode;
  ndviInfo: ReturnType<typeof calculateNDVIAndYield>;
  soilStroke: string;
  isHindi: boolean;
}): string {
  const { field, activeCrop, mapLayer, ndviInfo, soilStroke, isHindi } = params;
  const safeFieldName = escapeHtml(field.name);

  if (mapLayer === 'ndvi') {
    const safeActiveCrop = activeCrop
      ? `${escapeHtml(activeCrop.name)} (${escapeHtml(activeCrop.stage || 'Vegetative')})`
      : 'Active Crop';

    return `
      <div style="font-family: inherit; font-size: 12px; padding: 4px; max-width: 270px;">
        <strong style="font-size: 13.5px; color: ${escapeHtml(ndviInfo.color)}; display: block;">${safeFieldName} — NDVI Analysis</strong>
        <div style="margin-top: 5px; display: flex; flex-direction: column; gap: 3px;">
          <span><strong>NDVI:</strong> <span style="font-weight: 800; color: ${escapeHtml(ndviInfo.color)};">${escapeHtml(ndviInfo.ndvi)} (${escapeHtml(isHindi ? ndviInfo.statusHi : ndviInfo.statusEn)})</span></span>
          <span><strong>Water Stress (CWSI):</strong> ${escapeHtml(ndviInfo.cwsi)} (${escapeHtml(isHindi ? ndviInfo.waterStatusHi : ndviInfo.waterStatusEn)})</span>
          <span><strong>Crop & Stage:</strong> ${safeActiveCrop}</span>
          <span><strong>Projected Yield:</strong> ${escapeHtml(ndviInfo.yield.projectedYieldPerAcreQtl)} q/ac (${escapeHtml(ndviInfo.yield.totalProductionQtl)} qtl total / ${escapeHtml(ndviInfo.yield.totalBags50kg)} bags)</span>
          <span><strong>Est. Value (MSP ₹${escapeHtml(ndviInfo.yield.mspPerQtl)}):</strong> ₹${escapeHtml(ndviInfo.yield.estimatedGrossRevenue.toLocaleString('en-IN'))}</span>
          <span><strong>Est. Harvest:</strong> In ~${escapeHtml(ndviInfo.yield.harvestTimelineDays)} days</span>
        </div>
      </div>
    `;
  }

  const safeActiveCropDetail = activeCrop
    ? `${escapeHtml(activeCrop.name)} (${escapeHtml(activeCrop.variety || 'Standard')})`
    : 'No crop registered';
  const areaSqM = Math.round(Number(field.areaAcres ?? 0) * 4046.86);

  return `
    <div style="font-family: inherit; font-size: 12px; padding: 4px;">
      <strong style="font-size: 13.5px; color: ${escapeHtml(soilStroke)}; display: block;">${safeFieldName}</strong>
      <div style="margin-top: 4px; display: flex; flex-direction: column; gap: 2px;">
        <span><strong>Area:</strong> ${escapeHtml(field.areaAcres ?? '—')} Acres (${escapeHtml(areaSqM)} m²)</span>
        ${field.perimeterMeters ? `<span><strong>Perimeter:</strong> ${escapeHtml(field.perimeterMeters)} meters</span>` : ''}
        <span><strong>Active Crop:</strong> ${safeActiveCropDetail}</span>
        <span><strong>Soil Type:</strong> ${escapeHtml(field.soilType || 'Alluvial/Loam')}</span>
        <span><strong>Irrigation:</strong> ${escapeHtml(field.irrigationType || 'Tube Well / Flood')}</span>
      </div>
    </div>
  `;
}

function getPolygonCoordinates(field: Field, idx: number, farmLat: number, farmLon: number): [number, number][] {
  if (field.polygon && field.polygon.length >= 3) {
    return field.polygon;
  }
  const centerLat = field.latitude || farmLat + (idx === 0 ? 0.0008 : -0.0008);
  const centerLon = field.longitude || farmLon + (idx === 0 ? 0.001 : -0.001);
  const offsetLat = 0.0006;
  const offsetLon = 0.0009;
  return [
    [centerLat - offsetLat, centerLon - offsetLon],
    [centerLat - offsetLat, centerLon + offsetLon],
    [centerLat + offsetLat, centerLon + offsetLon],
    [centerLat + offsetLat, centerLon - offsetLon],
  ];
}

/**
 * Clears and renders all field polygons, centroid badges, and popups onto the Leaflet feature group.
 */
export function renderFieldPolygons(params: {
  group: L.FeatureGroup;
  fields: Field[];
  crops: Crop[];
  farmLat: number;
  farmLon: number;
  mapLayer: MapLayerMode;
  language: string;
}): void {
  const { group, fields, crops, farmLat, farmLon, mapLayer, language } = params;
  const isHindi = language === 'hi';
  group.clearLayers();

  fields.forEach((field, idx) => {
    const activeCrop = crops.find((c) => c.fieldId === field.id);
    const soilInfo = getSoilColor(field.soilType);

    const ndviInfo = calculateNDVIAndYield({
      cropName: activeCrop?.name,
      variety: activeCrop?.variety,
      stage: activeCrop?.stage,
      areaAcres: Number(field.areaAcres ?? 1),
      soilType: field.soilType,
      irrigationType: field.irrigationType,
      parcelIndex: idx,
    });

    const polygonCoords = getPolygonCoordinates(field, idx, farmLat, farmLon);
    const isNdvi = mapLayer === 'ndvi';

    const poly = L.polygon(polygonCoords, {
      color: isNdvi ? ndviInfo.color : soilInfo.stroke,
      fillColor: isNdvi ? ndviInfo.fillColor : soilInfo.fill,
      fillOpacity: isNdvi ? 0.65 : 0.35,
      weight: isNdvi ? 2.5 : 2,
      dashArray: field.polygon ? undefined : '4, 4',
    }).addTo(group);

    const centroid = poly.getBounds().getCenter();
    const badgeIcon = createCentroidBadgeIcon(field, mapLayer, ndviInfo, soilInfo.stroke, language);
    L.marker(centroid, { icon: badgeIcon }).addTo(group);

    poly.bindPopup(
      buildFieldPopupHtml({
        field,
        activeCrop,
        mapLayer,
        ndviInfo,
        soilStroke: soilInfo.stroke,
        isHindi,
      })
    );
  });
}

/**
 * Renders live boundary vertices and polygon/polyline preview onto the draw layer.
 */
export function renderDrawnBoundary(layer: L.FeatureGroup, drawnPoints: [number, number][]): void {
  layer.clearLayers();
  if (drawnPoints.length === 0) return;

  drawnPoints.forEach(([pLat, pLon], index) => {
    const vertexIcon = L.divIcon({
      className: 'vertex-pin',
      html: `
        <div style="
          width: 20px; height: 20px;
          background: #ef4444;
          color: #ffffff;
          border: 2px solid #ffffff;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          font-size: 10px; font-weight: 800;
          box-shadow: 0 2px 4px rgba(0,0,0,0.3);
          transform: translate(-10px, -10px);
        ">
          ${index + 1}
        </div>
      `,
      iconSize: [0, 0],
    });
    L.marker([pLat, pLon], { icon: vertexIcon }).addTo(layer);
  });

  if (drawnPoints.length >= 3) {
    L.polygon(drawnPoints, {
      color: '#ef4444',
      fillColor: '#f87171',
      fillOpacity: 0.45,
      weight: 2.5,
      dashArray: '6, 6',
    }).addTo(layer);
  } else if (drawnPoints.length === 2) {
    L.polyline(drawnPoints, {
      color: '#ef4444',
      weight: 2.5,
      dashArray: '4, 4',
    }).addTo(layer);
  }
}

/**
 * Serializes farm fields into an RFC 7946 GeoJSON FeatureCollection and triggers a file download.
 */
export function exportFieldsGeoJson(farm: Farm, fields: Field[], farmLat: number, farmLon: number): void {
  const features = fields.map((f) => ({
    type: 'Feature',
    geometry:
      f.polygon && f.polygon.length >= 3
        ? {
            type: 'Polygon',
            coordinates: [f.polygon.map(([lat, lon]) => [lon, lat])],
          }
        : {
            type: 'Point',
            coordinates: [f.longitude || farmLon, f.latitude || farmLat],
          },
    properties: {
      id: f.id,
      farmId: f.farmId,
      farmName: farm.name,
      fieldName: f.name,
      areaAcres: f.areaAcres,
      perimeterMeters: f.perimeterMeters,
      soilType: f.soilType,
      irrigationType: f.irrigationType,
    },
  }));

  const geoJson = {
    type: 'FeatureCollection',
    name: `${farm.name}_Fields_Boundary`,
    features,
  };

  const blob = new Blob([JSON.stringify(geoJson, null, 2)], { type: 'application/geo+json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${farm.name.replace(/\s+/g, '_')}_Field_Boundaries.geojson`;
  a.click();
  URL.revokeObjectURL(url);
}
