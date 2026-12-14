import 'leaflet/dist/leaflet.css';
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapPin,
  Navigation,
  Compass,
  Map,
  Satellite,
  Search,
  Home,
  Building2,
  CheckCircle,
} from 'lucide-react';
import { INDIAN_STATES_DATA } from '../constants/indianStatesData.js';
import {
  createLocationTileLayer,
  getFarmPinIcon,
  getGeolocationErrorMessage,
  getLocationMarkerPopupHtml,
  reverseGeocodeNominatim,
  roundCoordinate,
  searchNominatimIndia,
  type PlaceSearchResult,
} from './farmLocationHelpers';

export interface LocationData {
  latitude: number;
  longitude: number;
  village: string;
  district: string;
  state: string;
  country: string;
  formattedAddress?: string;
}

interface FarmLocationPickerProps {
  initialLat?: number;
  initialLon?: number;
  initialVillage?: string;
  initialDistrict?: string;
  initialState?: string;
  onLocationChange: (loc: LocationData) => void;
  language?: string;
}

const MANUAL_LABEL_STYLE = {
  fontSize: '11px',
  color: '#475569',
  fontWeight: 600,
  display: 'block',
  marginBottom: '3px',
} as const;

const BADGE_STYLE = {
  fontSize: '11.5px',
  fontWeight: 650,
  padding: '2px 8px',
  borderRadius: '6px',
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  color: '#475569',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
} as const;

export default function FarmLocationPicker({
  initialLat,
  initialLon,
  initialVillage = '',
  initialDistrict = '',
  initialState = '',
  onLocationChange,
  language = 'en',
}: FarmLocationPickerProps) {
  const isHindi = language === 'hi';

  const matchedState = INDIAN_STATES_DATA.find(
    (s) =>
      (initialState && s.name.toLowerCase() === initialState.toLowerCase()) ||
      (initialDistrict && s.districts.some((d) => d.name.toLowerCase() === initialDistrict.toLowerCase()))
  );
  const matchedDistrict = matchedState?.districts.find(
    (d) => initialDistrict && d.name.toLowerCase() === initialDistrict.toLowerCase()
  );

  const fallbackLat = initialLat ?? matchedDistrict?.lat ?? matchedState?.lat ?? 23.5073;
  const fallbackLon = initialLon ?? matchedDistrict?.lon ?? matchedState?.lon ?? 85.4475;

  const [lat, setLat] = useState<number>(fallbackLat);
  const [lon, setLon] = useState<number>(fallbackLon);
  const [village, setVillage] = useState<string>(initialVillage);
  const [district, setDistrict] = useState<string>(initialDistrict || matchedDistrict?.name || '');
  const [state, setState] = useState<string>(initialState || matchedState?.name || '');

  const [mapLayer, setMapLayer] = useState<'map' | 'satellite'>('map');
  const [isDetectingGPS, setIsDetectingGPS] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<{ text: string; isError?: boolean } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlaceSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedState, setSelectedState] = useState(initialState || matchedState?.name || '');
  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict || matchedDistrict?.name || '');
  const [isManualDetailsOpen, setIsManualDetailsOpen] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const reverseGeocodeTimeoutRef = useRef<number | null>(null);

  const movePinTo = (targetLat: number, targetLon: number, zoom: number, duration?: number) => {
    if (!mapInstanceRef.current || !markerRef.current) return;
    mapInstanceRef.current.flyTo([targetLat, targetLon], zoom, duration ? { duration } : undefined);
    markerRef.current.setLatLng([targetLat, targetLon]);
  };

  const reverseGeocode = async (latitude: number, longitude: number) => {
    const roundedLat = roundCoordinate(latitude);
    const roundedLon = roundCoordinate(longitude);
    try {
      const match = await reverseGeocodeNominatim(latitude, longitude, { state, district, village });
      if (!match) return;

      setVillage(match.village);
      if (match.district) setDistrict(match.district);
      if (match.state) setState(match.state);

      onLocationChange({
        latitude: roundedLat,
        longitude: roundedLon,
        village: match.village,
        district: match.district || district,
        state: match.state || state,
        country: 'India',
        formattedAddress: match.formattedAddress,
      });
    } catch {
      onLocationChange({
        latitude: roundedLat,
        longitude: roundedLon,
        village,
        district,
        state,
        country: 'India',
      });
    }
  };

  const triggerDebouncedGeocode = (latitude: number, longitude: number) => {
    setLat(latitude);
    setLon(longitude);
    if (reverseGeocodeTimeoutRef.current) {
      window.clearTimeout(reverseGeocodeTimeoutRef.current);
    }
    reverseGeocodeTimeoutRef.current = window.setTimeout(() => {
      void reverseGeocode(latitude, longitude);
    }, 400);
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [lat, lon],
      zoom: 14,
      zoomControl: true,
      attributionControl: false,
    });

    tileLayerRef.current = createLocationTileLayer('map').addTo(map);

    const marker = L.marker([lat, lon], {
      icon: getFarmPinIcon(),
      draggable: true,
      autoPan: true,
    }).addTo(map);

    marker.bindPopup(getLocationMarkerPopupHtml(isHindi));

    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      triggerDebouncedGeocode(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      marker.setLatLng(e.latlng);
      triggerDebouncedGeocode(e.latlng.lat, e.latlng.lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    setTimeout(() => map.invalidateSize(), 200);

    return () => {
      if (reverseGeocodeTimeoutRef.current) {
        window.clearTimeout(reverseGeocodeTimeoutRef.current);
      }
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Update map layer between standard OpenStreetMap and ESRI Satellite Imagery
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return;
    mapInstanceRef.current.removeLayer(tileLayerRef.current);
    tileLayerRef.current = createLocationTileLayer(mapLayer).addTo(mapInstanceRef.current);
  }, [mapLayer]);

  const handleDetectGPS = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus({
        text: isHindi ? 'आपके ब्राउज़र में GPS उपलब्ध नहीं है' : 'GPS not supported on this browser',
        isError: true,
      });
      return;
    }

    setIsDetectingGPS(true);
    setGpsStatus({
      text: isHindi ? 'सटीक उपग्रह GPS सिग्नल प्राप्त हो रहा है...' : 'Acquiring satellite GPS signal...',
    });

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsDetectingGPS(false);
        const newLat = roundCoordinate(pos.coords.latitude);
        const newLon = roundCoordinate(pos.coords.longitude);
        const accuracy = Math.round(pos.coords.accuracy || 10);

        setLat(newLat);
        setLon(newLon);
        movePinTo(newLat, newLon, 16, 1.2);
        markerRef.current?.openPopup();

        setGpsStatus({
          text: isHindi
            ? `खेत का GPS प्राप्त! (सटीकता: ±${accuracy}m)`
            : `Farm location locked! (Accuracy: ±${accuracy}m)`,
        });

        void reverseGeocode(newLat, newLon);
        setTimeout(() => setGpsStatus(null), 4500);
      },
      (err) => {
        setIsDetectingGPS(false);
        setGpsStatus({ text: getGeolocationErrorMessage(err.code, isHindi), isError: true });
        setTimeout(() => setGpsStatus(null), 5000);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      setSearchResults(await searchNominatimIndia(searchQuery));
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectSearchResult = (result: PlaceSearchResult) => {
    setSearchResults([]);
    setSearchQuery('');
    setLat(result.lat);
    setLon(result.lon);
    movePinTo(result.lat, result.lon, 15, 1.0);
    void reverseGeocode(result.lat, result.lon);
  };

  const handleStateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const stName = e.target.value;
    setSelectedState(stName);
    setState(stName);
    const found = INDIAN_STATES_DATA.find((s) => s.name === stName);
    setSelectedDistrict('');
    setDistrict('');
    if (found) {
      movePinTo(found.lat, found.lon, 10);
      triggerDebouncedGeocode(found.lat, found.lon);
    }
  };

  const handleDistrictSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const distName = e.target.value;
    setSelectedDistrict(distName);
    setDistrict(distName);
    const foundState = INDIAN_STATES_DATA.find((s) => s.name === selectedState);
    const foundDist = foundState?.districts.find((d) => d.name === distName);
    if (foundDist) {
      movePinTo(foundDist.lat, foundDist.lon, 14);
      triggerDebouncedGeocode(foundDist.lat, foundDist.lon);
    }
  };

  const currentDistricts = INDIAN_STATES_DATA.find((s) => s.name === selectedState)?.districts || [];

  const layerButtons = [
    { id: 'map' as const, icon: <Map size={13} />, label: isHindi ? 'मानचित्र' : 'Map' },
    { id: 'satellite' as const, icon: <Satellite size={13} />, label: isHindi ? 'सैटेलाइट' : 'Satellite' },
  ];

  const addressBadges = [
    { key: 'village', value: village, icon: <Home size={12} /> },
    { key: 'district', value: district, icon: <Building2 size={12} /> },
    { key: 'state', value: state, icon: <MapPin size={12} /> },
  ].filter((item) => Boolean(item.value));

  return (
    <div className="farm-location-picker-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* 1. Header Toolbar with GPS Button & View Layer Toggle */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <button
          type="button"
          onClick={handleDetectGPS}
          disabled={isDetectingGPS}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: isDetectingGPS ? '#fef3c7' : '#0f5132',
            color: isDetectingGPS ? '#92400e' : '#ffffff',
            border: 'none',
            borderRadius: '10px',
            minHeight: '40px',
            padding: '8px 14px',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: isDetectingGPS ? 'wait' : 'pointer',
            transitionProperty: 'background-color, color',
            transitionDuration: 'var(--duration-press, 120ms)',
            transitionTimingFunction: 'var(--ease-out, ease-out)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            {isDetectingGPS ? <Compass size={14} className="spin" /> : <Navigation size={14} />}
          </span>
          <span>
            {isDetectingGPS
              ? isHindi
                ? 'GPS खोज रहा है...'
                : 'Acquiring GPS...'
              : isHindi
              ? 'वर्तमान स्थान (GPS) का उपयोग करें'
              : 'Use Current GPS Location'}
          </span>
        </button>

        <div style={{ display: 'flex', background: '#f1f5f9', padding: '2px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
          {layerButtons.map(({ id, icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMapLayer(id)}
              style={{
                minHeight: '32px',
                padding: '4px 10px',
                fontSize: '11.5px',
                fontWeight: 650,
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                background: mapLayer === id ? '#ffffff' : 'transparent',
                color: mapLayer === id ? '#0f172a' : '#64748b',
                boxShadow: mapLayer === id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </div>

      {/* GPS Status Message Toast */}
      {gpsStatus && (
        <div
          style={{
            padding: '6px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            background: gpsStatus.isError ? '#fef2f2' : '#ecfdf5',
            color: gpsStatus.isError ? '#b91c1c' : '#065f46',
            border: `1px solid ${gpsStatus.isError ? '#fca5a5' : '#a7f3d0'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          {!gpsStatus.isError && <CheckCircle size={13} />}
          <span>{gpsStatus.text}</span>
        </div>
      )}

      {/* 2. Search Place Bar */}
      <div style={{ position: 'relative' }}>
        <div style={{ display: 'flex', gap: '6px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder={
                isHindi
                  ? 'गाँव, तहसील, शहर या मंडी खोजें (उदा. मेरठ, नासिक)...'
                  : 'Search village, tehsil, city or district...'
              }
              className="universal-input input-sm"
              style={{ width: '100%', paddingLeft: '32px', fontSize: '12.5px', minHeight: '40px' }}
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSearch()}
            disabled={isSearching}
            style={{
              minHeight: '40px',
              padding: '7px 14px',
              fontSize: '12px',
              fontWeight: 600,
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              cursor: 'pointer',
            }}
          >
            {isSearching ? (isHindi ? 'खोज रहे हैं...' : 'Searching...') : isHindi ? 'खोजें' : 'Search'}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 4px)',
              left: 0,
              right: 0,
              background: '#ffffff',
              borderRadius: '8px',
              boxShadow: '0 8px 20px rgba(0,0,0,0.15)',
              border: '1px solid #e2e8f0',
              zIndex: 1000,
              maxHeight: '180px',
              overflowY: 'auto',
            }}
          >
            {searchResults.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectSearchResult(item)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  textAlign: 'left',
                  fontSize: '12px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid #f1f5f9',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#f8fafc')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <MapPin size={13} color="#059669" />
                <span style={{ color: '#1e293b' }}>{item.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Interactive Leaflet Map Container */}
      <div style={{ position: 'relative', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
        <div ref={mapContainerRef} style={{ height: '200px', width: '100%', background: '#e2e8f0' }} />

        <div
          style={{
            position: 'absolute',
            bottom: '8px',
            left: '8px',
            right: '8px',
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(6px)',
            color: '#ffffff',
            borderRadius: '8px',
            padding: '4px 10px',
            fontSize: '11px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            pointerEvents: 'none',
            zIndex: 500,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <MapPin size={12} /> {isHindi ? 'पिन को अपने खेत पर ड्रैग या क्लिक करें' : 'Drag or click map to pinpoint your farm'}
          </span>
          <span style={{ color: '#ffffff', fontWeight: 600 }}>
            {lat.toFixed(4)}°, {lon.toFixed(4)}°
          </span>
        </div>
      </div>

      {/* 4. Resolved Location Details Banner */}
      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          padding: '8px 10px',
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MapPin size={14} color="#0f5132" />
            <strong style={{ fontSize: '12.5px', color: '#1e293b' }}>
              {isHindi ? 'चयनित खेत का स्थान' : 'Selected Farm Location'}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => setIsManualDetailsOpen((prev) => !prev)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#047857',
              fontSize: '11.5px',
              fontWeight: 650,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            {isManualDetailsOpen
              ? isHindi
                ? 'विवरण छुपाएं ▴'
                : 'Hide manual edit ▴'
              : isHindi
              ? 'स्थान संपादित करें / बदलें ▾'
              : 'Edit village/district ▾'}
          </button>
        </div>

        {/* Address Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          {addressBadges.map((badge) => (
            <span key={badge.key} style={BADGE_STYLE}>
              {badge.icon} {badge.value}
            </span>
          ))}
          <span style={{ fontSize: '11px', color: '#64748b', marginLeft: 'auto' }}>
            GPS: {lat.toFixed(4)}, {lon.toFixed(4)}
          </span>
        </div>

        {/* 5. State & District Selectors & Manual Tweaks (Collapsible) */}
        {isManualDetailsOpen && (
          <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label style={MANUAL_LABEL_STYLE}>{isHindi ? 'राज्य (State)' : 'State'}</label>
                <select value={selectedState} onChange={handleStateSelect} className="universal-input select input-sm" style={{ fontSize: '12px' }}>
                  {INDIAN_STATES_DATA.map((st) => (
                    <option key={st.name} value={st.name}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={MANUAL_LABEL_STYLE}>{isHindi ? 'ज़िला (District)' : 'District'}</label>
                <select value={selectedDistrict} onChange={handleDistrictSelect} className="universal-input select input-sm" style={{ fontSize: '12px' }}>
                  {currentDistricts.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label style={MANUAL_LABEL_STYLE}>{isHindi ? 'गाँव / ग्राम पंचायत / उपखंड' : 'Village / Gram Panchayat'}</label>
              <input
                type="text"
                value={village}
                onChange={(e) => {
                  const val = e.target.value;
                  setVillage(val);
                  onLocationChange({
                    latitude: lat,
                    longitude: lon,
                    village: val,
                    district,
                    state,
                    country: 'India',
                  });
                }}
                placeholder={isHindi ? 'उदा. मोहिउद्दीनपुर, पट्टी' : 'e.g. Rampur, Sector 4'}
                className="universal-input input-sm"
                style={{ fontSize: '12px' }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
