import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { createMapTileLayer } from './farmMapHelpers';
import {
  calculateGeodesicPolygonAreaAcres,
  polygonOutsideGeo,
  polygonSelfCrossGeo,
  polygonsOverlapGeo,
  type LatLon,
} from '../utils/geodesy';

/**
 * One boundary on a satellite map: the farmer tapped corners, then drags a
 * corner to fix it. Works for a new farm boundary, a parcel inside a farm,
 * and editing an existing boundary on the big map.
 *
 * The pad shows exactly what the server will save: the corner points, the
 * computed area and perimeter, and any live problem (outside the farm,
 * overlapping a neighbour, self-crossing). The server re-checks all three.
 */

export interface BoundaryDrawerProps {
  /** Center of the map when it first opens. */
  center: LatLon;
  points: LatLon[];
  onChange: (points: LatLon[]) => void;
  /** Outer farm boundary. Points outside it get a warning line. */
  outerBoundary?: LatLon[] | null;
  /** Sibling parcels, for the overlap warning. */
  siblings?: LatLon[][];
  mapLayer?: 'satellite' | 'map' | 'ndvi';
  height?: number;
  language?: string;
  /** Bigger drag handles for touch. */
  largeHandles?: boolean;
}

function vertexIcon(index: number, large: boolean): L.DivIcon {
  const size = large ? 30 : 22;
  return L.divIcon({
    className: 'boundary-vertex',
    html: `<div style="width:${size}px;height:${size}px;background:#dc2626;color:#fff;border:2px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:${large ? 12 : 10}px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:translate(-50%,-50%);cursor:grab;">${index + 1}</div>`,
    iconSize: [0, 0],
  });
}

export default function BoundaryDrawer({
  center,
  points,
  onChange,
  outerBoundary = null,
  siblings = [],
  mapLayer = 'satellite',
  height = 300,
  language = 'en',
  largeHandles = false,
}: BoundaryDrawerProps) {
  const isHindi = language === 'hi';
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tilesRef = useRef<L.TileLayer | null>(null);
  const groupRef = useRef<L.FeatureGroup | null>(null);
  const outerGroupRef = useRef<L.FeatureGroup | null>(null);
  const siblingGroupRef = useRef<L.FeatureGroup | null>(null);
  const pointsRef = useRef<LatLon[]>(points);
  const onChangeRef = useRef(onChange);
  const outerRef = useRef(outerBoundary);
  const siblingsRef = useRef(siblings);

  pointsRef.current = points;
  onChangeRef.current = onChange;
  outerRef.current = outerBoundary;
  siblingsRef.current = siblings;

  const stats = calculateGeodesicPolygonAreaAcres(points);

  // Create the map once.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || mapRef.current) return;
    const map = L.map(host, {
      center,
      zoom: 17,
      zoomControl: true,
      attributionControl: false,
    });
    tilesRef.current = createMapTileLayer(mapLayer).addTo(map);
    outerGroupRef.current = L.featureGroup().addTo(map);
    siblingGroupRef.current = L.featureGroup().addTo(map);
    groupRef.current = L.featureGroup().addTo(map);
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 120);

    const handleClick = (event: L.LeafletMouseEvent) => {
      onChangeRef.current([...pointsRef.current, [event.latlng.lat, event.latlng.lng]]);
    };
    map.on('click', handleClick);

    return () => {
      map.off('click', handleClick);
      map.remove();
      mapRef.current = null;
    };
    // center is read once, on purpose: recentring while the farmer draws
    // would move the land from under his finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Layer switch.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tilesRef.current) return;
    map.removeLayer(tilesRef.current);
    tilesRef.current = createMapTileLayer(mapLayer).addTo(map);
  }, [mapLayer]);

  // Outer farm line.
  useEffect(() => {
    const group = outerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (outerBoundary && outerBoundary.length >= 3) {
      L.polygon(outerBoundary, {
        color: '#0369a1',
        weight: 2.5,
        fill: false,
        dashArray: '8 6',
      }).addTo(group);
    }
  }, [outerBoundary]);

  // Sibling parcels.
  useEffect(() => {
    const group = siblingGroupRef.current;
    if (!group) return;
    group.clearLayers();
    for (const ring of siblings) {
      if (ring.length >= 3) {
        L.polygon(ring, { color: '#64748b', weight: 1.5, fillColor: '#94a3b8', fillOpacity: 0.15 }).addTo(group);
      }
    }
  }, [siblings]);

  // Live boundary: polygon, numbered draggable corners, last-corner hint.
  useEffect(() => {
    const map = mapRef.current;
    const group = groupRef.current;
    if (!map || !group) return;
    group.clearLayers();
    if (points.length === 0) return;

    points.forEach((point, index) => {
      const marker = L.marker(point, {
        icon: vertexIcon(index, largeHandles),
        draggable: true,
        autoPan: false,
      }).addTo(group);
      marker.on('drag', (event: L.LeafletEvent) => {
        const latlng = (event.target as L.Marker<unknown>).getLatLng();
        const next = pointsRef.current.map((p, i) => (i === index ? ([latlng.lat, latlng.lng] as LatLon) : p));
        onChangeRef.current(next);
      });
    });

    if (points.length >= 3) {
      L.polygon(points, {
        color: '#b91c1c',
        weight: 2.5,
        fillColor: '#f87171',
        fillOpacity: 0.35,
      }).addTo(group);
    } else if (points.length === 2) {
      L.polyline(points, { color: '#b91c1c', weight: 2.5 }).addTo(group);
    }
  }, [points, largeHandles]);

  const crosses = polygonSelfCrossGeo(points);
  const outside = outerBoundary && points.length >= 3 ? polygonOutsideGeo(points, outerBoundary) : false;
  const overlaps = points.length >= 3 && siblings.some((ring) => polygonsOverlapGeo(points, ring));

  return (
    <div>
      <div style={{ position: 'relative', height, width: '100%', borderRadius: '10px', overflow: 'hidden', background: '#0f172a' }}>
        <div ref={hostRef} style={{ height: '100%', width: '100%', cursor: 'crosshair' }} />
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          marginTop: '6px',
          fontSize: '11.5px',
          color: '#334155',
        }}
      >
        <span>
          <strong>{isHindi ? 'कोने:' : 'Corners:'}</strong> {points.length}
        </span>
        {points.length >= 3 && (
          <>
            <span>
              <strong>{isHindi ? 'मापा रकबा:' : 'Mapped area:'}</strong>{' '}
              <span style={{ color: '#047857', fontWeight: 700 }}>
                {stats.areaAcres} {isHindi ? 'एकड़' : 'acres'}
              </span>{' '}
            </span>
          </>
        )}
      </div>

      {points.length > 0 && points.length < 3 && (
        <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#92400e' }}>
          {isHindi ? 'और कोने जोड़ें — कम से कम 3 कोने चाहिए।' : 'Add more corners — at least 3 are needed.'}
        </p>
      )}

      {crosses && (
        <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}>
          {isHindi
            ? 'सीमा अपने आप को काटती है। आख़िरी कोना हटाएँ या खींचकर ठीक करें।'
            : 'The boundary crosses itself. Remove the last corner or drag it to fix.'}
        </p>
      )}

      {outside && (
        <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}>
          {isHindi
            ? 'यह सीमा फार्म की सीमा से बाहर जाती है। कोनों को फार्म के अंदर खींचें।'
            : 'This boundary goes outside the farm boundary. Drag the corners inside the farm line.'}
        </p>
      )}

      {overlaps && (
        <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#b91c1c', fontWeight: 700 }}>
          {isHindi
            ? 'यह भूखंड दूसरे भूखंड की ज़मीन लेता है। किनारों को मिलाएँ, ज़मीन न बाँटें।'
            : 'This parcel takes land from another parcel. Edges may touch, land may not be shared.'}
        </p>
      )}
    </div>
  );
}
