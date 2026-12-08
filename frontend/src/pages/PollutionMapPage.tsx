import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Circle, CircleMarker, MapContainer, Marker, Polygon, Popup, TileLayer } from 'react-leaflet';
import type { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';

type Report = {
  _id: string;
  pollutionType: string;
  userConfirmedType: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'PENDING' | 'VERIFIED';
  location: { type: 'Point'; coordinates: [number, number] };
  createdAt: string;
};

type HistoricalFeature = {
  id?: string | number;
  properties: {
    GRIDCODE?: string;
    Area_km2?: number;
    assessmentClass?: string;
  };
  geometry: {
    type: 'MultiPolygon';
    coordinates: number[][][][];
  };
};

type HistoricalGeoJson = {
  features: HistoricalFeature[];
};

const historicalColors: Record<string, string> = {
  Bad: '#ef4444',
  Poor: '#e58b45',
  Mod: '#d9b84a',
  Good: '#5bb89a',
  High: '#56b86b',
  UNCLASSIFIED: '#7da5b4'
};

export function PollutionMapPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [center, setCenter] = useState<[number, number]>([20, 0]);
  const [zoom, setZoom] = useState(2);
  const [historicalAreas, setHistoricalAreas] = useState<HistoricalFeature[]>([]);
  const [showHistorical, setShowHistorical] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLocation, setSearchLocation] = useState<{ latitude: number; longitude: number; name: string } | null>(null);
  const [searchStatus, setSearchStatus] = useState('');
  const [areaSummary, setAreaSummary] = useState<{
    status: string;
    riskLevel: string | null;
    riskScore: number | null;
    verifiedReports: number;
    historicalAssessments: number;
  } | null>(null);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setCenter([position.coords.latitude, position.coords.longitude]);
          setZoom(8);
        },
        () => undefined,
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 300000 }
      );
    }
    const loadActiveReports = () => {
      fetch(`${API_URL}/api/reports/map`)
        .then((response) => {
          if (!response.ok) throw new Error('Unable to load active pollution reports');
          return response.json() as Promise<Report[]>;
        })
        .then(setReports)
        .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load map data'));
    };

    loadActiveReports();
    const refreshInterval = window.setInterval(loadActiveReports, 10000);
    window.addEventListener('focus', loadActiveReports);

    fetch(`${API_URL}/api/historical-assessments/map?limit=500`)
      .then((response) => {
        if (!response.ok) throw new Error('Unable to load EEA historical assessment areas');
        return response.json() as Promise<HistoricalGeoJson>;
      })
      .then((result) => setHistoricalAreas(result.features))
      .catch((historicalError: unknown) => {
        console.warn(historicalError instanceof Error ? historicalError.message : 'Unable to load EEA map data');
      });

    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener('focus', loadActiveReports);
    };
  }, []);

  const searchArea = async (event: FormEvent) => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query) {
      setSearchStatus('Enter a place, city, port, beach, or coastal area.');
      return;
    }

    setSearchStatus('Searching...');
    setAreaSummary(null);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`
      );
      const results = await response.json();
      if (!Array.isArray(results) || results.length === 0) {
        setSearchStatus('No location found. Try a nearby city or coastal area.');
        return;
      }

      const latitude = Number(results[0].lat);
      const longitude = Number(results[0].lon);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        setSearchStatus('The location result did not contain valid coordinates.');
        return;
      }

      const name = String(results[0].display_name || query);
      setSearchLocation({ latitude, longitude, name });
      setCenter([latitude, longitude]);
      setZoom(10);
      setSearchStatus(`Showing area: ${name}`);

      fetch(
        `${API_URL}/api/historical-assessments/map?latitude=${latitude}&longitude=${longitude}&radiusMeters=25000&limit=500`
      )
        .then((response) => response.ok ? response.json() : Promise.reject(new Error('Unable to load nearby EEA areas')))
        .then((result: HistoricalGeoJson) => setHistoricalAreas(result.features))
        .catch(() => setHistoricalAreas([]));

      const summaryResponse = await fetch(
        `${API_URL}/api/risk?latitude=${latitude}&longitude=${longitude}&radiusMeters=25000`
      );
      const summary = await summaryResponse.json();
      if (summaryResponse.ok) {
        setAreaSummary({
          status: summary.status,
          riskLevel: summary.riskLevel,
          riskScore: summary.riskScore,
          verifiedReports: summary.inputs?.verifiedReports ?? 0,
          historicalAssessments: summary.inputs?.historicalAssessments ?? 0
        });
      }
    } catch (_error) {
      setSearchStatus('Unable to search that area. Check the map connection and try again.');
    }
  };

  return (
    <section style={{ maxWidth: '1100px', margin: '2rem auto', color: '#ffffff' }}>
      <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>Active Pollution Map</h2>
        <p style={{ color: '#b8e8ff', fontSize: '1.05rem' }}>
          Pending and verified BlueGuard reports appear here. Rejected and resolved reports are removed.
        </p>
      </div>
      <form onSubmit={searchArea} style={searchBarStyle}>
        <div style={{ flex: 1, minWidth: '220px' }}>
          <label htmlFor="map-area-search" style={{ display: 'block', marginBottom: '0.35rem', color: '#b8e8ff', fontSize: '0.85rem' }}>
            Search a beach, shoreline, port, city, or coastal area
          </label>
          <input
            id="map-area-search"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Example: Juhu Beach, Mumbai"
            style={searchInputStyle}
          />
        </div>
        <button type="submit" style={searchButtonStyle}>Search area</button>
      </form>
      {searchStatus && <p style={searchStatusStyle}>{searchStatus}</p>}
      {areaSummary && (
        <div style={areaSummaryStyle}>
          <strong>25 km area summary</strong>
          <span>BlueGuard verified reports: {areaSummary.verifiedReports}</span>
          <span>EEA historical assessment areas: {areaSummary.historicalAssessments}</span>
          <span>Prototype risk: {areaSummary.riskLevel || 'Insufficient data'}{areaSummary.riskScore !== null ? ` (${areaSummary.riskScore}/100)` : ''}</span>
        </div>
      )}
      <div style={mapLegendGridStyle}>
        <div style={mapLegendPartStyle}>
          <strong style={legendTitleStyle}>EEA historical assessment — 2010–2021</strong>
          <div style={legendItemsStyle}>
            {[
              ['Bad', '#ef4444'],
              ['Poor', '#f97316'],
              ['Mod', '#d9b84a'],
              ['Good', '#22c55e'],
              ['High', '#16803a'],
              ['Unclassified', '#7da5b4']
            ].map(([label, color]) => (
              <span key={label} style={legendItemStyle}>
                <i style={{ ...legendSwatchStyle, background: color }} />
                {label}
              </span>
            ))}
          </div>
        </div>
        <div style={mapLegendPartStyle}>
          <strong style={legendTitleStyle}>BlueGuard citizen reports</strong>
          <div style={legendItemsStyle}>
            {[
              ['High pollution', '#dc2626'],
              ['Medium pollution', '#f97316'],
              ['Low pollution', '#eab308'],
              ['Pending review', '#60a5fa']
            ].map(([label, color]) => (
              <span key={label} style={legendItemStyle}>
                <i style={{ ...legendSwatchStyle, background: color, borderRadius: '50%' }} />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {error && <p style={messageStyle}>{error}</p>}
      {!error && reports.length === 0 && <p style={messageStyle}>No active BlueGuard pollution reports are available yet.</p>}
      <div style={layerControlsStyle}>
        <strong>Map layers</strong>
        <label style={layerToggleStyle}>
          <input
            type="checkbox"
            checked={showHistorical}
            onChange={(event) => setShowHistorical(event.target.checked)}
          />
          EEA historical assessment areas ({historicalAreas.length})
        </label>
      </div>
      <div style={{ height: '520px', borderRadius: '14px', overflow: 'hidden', border: '1px solid rgba(0, 204, 255, 0.35)' }}>
        <MapContainer key={`${center[0]}-${center[1]}-${zoom}`} center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {showHistorical && historicalAreas.map((feature, featureIndex) => {
            const assessmentClass = feature.properties.assessmentClass || 'UNCLASSIFIED';
            const isBadArea = assessmentClass === 'Bad';
            const isSelectedArea = Boolean(
              searchLocation &&
              feature.geometry.coordinates.some((polygon) =>
                polygon.some((ring) => {
                  const longitudes = ring.map(([longitude]) => longitude);
                  const latitudes = ring.map(([, latitude]) => latitude);
                  return (
                    searchLocation.longitude >= Math.min(...longitudes) &&
                    searchLocation.longitude <= Math.max(...longitudes) &&
                    searchLocation.latitude >= Math.min(...latitudes) &&
                    searchLocation.latitude <= Math.max(...latitudes)
                  );
                })
              )
            );
            const positions = feature.geometry.coordinates.map((polygon) =>
              polygon.map((ring) =>
                ring.map(([longitude, latitude]) => [latitude, longitude] as LatLngExpression)
              )
            );
            return (
              <Polygon
                key={feature.properties.GRIDCODE || feature.id || featureIndex}
                positions={positions as unknown as LatLngExpression[]}
                pathOptions={{
                  color: isSelectedArea && isBadArea
                    ? '#ff2020'
                    : historicalColors[assessmentClass] || historicalColors.UNCLASSIFIED,
                  fillColor: isBadArea ? '#ef4444' : historicalColors[assessmentClass] || historicalColors.UNCLASSIFIED,
                  fillOpacity: isBadArea ? 0.52 : isSelectedArea ? 0.44 : 0.28,
                  opacity: isSelectedArea ? 1 : isBadArea ? 0.95 : 0.8,
                  weight: isSelectedArea && isBadArea ? 3 : isBadArea ? 2 : 1
                }}
              >
                <Popup>
                  <strong>EEA Historical Assessment</strong>
                  <br />Not a BlueGuard report
                  <br />Class: {assessmentClass}
                  <br />Area: {feature.properties.Area_km2?.toLocaleString()} km²
                  <br />Grid: {feature.properties.GRIDCODE || 'Unknown'}
                </Popup>
              </Polygon>
            );
          })}
          {searchLocation && (
            <>
              <Circle
                center={[searchLocation.latitude, searchLocation.longitude]}
                radius={25000}
                pathOptions={{
                  color: '#62dff3',
                  fillColor: '#62dff3',
                  fillOpacity: 0.08,
                  opacity: 0.9,
                  weight: 2,
                  dashArray: '6 6'
                }}
              >
                <Popup>
                  <strong>Searched area</strong>
                  <br />{searchLocation.name}
                  <br />25 km search radius
                </Popup>
              </Circle>
              <Marker position={[searchLocation.latitude, searchLocation.longitude]}>
                <Popup>
                  <strong>{searchLocation.name}</strong>
                  <br />Latitude: {searchLocation.latitude.toFixed(5)}
                  <br />Longitude: {searchLocation.longitude.toFixed(5)}
                </Popup>
              </Marker>
            </>
          )}
          {reports.map((report) => {
            const [longitude, latitude] = report.location.coordinates;
            const position: LatLngExpression = [latitude, longitude];
            const markerColor = report.status === 'PENDING'
              ? '#60a5fa'
              : report.severity === 'HIGH'
                ? '#dc2626'
                : report.severity === 'MEDIUM'
                  ? '#f97316'
                  : '#eab308';
            return (
              <CircleMarker
                key={report._id}
                center={position}
                radius={report.severity === 'HIGH' ? 11 : report.severity === 'MEDIUM' ? 9 : 7}
                pathOptions={{
                  color: '#ffffff',
                  fillColor: markerColor,
                  fillOpacity: 0.95,
                  opacity: 1,
                  weight: 2
                }}
              >
                <Popup>
                  <strong>{report.userConfirmedType || report.pollutionType}</strong>
                  <br />Severity: {report.severity}
                  <br />Status: {report.status}
                  <br />BlueGuard citizen report
                  <br />Reported: {new Date(report.createdAt).toLocaleDateString()}
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
    </section>
  );
}

const messageStyle = {
  padding: '1rem',
  borderRadius: '10px',
  background: 'rgba(0, 25, 55, 0.85)',
  border: '1px solid rgba(0, 204, 255, 0.35)',
  color: '#b8e8ff'
};

const layerControlsStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '1rem',
  marginBottom: '0.75rem',
  padding: '0.75rem 1rem',
  borderRadius: '10px',
  border: '1px solid rgba(0, 204, 255, 0.35)',
  background: 'rgba(0, 25, 55, 0.85)',
  color: '#dff7fb'
};

const layerToggleStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  color: '#b8e8ff',
  fontSize: '0.9rem'
};

const searchBarStyle = {
  display: 'flex',
  alignItems: 'flex-end',
  gap: '0.75rem',
  marginBottom: '0.75rem',
  padding: '0.75rem',
  borderRadius: '10px',
  border: '1px solid rgba(0, 204, 255, 0.35)',
  background: 'rgba(0, 25, 55, 0.85)'
};

const searchInputStyle = {
  width: '100%',
  height: '44px',
  boxSizing: 'border-box' as const,
  borderRadius: '8px',
  border: '1px solid rgba(98, 223, 243, 0.34)',
  padding: '0 12px',
  background: 'rgba(0, 20, 45, 0.88)',
  color: '#effcff',
  outline: 'none'
};

const searchButtonStyle = {
  height: '44px',
  border: '1px solid #62dff3',
  borderRadius: '8px',
  padding: '0 16px',
  background: 'linear-gradient(135deg, #20a8c4, #08759c)',
  color: '#ffffff',
  fontWeight: 800,
  whiteSpace: 'nowrap' as const
};

const searchStatusStyle = {
  margin: '0 0 0.75rem',
  color: '#b8e8ff'
};

const areaSummaryStyle = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap' as const,
  gap: '0.75rem',
  marginBottom: '0.75rem',
  padding: '0.75rem 1rem',
  borderRadius: '10px',
  border: '1px solid rgba(98, 223, 243, 0.28)',
  background: 'rgba(20, 93, 112, 0.18)',
  color: '#dff7fb'
};

const legendItemStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  color: '#b8e8ff'
};

const mapLegendGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
  gap: '0.75rem',
  marginBottom: '0.75rem'
};

const mapLegendPartStyle = {
  minWidth: 0,
  display: 'grid',
  gap: '0.65rem',
  padding: '0.75rem 1rem',
  borderRadius: '10px',
  border: '1px solid rgba(0, 204, 255, 0.25)',
  background: 'rgba(0, 25, 55, 0.72)',
};

const legendTitleStyle = {
  color: '#dff7fb',
  fontSize: '0.82rem'
};

const legendItemsStyle = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap' as const,
  gap: '0.55rem 0.8rem'
};

const legendSwatchStyle = {
  width: '12px',
  height: '12px',
  display: 'inline-block',
  border: '1px solid rgba(255, 255, 255, 0.42)',
  borderRadius: '3px'
};
