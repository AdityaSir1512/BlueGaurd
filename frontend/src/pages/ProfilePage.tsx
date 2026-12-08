import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';
const TOKEN_KEY = 'blueguard_access_token';
const GUEST_KEY = 'blueguard_guest';

type UserProfile = {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN';
  displayName?: string;
};

type UserReport = {
  _id: string;
  pollutionType: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'RESOLVED';
  location: { type: 'Point'; coordinates: [number, number] };
  createdAt: string;
};

export function ProfilePage() {
  const [token] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [reports, setReports] = useState<UserReport[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API_URL}/api/auth/me`, { headers }).then((response) => response.json()),
      fetch(`${API_URL}/api/reports/my`, { headers }).then((response) => response.json())
    ])
      .then(([profileResult, reportResult]) => {
        if (profileResult.user) {
          setProfile(profileResult.user);
          setDisplayName(profileResult.user.displayName || '');
          setEmail(profileResult.user.email || '');
        }
        if (Array.isArray(reportResult)) setReports(reportResult);
      })
      .catch(() => setError('Unable to load profile information.'));
  }, [token]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setIsSaving(true);
    try {
      const body: Record<string, string> = { displayName, email };
      if (password) body.password = password;
      const response = await fetch(`${API_URL}/api/auth/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to update profile');
      setProfile(result.user);
      setPassword('');
      setNotice('Profile updated successfully.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  if (!token) {
    return (
      <section className="feature-page profile-page">
        <div className="profile-empty">
          <p className="feature-kicker">ACCOUNT PROFILE</p>
          <h2>Sign in to view your reports</h2>
          <p>Guest submissions are not linked to a personal profile.</p>
          {localStorage.getItem(GUEST_KEY) && (
            <button type="button" onClick={() => window.location.reload()}>
              Return to sign in
            </button>
          )}
        </div>
      </section>
    );
  }

  const statusCounts = reports.reduce<Record<string, number>>((counts, report) => {
    counts[report.status] = (counts[report.status] || 0) + 1;
    return counts;
  }, {});

  return (
    <section className="feature-page profile-page">
      <div className="feature-heading">
        <p className="feature-kicker">YOUR ACCOUNT</p>
        <h2>Profile dashboard</h2>
        <p>Manage account details and review submitted pollution locations.</p>
      </div>

      <div className="profile-grid">
        <aside className="profile-summary">
          <div className="profile-avatar">
            {(profile?.displayName || profile?.email || 'BG').charAt(0).toUpperCase()}
          </div>
          <h3>{profile?.displayName || 'BlueGuard member'}</h3>
          <p>{profile?.email}</p>
          <span className="profile-role">{profile?.role || 'USER'}</span>

          <div className="profile-stat">
            <strong>{reports.length}</strong>
            <span>Reports submitted</span>
          </div>
          <div className="profile-status-grid">
            {(['PENDING', 'VERIFIED', 'REJECTED', 'RESOLVED'] as const).map((status) => (
              <div key={status}>
                <strong>{statusCounts[status] || 0}</strong>
                <span>{status.toLowerCase()}</span>
              </div>
            ))}
          </div>
        </aside>

        <div className="profile-content">
          <form className="profile-settings" onSubmit={saveProfile}>
            <div className="panel-heading">
              <div>
                <span className="step-label">01</span>
                <h3>Account details</h3>
              </div>
            </div>
            <div className="profile-fields">
              <label className="form-label">
                Display name
                <input
                  className="ocean-input"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={100}
                  placeholder="Your name"
                />
              </label>
              <label className="form-label">
                Email address
                <input
                  className="ocean-input"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              <label className="form-label">
                New password
                <input
                  className="ocean-input"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  placeholder="Leave blank to keep current password"
                  autoComplete="new-password"
                />
              </label>
            </div>
            {error && <p className="page-message profile-error">{error}</p>}
            {notice && <p className="page-message profile-notice">{notice}</p>}
            <button className="submit-ocean-button" type="submit" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save profile'}
            </button>
          </form>

          <div className="profile-reports">
            <div className="panel-heading">
              <div>
                <span className="step-label">02</span>
                <h3>Submitted locations</h3>
              </div>
              <span className="ready-badge">{reports.length} total</span>
            </div>
            {reports.length === 0 ? (
              <p className="profile-empty-list">No reports submitted from this account yet.</p>
            ) : (
              <div className="profile-report-list">
                {reports.map((report) => (
                  <article key={report._id}>
                    <div>
                      <strong>{report.pollutionType.replaceAll('_', ' ')}</strong>
                      <span>{report.status}</span>
                    </div>
                    <p>
                      {report.location.coordinates[1].toFixed(5)}, {report.location.coordinates[0].toFixed(5)}
                    </p>
                    <small>
                      Severity: {report.severity} · {new Date(report.createdAt).toLocaleDateString()}
                    </small>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
