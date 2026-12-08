import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';
const TOKEN_KEY = 'blueguard_access_token';

type AdminReport = {
  _id: string;
  pollutionType: string;
  userConfirmedType: string;
  severity: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'RESOLVED';
  description?: string;
  imageUrl: string;
  createdAt: string;
  location: { coordinates: [number, number] };
  aiPrediction?: string;
  aiConfidence?: number;
  aiModelVersion?: string;
  aiSeverity?: 'LOW' | 'MEDIUM' | 'HIGH';
  aiEnvironment?: 'MARINE_WATER' | 'BEACH' | 'SHORELINE';
  advisoryAreaStatus?: 'HIGH' | 'GOOD' | 'MOD' | 'POOR' | 'BAD' | 'UNCLASSIFIED';
  verificationRecommendation?: 'HUMAN_REVIEW_REQUIRED';
};

export function AdminPage() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'VERIFIED' | 'REJECTED' | 'RESOLVED'>('PENDING');

  const loadReports = () => {
    if (!token) return;
    setError(null);
    fetch(`${API_URL}/api/admin/reports?status=${statusFilter}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to load admin reports');
        return result as AdminReport[];
      })
      .then(setReports)
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load admin reports'));
  };

  useEffect(() => {
    if (token) loadReports();
  }, [token, statusFilter]);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSigningIn(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Admin sign-in failed');
      localStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token);
      setPassword('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Admin sign-in failed');
    } finally {
      setIsSigningIn(false);
    }
  };

  const moderate = async (reportId: string, action: 'verify' | 'reject' | 'resolve') => {
    const response = await fetch(`${API_URL}/api/admin/reports/${reportId}/${action}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ note: `Reviewed in BlueGuard admin dashboard: ${action}` })
    });
    if (!response.ok) {
      const result = await response.json();
      setError(result.error || 'Moderation failed');
      return;
    }
    setReports((currentReports) => currentReports.filter((report) => report._id !== reportId));
  };

  return (
    <section style={{ maxWidth: '1000px', margin: '2rem auto', color: '#ffffff' }}>
      <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>Admin Review</h2>
        <p style={{ color: '#b8e8ff' }}>Review user reports before they appear on the public map and analytics.</p>
      </div>
      {!token ? (
        <form onSubmit={signIn} style={{ ...cardStyle, maxWidth: '520px', margin: '0 auto' }}>
          <h3>Admin Sign-In</h3>
          <p style={{ color: '#b8e8ff' }}>Sign in with an administrator account to review pending reports.</p>
          {error && <p style={messageStyle}>{error}</p>}
          <label style={labelStyle}>
            Email
            <input
              style={inputStyle}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label style={labelStyle}>
            Password
            <input
              style={inputStyle}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button type="submit" style={verifyButtonStyle} disabled={isSigningIn}>
            {isSigningIn ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      ) : (
        <>
      {error && <p style={messageStyle}>{error}</p>}
      <div style={statusTabsStyle}>
        {(['PENDING', 'VERIFIED', 'REJECTED', 'RESOLVED'] as const).map((status) => (
          <button
            type="button"
            key={status}
            style={{
              ...statusTabStyle,
              ...(statusFilter === status ? activeStatusTabStyle : {})
            }}
            onClick={() => setStatusFilter(status)}
          >
            {status.charAt(0) + status.slice(1).toLowerCase()}
          </button>
        ))}
      </div>
      {reports.length === 0 && !error && <p style={messageStyle}>No {statusFilter.toLowerCase()} reports found.</p>}
      <div style={{ display: 'grid', gap: '1rem' }}>
        {reports.map((report) => (
          <article key={report._id} style={cardStyle}>
            <div>
              <h3>{report.userConfirmedType || report.pollutionType}</h3>
              <p style={{ color: '#b8e8ff' }}>Severity: {report.severity}</p>
              <p style={{ color: '#b8e8ff' }}>{report.description || 'No description provided.'}</p>
              <p style={{ color: '#b8e8ff' }}>Coordinates: {report.location.coordinates[1]}, {report.location.coordinates[0]}</p>
              {report.aiPrediction || report.aiConfidence !== undefined || report.aiModelVersion ? (
                <div style={aiBadgeStyle}>
                  <strong>AI Advisory Detection</strong>
                  <span>Predicted: {report.aiPrediction || 'Unspecified'}</span>
                  {report.aiConfidence !== undefined && (
                    <span>Confidence: {Math.round(report.aiConfidence * 100)}%</span>
                  )}
                  {report.aiModelVersion && <span>Model: {report.aiModelVersion}</span>}
                  {report.aiEnvironment && (
                    <span>
                      Environment: {report.aiEnvironment === 'MARINE_WATER'
                        ? 'Marine water'
                        : report.aiEnvironment === 'BEACH'
                          ? 'Beach'
                          : 'Shoreline'}
                    </span>
                  )}
                  {report.aiSeverity && <span>Advisory severity: {report.aiSeverity}</span>}
                  {report.advisoryAreaStatus && <span>Advisory area status: {report.advisoryAreaStatus}</span>}
                  <span>Suggestion only — human review required</span>
                </div>
              ) : (
                <div style={aiBadgeStyle}>
                  <strong>AI Advisory Detection</strong>
                  <span>No AI suggestion was stored</span>
                </div>
              )}
              <a href={report.imageUrl} target="_blank" rel="noreferrer" style={{ color: '#7fe7ff' }}>Inspect evidence image</a>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              {report.status === 'PENDING' && (
                <>
                  <button style={verifyButtonStyle} onClick={() => moderate(report._id, 'verify')}>Verify</button>
                  <button style={rejectButtonStyle} onClick={() => moderate(report._id, 'reject')}>Reject</button>
                </>
              )}
              {report.status === 'VERIFIED' && (
                <button style={verifyButtonStyle} onClick={() => moderate(report._id, 'resolve')}>Mark resolved</button>
              )}
            </div>
          </article>
        ))}
      </div>
        </>
      )}
    </section>
  );
}

const cardStyle = { display: 'grid', gap: '1rem', background: 'rgba(0, 25, 55, 0.85)', border: '1px solid rgba(0, 204, 255, 0.35)', borderRadius: '14px', padding: '1.25rem' };
const messageStyle = { background: 'rgba(0, 25, 55, 0.85)', border: '1px solid rgba(255, 210, 138, 0.45)', borderRadius: '10px', padding: '1rem', color: '#ffd28a' };
const verifyButtonStyle = { border: 'none', borderRadius: '8px', padding: '0.75rem 1.25rem', background: '#18a878', color: '#ffffff', cursor: 'pointer' };
const rejectButtonStyle = { border: 'none', borderRadius: '8px', padding: '0.75rem 1.25rem', background: '#c34b5d', color: '#ffffff', cursor: 'pointer' };
const labelStyle = { display: 'grid', gap: '0.45rem', color: '#b8e8ff' };
const inputStyle = {
  width: '100%',
  boxSizing: 'border-box' as const,
  padding: '0.8rem',
  borderRadius: '8px',
  border: '1px solid rgba(0, 204, 255, 0.35)',
  background: 'rgba(0, 20, 45, 0.75)',
  color: '#ffffff',
  fontSize: '1rem'
};
const aiBadgeStyle = {
  display: 'grid',
  gap: '0.25rem',
  margin: '0.75rem 0',
  padding: '0.75rem',
  borderRadius: '8px',
  border: '1px solid rgba(255, 210, 138, 0.45)',
  background: 'rgba(255, 210, 138, 0.08)',
  color: '#ffd28a',
  maxWidth: '420px'
};
const statusTabsStyle = {
  display: 'flex',
  gap: '0.5rem',
  flexWrap: 'wrap' as const,
  marginBottom: '1rem'
};
const statusTabStyle = {
  border: '1px solid rgba(98, 223, 243, 0.28)',
  borderRadius: '8px',
  padding: '0.65rem 0.9rem',
  background: 'rgba(0, 38, 78, 0.58)',
  color: '#b8e8ff',
  cursor: 'pointer'
};
const activeStatusTabStyle = {
  background: 'linear-gradient(135deg, #20a8c4, #08759c)',
  color: '#ffffff',
  borderColor: '#62dff3'
};
