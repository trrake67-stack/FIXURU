import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdvancedMarker, InfoWindow, Map as GoogleMap, Pin, useMap } from '@vis.gl/react-google-maps';
import { api, type MapMarkerItem } from '../../lib/api.ts';
import { BENGALURU_CENTER, STATUS_META, type ComplaintStatus } from '../../lib/civic.ts';

interface CivicMapProps {
  markers?: MapMarkerItem[];
  center?: { lat: number; lng: number };
  zoom?: number;
  heightClass?: string;
  showWards?: boolean;
  highlightWardNo?: string | null;
  wardScores?: Record<string, { score: number; open: number; total: number }>;
  onWardClick?: (wardNo: string, wardName: string) => void;
  draggablePin?: { lat: number; lng: number } | null;
  onPinChange?: (lat: number, lng: number) => void;
}

function WardGeoJsonLayer({
  enabled,
  highlightWardNo,
  wardScores,
  focusCenter,
  focusZoom,
  onWardClick,
}: {
  enabled: boolean;
  highlightWardNo?: string | null;
  wardScores?: Record<string, { score: number; open: number; total: number }>;
  focusCenter?: { lat: number; lng: number };
  focusZoom?: number;
  onWardClick?: (wardNo: string, wardName: string) => void;
}) {
  const map = useMap();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!map || !enabled || loaded) return;
    let cancelled = false;
    api
      .getWardsGeoJson()
      .then((geojson) => {
        if (cancelled || !map) return;
        map.data.addGeoJson(geojson);
        setLoaded(true);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [map, enabled, loaded]);

  useEffect(() => {
    if (!map || !enabled || !highlightWardNo || !focusCenter) return;
    map.panTo(focusCenter);
    if (focusZoom) map.setZoom(focusZoom);
  }, [map, enabled, highlightWardNo, focusCenter?.lat, focusCenter?.lng, focusZoom]);

  useEffect(() => {
    if (!map || !enabled) return;
    map.data.setStyle((feature: { getProperty: (name: string) => unknown }) => {
      const wardNo = String(feature.getProperty('ward_no') || '');
      const isSelected = Boolean(highlightWardNo && wardNo === highlightWardNo);
      const st = wardScores?.[wardNo];
      let fillColor = '#357a91';
      let fillOpacity = 0.09;
      if (st) {
        if (st.score >= 88) fillColor = '#4f8767';
        else if (st.score >= 76) fillColor = '#357a91';
        else if (st.score >= 60) fillColor = '#c18a22';
        else fillColor = '#e8290b';
        fillOpacity = st.total > 0 ? 0.26 : 0.1;
      }
      if (isSelected) {
        fillColor = '#e8290b';
        fillOpacity = 0.36;
      }
      return {
        fillColor,
        fillOpacity,
        strokeColor: isSelected ? '#e8290b' : '#131109',
        strokeWeight: isSelected ? 2.5 : 0.75,
        strokeOpacity: isSelected ? 0.98 : 0.38,
      };
    });

    const clickListener = map.data.addListener(
      'click',
      (event: { feature: { getProperty: (name: string) => unknown } }) => {
        const wardNo = String(event.feature.getProperty('ward_no') || '');
        const wardName = String(event.feature.getProperty('ward_name') || '');
        if (wardNo && onWardClick) onWardClick(wardNo, wardName);
      },
    );

    return () => {
      clickListener.remove();
    };
  }, [map, enabled, highlightWardNo, wardScores, onWardClick, loaded]);

  return null;
}

export function CivicMap({
  markers = [],
  center = BENGALURU_CENTER,
  zoom = 11.8,
  heightClass = 'h-[440px]',
  showWards = false,
  highlightWardNo = null,
  wardScores,
  onWardClick,
  draggablePin = null,
  onPinChange,
}: CivicMapProps) {
  const [selectedMarker, setSelectedMarker] = useState<MapMarkerItem | null>(null);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  if (!apiKey) {
    return (
      <div className={`${heightClass} rounded-2xl border border-ink/15 bg-ink/5 flex flex-col items-center justify-center p-6 text-center`}>
        <p className="font-mono-tech text-xs uppercase tracking-wider text-signal">Google Maps API Key Needed</p>
        <p className="text-sm text-muted mt-2 max-w-md">
          Configure <code className="font-mono-tech">VITE_GOOGLE_MAPS_API_KEY</code> to render live Bengaluru ward
          boundaries and pins.
        </p>
      </div>
    );
  }

  return (
    <div className={`${heightClass} w-full rounded-2xl overflow-hidden border border-ink/15 relative`}>
      <GoogleMap
        defaultCenter={center}
        defaultZoom={zoom}
        center={draggablePin ? draggablePin : undefined}
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        gestureHandling="greedy"
        disableDefaultUI={false}
        onClick={(e) => {
          if (onPinChange && e.detail.latLng) {
            onPinChange(e.detail.latLng.lat, e.detail.latLng.lng);
          }
        }}
      >
        {showWards && (
          <WardGeoJsonLayer
            enabled={showWards}
            highlightWardNo={highlightWardNo}
            wardScores={wardScores}
            focusCenter={center}
            focusZoom={zoom}
            onWardClick={onWardClick}
          />
        )}

        {draggablePin && (
          <AdvancedMarker
            position={draggablePin}
            draggable={Boolean(onPinChange)}
            onDragEnd={(e) => {
              if (onPinChange && e.latLng) {
                onPinChange(e.latLng.lat(), e.latLng.lng());
              }
            }}
          >
            <Pin background="#e8290b" borderColor="#131109" glyphColor="#ffffff" scale={1.2} />
          </AdvancedMarker>
        )}

        {markers.map((m) => {
          const st = STATUS_META[m.status as ComplaintStatus] || STATUS_META.registered;
          return (
            <AdvancedMarker
              key={m.id}
              position={{ lat: Number(m.latitude), lng: Number(m.longitude) }}
              onClick={() => setSelectedMarker(m)}
            >
              <Pin
                background={st.color}
                borderColor="#131109"
                glyphColor="#ffffff"
                scale={0.92}
              />
            </AdvancedMarker>
          );
        })}

        {selectedMarker && (
          <InfoWindow
            position={{ lat: Number(selectedMarker.latitude), lng: Number(selectedMarker.longitude) }}
            onCloseClick={() => setSelectedMarker(null)}
          >
            <div className="p-1 max-w-[230px] text-ink font-sans">
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech uppercase text-muted">
                <span>{selectedMarker.reference}</span>
                <span>{selectedMarker.department_id}</span>
              </div>
              <div className="font-bold text-sm mt-1 leading-snug">{selectedMarker.title}</div>
              <div className="text-xs text-muted mt-1">
                {selectedMarker.ward_name ? `Ward ${selectedMarker.ward_no} (${selectedMarker.ward_name})` : selectedMarker.address}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="font-mono-tech text-[10px] uppercase font-semibold text-signal">
                  {STATUS_META[selectedMarker.status as ComplaintStatus]?.short || selectedMarker.status}
                </span>
                <Link
                  to={`/reports/${selectedMarker.id}`}
                  className="font-mono-tech text-[10px] uppercase underline text-ink font-semibold"
                >
                  Track →
                </Link>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}
