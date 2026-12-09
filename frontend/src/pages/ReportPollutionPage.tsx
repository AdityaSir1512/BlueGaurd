import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';
const resolveImageUrl = (imageUrl: string) => new URL(imageUrl, `${API_URL.replace(/\/+$/, '')}/`).toString();

interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface AIAdvisory {
  status: 'available' | 'unavailable';
  prediction: string | null;
  confidence: number | null;
  modelVersion: string | null;
  aiSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  aiEnvironment: 'MARINE_WATER' | 'BEACH' | 'SHORELINE' | null;
  advisoryAreaStatus: 'HIGH' | 'GOOD' | 'MOD' | 'POOR' | 'BAD' | 'UNCLASSIFIED' | null;
  verificationRecommendation: 'HUMAN_REVIEW_REQUIRED' | null;
  boundingBoxes: BoundingBox[];
  message?: string;
}

export function ReportPollutionPage() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadedImageUrl, setUploadedImageUrl] = useState('');
  const [previewSize, setPreviewSize] = useState<{ width: number; height: number } | null>(null);
  const [environment, setEnvironment] = useState<'MARINE_WATER' | 'BEACH' | 'SHORELINE'>('MARINE_WATER');
  const [pollutionType, setPollutionType] = useState('PLASTIC_WASTE');
  const [severity, setSeverity] = useState('MEDIUM');
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [aiAdvisory, setAIAdvisory] = useState<AIAdvisory | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [isRetryingAI, setIsRetryingAI] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const previewObjectUrl = useRef('');

  useEffect(() => {
    return () => {
      if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
    };
  }, []);

  const classifyImage = useCallback(async (url: string): Promise<AIAdvisory | null> => {
    if (!url.trim()) return null;
    setIsAnalyzing(true);
    try {
      const response = await fetch(`${API_URL}/api/ai/classify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: url, environment })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || result.message || 'AI analysis unavailable');

      const boxes = Array.isArray(result.boundingBoxes)
        ? result.boundingBoxes.filter((box: BoundingBox) =>
            Number.isFinite(box.x1) && Number.isFinite(box.y1) &&
            Number.isFinite(box.x2) && Number.isFinite(box.y2))
        : [];

      const advisory: AIAdvisory = {
        status: result.status === 'available' ? 'available' : 'unavailable',
        prediction: typeof result.prediction === 'string' ? result.prediction : null,
        confidence: typeof result.confidence === 'number' ? result.confidence : null,
        modelVersion: typeof result.modelVersion === 'string' ? result.modelVersion : null,
        aiSeverity: ['LOW', 'MEDIUM', 'HIGH'].includes(result.aiSeverity) ? result.aiSeverity : null,
        aiEnvironment: ['MARINE_WATER', 'BEACH', 'SHORELINE'].includes(result.environment)
          ? result.environment
          : environment,
        advisoryAreaStatus: ['HIGH', 'GOOD', 'MOD', 'POOR', 'BAD', 'UNCLASSIFIED'].includes(result.advisoryAreaStatus)
          ? result.advisoryAreaStatus
          : null,
        verificationRecommendation: result.verificationRecommendation === 'HUMAN_REVIEW_REQUIRED'
          ? 'HUMAN_REVIEW_REQUIRED'
          : null,
        boundingBoxes: boxes,
        message: typeof result.message === 'string' ? result.message : undefined
      };
      setAIAdvisory(advisory);
      return advisory;
    } catch (error) {
      const unavailable: AIAdvisory = {
        status: 'unavailable',
        prediction: null,
        confidence: null,
        modelVersion: null,
        aiSeverity: null,
        aiEnvironment: environment,
        advisoryAreaStatus: null,
        verificationRecommendation: 'HUMAN_REVIEW_REQUIRED',
        boundingBoxes: [],
        message: error instanceof Error ? error.message : 'AI analysis unavailable'
      };
      setAIAdvisory(unavailable);
      return unavailable;
    } finally {
      setIsAnalyzing(false);
    }
  }, [environment]);

  useEffect(() => {
    if (!imageUrl.trim()) return;
    try {
      const url = new URL(imageUrl);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    } catch {
      return;
    }
    if (!previewObjectUrl.current) {
      setPreviewUrl(imageUrl);
    }
    setPreviewSize(null);
    setAIAdvisory(null);
    const timer = window.setTimeout(() => void classifyImage(imageUrl), 500);
    return () => window.clearTimeout(timer);
  }, [imageUrl, classifyImage]);

  useEffect(() => {
    if (aiAdvisory?.aiSeverity) {
      setSeverity(aiAdvisory.aiSeverity);
    }
  }, [aiAdvisory]);

  const chooseCameraPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setImageFile(file);
    setImageUrl('');
    setUploadedImageUrl('');
    setAIAdvisory(null);
    setPreviewSize(null);
    if (previewObjectUrl.current) URL.revokeObjectURL(previewObjectUrl.current);
    previewObjectUrl.current = file ? URL.createObjectURL(file) : '';
    setPreviewUrl(previewObjectUrl.current);

    if (!file) return;
    try {
      setIsAnalyzing(true);
      const form = new FormData();
      form.append('image', file);
      const uploadResponse = await fetch(`${API_URL}/api/uploads`, {
        method: 'POST',
        body: form
      });
      const uploadResult = await uploadResponse.json();
      if (!uploadResponse.ok) throw new Error(uploadResult.error || 'Image upload failed');

      const serverImageUrl = resolveImageUrl(uploadResult.imageUrl);
      setUploadedImageUrl(serverImageUrl);
      setImageUrl(serverImageUrl);
      await classifyImage(serverImageUrl);
    } catch (error) {
      setAIAdvisory({
        status: 'unavailable',
        prediction: null,
        confidence: null,
        modelVersion: null,
        aiSeverity: null,
        aiEnvironment: environment,
        advisoryAreaStatus: null,
        verificationRecommendation: 'HUMAN_REVIEW_REQUIRED',
        boundingBoxes: [],
        message: error instanceof Error ? error.message : 'Image upload or AI analysis failed'
      });
      setIsAnalyzing(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMessage('Geolocation is not supported by this browser.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setIsLocating(false);
        setMessage('Current location captured.');
      },
      () => {
        setIsLocating(false);
        setMessage('Could not access your location. Enter coordinates manually or allow location permission.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const retryAI = async () => {
    if (!previewUrl) return;
    setIsRetryingAI(true);
    const targetUrl = uploadedImageUrl || imageUrl.trim();
    if (targetUrl) await classifyImage(targetUrl);
    setIsRetryingAI(false);
  };

  const submitReport = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);

    try {
      let reportImageUrl = imageUrl.trim();
      if (uploadedImageUrl) {
        reportImageUrl = uploadedImageUrl;
      } else if (imageFile) {
        const form = new FormData();
        form.append('image', imageFile);
        const uploadResponse = await fetch(`${API_URL}/api/uploads`, {
          method: 'POST',
          body: form
        });
        const uploadResult = await uploadResponse.json();
        if (!uploadResponse.ok) throw new Error(uploadResult.error || 'Image upload failed');
        reportImageUrl = resolveImageUrl(uploadResult.imageUrl);
      }
      if (!reportImageUrl) throw new Error('Take or choose a photo, or provide an image URL');

      const advisory = await classifyImage(reportImageUrl);

      const latitudeNumber = Number(latitude);
      const longitudeNumber = Number(longitude);
      if (!Number.isFinite(latitudeNumber) || !Number.isFinite(longitudeNumber) ||
          latitudeNumber < -90 || latitudeNumber > 90 ||
          longitudeNumber < -180 || longitudeNumber > 180) {
        throw new Error('Capture or enter a valid latitude and longitude');
      }

      const response = await fetch(`${API_URL}/api/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: reportImageUrl,
          pollutionType,
          userConfirmedType: pollutionType,
          environment,
          aiPrediction: advisory?.prediction || undefined,
          aiConfidence: advisory?.confidence ?? undefined,
          aiModelVersion: advisory?.modelVersion || undefined,
          aiSeverity: advisory?.aiSeverity || undefined,
          aiEnvironment: advisory?.aiEnvironment || environment,
          advisoryAreaStatus: advisory?.advisoryAreaStatus || undefined,
          severity,
          description,
          location: {
            type: 'Point',
            coordinates: [longitudeNumber, latitudeNumber]
          }
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Report submission failed');
      setMessage('Report submitted successfully and is pending administrator verification.');
      setImageFile(null);
      setImageUrl('');
      setUploadedImageUrl('');
      setPreviewUrl('');
      setPreviewSize(null);
      setAIAdvisory(null);
      setDescription('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Report submission failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="feature-page report-page">
      <div className="feature-heading">
        <p className="feature-kicker">COMMUNITY REPORT</p>
        <h2>Report Marine Pollution</h2>
        <p>Capture litter in marine water, on a beach, or along a shoreline.</p>
      </div>

      <form onSubmit={submitReport} className="report-grid">
        <div className="report-main">
          <div className="evidence-panel">
            <div className="panel-heading">
              <div>
                <span className="step-label">01</span>
                <h3>Capture evidence</h3>
              </div>
              {previewUrl && <span className="ready-badge">Photo ready</span>}
            </div>

            <label className="camera-drop">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={chooseCameraPhoto}
              />
              {previewUrl ? (
                <div className="image-preview">
                  <img
                    src={previewUrl}
                    alt="Pollution evidence"
                    onLoad={(event) => {
                      const image = event.currentTarget;
                      setPreviewSize({ width: image.naturalWidth, height: image.naturalHeight });
                    }}
                  />
                  {previewSize && aiAdvisory && (aiAdvisory.boundingBoxes?.length || 0) > 0 && (
                    <svg
                      viewBox={`0 0 ${previewSize.width} ${previewSize.height}`}
                      preserveAspectRatio="none"
                      aria-label="AI advisory boxes"
                    >
                      {aiAdvisory.boundingBoxes.map((box, index) => (
                        <rect
                          key={`${box.x1}-${box.y1}-${index}`}
                          x={box.x1}
                          y={box.y1}
                          width={Math.max(0, box.x2 - box.x1)}
                          height={Math.max(0, box.y2 - box.y1)}
                          fill="rgba(0, 204, 255, 0.08)"
                          stroke="#62dff3"
                          strokeWidth={Math.max(2, previewSize.width / 300)}
                        />
                      ))}
                    </svg>
                  )}
                </div>
              ) : (
                <div className="camera-empty">
                  <span className="camera-icon">◎</span>
                  <strong>Open camera or choose a photo</strong>
                  <small>JPEG, PNG or WebP · Maximum 5 MB</small>
                </div>
              )}
            </label>

            <label className="form-label">
              Or use an image URL
              <input
                className="ocean-input"
                type="url"
                placeholder="https://example.com/pollution-photo.jpg"
                value={imageUrl}
                onChange={(event) => {
                  setImageUrl(event.target.value);
                  setImageFile(null);
                }}
              />
            </label>
          </div>

          {previewUrl && (
            <div className="ai-advisory">
              <div className="advisory-heading">
                <span>AI advisory detection</span>
                <span className="advisory-status">{isAnalyzing ? 'Analyzing' : aiAdvisory?.status === 'available' ? 'Suggestion ready' : 'Unavailable'}</span>
              </div>
              {isAnalyzing ? (
                <p>Analyzing the image. This result is not a verification.</p>
              ) : aiAdvisory?.status === 'available' ? (
                <div className="advisory-values">
                  <div><small>Predicted class</small><strong>{aiAdvisory.prediction || 'floating_litter'}</strong></div>
                  <div><small>Confidence</small><strong>{Math.round((aiAdvisory.confidence || 0) * 100)}%</strong></div>
                  <div><small>Model</small><strong>{aiAdvisory.modelVersion || 'Unknown'}</strong></div>
                  <div><small>Environment</small><strong>{aiAdvisory.aiEnvironment === 'MARINE_WATER' ? 'Marine water' : aiAdvisory.aiEnvironment === 'BEACH' ? 'Beach' : aiAdvisory.aiEnvironment === 'SHORELINE' ? 'Shoreline' : 'Not identified'}</strong></div>
                  <div><small>Advisory severity</small><strong>{aiAdvisory.aiSeverity || 'Not estimated'}</strong></div>
                  <div><small>Area status</small><strong>{aiAdvisory.advisoryAreaStatus || 'Unclassified'}</strong></div>
                </div>
              ) : (
                <p>{aiAdvisory?.message || 'AI analysis is unavailable. Your report can still be submitted for human review.'}</p>
              )}
              {aiAdvisory?.status === 'unavailable' && (
                <button
                  type="button"
                  className="ai-retry-button"
                  onClick={() => void retryAI()}
                  disabled={isRetryingAI}
                >
                  {isRetryingAI ? 'Retrying AI...' : 'Retry AI analysis'}
                </button>
              )}
              <small className="advisory-warning">Advisory only — human moderator confirmation is required.</small>
            </div>
          )}
        </div>

        <aside className="report-details">
          <div className="panel-heading">
            <div>
              <span className="step-label">02</span>
              <h3>Report details</h3>
            </div>
          </div>

          <label className="form-label">
            Observed environment
            <select
              className="ocean-input"
              value={environment}
              onChange={(event) =>
                setEnvironment(event.target.value as 'MARINE_WATER' | 'BEACH' | 'SHORELINE')
              }
            >
              <option value="MARINE_WATER">Marine water / open sea</option>
              <option value="BEACH">Beach</option>
              <option value="SHORELINE">Coastal shoreline</option>
            </select>
          </label>

          <label className="form-label">
            Litter type
            <select className="ocean-input" value={pollutionType} onChange={(event) => setPollutionType(event.target.value)}>
              <option value="PLASTIC_WASTE">Plastic waste</option>
              <option value="FISHING_WASTE">Fishing waste</option>
              <option value="OIL_CHEMICAL_LIKE">Oil / chemical-like pollution</option>
              <option value="GENERAL_WASTE">General waste</option>
              <option value="OTHER_UNKNOWN">Other / unknown</option>
            </select>
          </label>

          <label className="form-label">
            Severity
            <select className="ocean-input" value={severity} onChange={(event) => setSeverity(event.target.value)}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </label>

          <label className="form-label">
            Description
            <textarea
              className="ocean-input"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the location and visible litter..."
              maxLength={2000}
              rows={4}
            />
          </label>

          <div className="location-heading">
            <span>Location</span>
            <button type="button" onClick={useCurrentLocation} disabled={isLocating}>
              {isLocating ? 'Getting location...' : 'Use current location'}
            </button>
          </div>
          <div className="coordinate-grid">
            <label className="form-label">
              Latitude
              <input className="ocean-input" type="number" min="-90" max="90" step="any" value={latitude} onChange={(event) => setLatitude(event.target.value)} required />
            </label>
            <label className="form-label">
              Longitude
              <input className="ocean-input" type="number" min="-180" max="180" step="any" value={longitude} onChange={(event) => setLongitude(event.target.value)} required />
            </label>
          </div>

          <button className="submit-ocean-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Submitting report...' : 'Submit pollution report'}
          </button>
        </aside>
      </form>

      {message && <div className="page-message">{message}</div>}
    </section>
  );
}
