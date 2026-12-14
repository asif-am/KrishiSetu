import L from 'leaflet';

export interface PlaceSearchResult {
  name: string;
  lat: number;
  lon: number;
}

export interface ReverseGeocodeMatch {
  state: string;
  district: string;
  village: string;
  formattedAddress: string;
}

export function roundCoordinate(value: number): number {
  return parseFloat(value.toFixed(5));
}

/**
 * Creates the draggable emerald pin icon for the farm location picker map.
 */
export function getFarmPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'farm-location-pin',
    html: `
      <div style="position: relative; width: 38px; height: 38px; cursor: pointer;">
        <div style="
          position: absolute;
          top: 0; left: 0;
          width: 38px; height: 38px;
          border-radius: 50% 50% 50% 0;
          background: linear-gradient(135deg, #10b981 0%, #047857 100%);
          transform: rotate(-45deg);
          border: 2.5px solid #ffffff;
          box-shadow: 0 4px 14px rgba(6, 95, 70, 0.45);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <span style="transform: rotate(45deg); display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 1px 1px rgba(0,0,0,0.3));">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/><circle cx="12" cy="10" r="3"/></svg>
          </span>
        </div>
      </div>
    `,
    iconSize: [38, 38],
    iconAnchor: [19, 38],
    popupAnchor: [0, -38],
  });
}

export function getLocationMarkerPopupHtml(isHindi: boolean): string {
  return `
    <div style="font-family: inherit; font-size: 12px; text-align: center; padding: 2px;">
      <strong style="color: #065f46; display: block;">${isHindi ? 'आपका खेत (Farm Pin)' : 'Your Farm Location'}</strong>
      <span style="color: #64748b; font-size: 11px;">${isHindi ? 'पिन को खिसकाकर सही खेत पर रखें' : 'Drag pin directly to your parcel'}</span>
    </div>
  `;
}

export function createLocationTileLayer(mapLayer: 'map' | 'satellite'): L.TileLayer {
  const url =
    mapLayer === 'satellite'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  return L.tileLayer(url, { maxZoom: mapLayer === 'satellite' ? 18 : 19 });
}

/**
 * Reverse geocodes a coordinate pair via OpenStreetMap Nominatim with fallback defaults.
 */
export async function reverseGeocodeNominatim(
  latitude: number,
  longitude: number,
  fallbacks: { state: string; district: string; village: string }
): Promise<ReverseGeocodeMatch | null> {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
    { signal: AbortSignal.timeout(4500) }
  );
  if (!res.ok) return null;

  const data = await res.json();
  const addr = data.address || {};

  const detectedState = addr.state || fallbacks.state || '';
  const detectedDistrict = (
    addr.state_district ||
    addr.county ||
    addr.district ||
    addr.city ||
    addr.town ||
    fallbacks.district ||
    ''
  )
    .replace(/ district/i, '')
    .trim();

  const detectedVillage =
    addr.village ||
    addr.suburb ||
    addr.hamlet ||
    addr.neighbourhood ||
    addr.residential ||
    addr.quarter ||
    fallbacks.village ||
    '';

  return {
    state: detectedState,
    district: detectedDistrict,
    village: detectedVillage,
    formattedAddress: data.display_name || '',
  };
}

/**
 * Searches Indian towns, villages, and districts via OpenStreetMap Nominatim.
 */
export async function searchNominatimIndia(query: string): Promise<PlaceSearchResult[]> {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=in&limit=4`,
    { signal: AbortSignal.timeout(4000) }
  );
  if (!res.ok) return [];
  const data = await res.json();
  return data.map((item: { display_name: string; lat: string; lon: string }) => ({
    name: item.display_name,
    lat: parseFloat(item.lat),
    lon: parseFloat(item.lon),
  }));
}

export function getGeolocationErrorMessage(code: number, isHindi: boolean): string {
  const messages: Record<number, { hi: string; en: string }> = {
    1: {
      hi: 'GPS अनुमति अस्वीकृत। कृपया ब्राउज़र सेटिंग्स में लोकेशन अनुमति दें।',
      en: 'Location permission denied. Please allow GPS access in browser.',
    },
    2: {
      hi: 'GPS सिग्नल अनुपलब्ध है।',
      en: 'GPS signal unavailable.',
    },
    3: {
      hi: 'GPS अनुरोध समय समाप्त (Timeout)।',
      en: 'GPS request timed out.',
    },
  };
  const match = messages[code];
  if (match) return isHindi ? match.hi : match.en;
  return isHindi ? 'स्थान प्राप्त करने में विफल।' : 'Could not retrieve GPS location.';
}
