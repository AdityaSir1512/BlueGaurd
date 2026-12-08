import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { BlueFusionLogo } from './components/BlueFusionLogo';
import { ReportPollutionPage } from './pages/ReportPollutionPage';
import { PollutionMapPage } from './pages/PollutionMapPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AdminPage } from './pages/AdminPage';
import { ActionPage } from './pages/ActionPage';
import { HistoricalDataPage } from './pages/HistoricalDataPage';
import { RiskPage } from './pages/RiskPage';
import { ProfilePage } from './pages/ProfilePage';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';
const TOKEN_KEY = 'blueguard_access_token';
const GUEST_KEY = 'blueguard_guest';
const ROLE_KEY = 'blueguard_user_role';

const navItems = [
  { id: 'overview', label: 'Overview', icon: '⌂' },
  { id: 'report', label: 'Report Pollution', icon: '◎' },
  { id: 'map', label: 'Pollution Map', icon: '⌖' },
  { id: 'analytics', label: 'Analytics', icon: '▥' },
  { id: 'action', label: 'Awareness', icon: '◉' },
  { id: 'historical', label: 'Historical Data', icon: '◫' },
  { id: 'risk', label: 'Potential Risk', icon: '△' },
  { id: 'profile', label: 'Profile', icon: '◉' }
];

const adminNavItem = { id: 'admin', label: 'Admin Review', icon: '✓' };

function App() {
  const [activeSection, setActiveSection] = useState('overview');
  const [startupPhase, setStartupPhase] = useState<'splash' | 'welcome' | 'reset' | 'site'>('splash');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [userRole, setUserRole] = useState<'USER' | 'ADMIN'>(() =>
    localStorage.getItem(ROLE_KEY) === 'ADMIN' ? 'ADMIN' : 'USER'
  );

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('resetToken');
    if (token) {
      setResetToken(token);
      setStartupPhase('reset');
      return;
    }
    const splashTimer = window.setTimeout(() => {
      setStartupPhase('welcome');
    }, 1800);
    return () => window.clearTimeout(splashTimer);
  }, []);

  const authenticate = async (event: FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthNotice('');
    setIsAuthenticating(true);
    try {
      if (authMode === 'forgot') {
        const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to send password reset email');
        setAuthError('');
        setPassword('');
        setEmail('');
        setAuthMode('login');
        setAuthNotice(result.message || 'Password reset email sent.');
        return;
      }
      const response = await fetch(`${API_URL}/api/auth/${authMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Authentication failed');
      localStorage.setItem(TOKEN_KEY, result.token);
      localStorage.setItem(ROLE_KEY, result.user?.role || 'USER');
      localStorage.removeItem(GUEST_KEY);
      setUserRole(result.user?.role === 'ADMIN' ? 'ADMIN' : 'USER');
      setStartupPhase('site');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Authentication failed');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const continueAsGuest = () => {
    localStorage.setItem(GUEST_KEY, 'true');
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
    setUserRole('USER');
    setStartupPhase('site');
  };

  const resetPassword = async (event: FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthNotice('');
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setIsAuthenticating(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to reset password');
      window.history.replaceState({}, '', window.location.pathname);
      setResetToken('');
      setPassword('');
      setConfirmPassword('');
      setAuthMode('login');
      setAuthNotice(result.message || 'Password reset successfully.');
      setStartupPhase('welcome');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to reset password');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const signOut = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(GUEST_KEY);
    localStorage.removeItem(ROLE_KEY);
    setUserRole('USER');
    setActiveSection('overview');
    setStartupPhase('welcome');
  };

  const visibleNavItems = userRole === 'ADMIN'
    ? [
        ...navItems.filter((item) => item.id !== 'action').slice(0, 4),
        adminNavItem,
        ...navItems.filter((item) => item.id !== 'action').slice(4)
      ]
    : navItems;
  const activeLabel = visibleNavItems.find((item) => item.id === activeSection)?.label || 'Overview';

  const renderSection = () => {
    if (activeSection === 'report') return <ReportPollutionPage />;
    if (activeSection === 'map') return <PollutionMapPage />;
    if (activeSection === 'analytics') return <AnalyticsPage />;
    if (activeSection === 'admin' && userRole === 'ADMIN') return <AdminPage />;
    if (activeSection === 'action') return <ActionPage />;
    if (activeSection === 'historical') return <HistoricalDataPage />;
    if (activeSection === 'risk') return <RiskPage />;
    if (activeSection === 'profile') return <ProfilePage />;

    return (
      <div className="overview ocean-page">
        <section className="hero-section">
          <div className="hero-copy">
            <p className="ocean-eyebrow">AI-POWERED MARINE MONITORING</p>
            <h1>Protecting our oceans,<br /><span>one report at a time.</span></h1>
            <p className="hero-description">
              Detect floating marine litter, submit geo-tagged observations,
              and help experts verify evidence across the BlueGuard network.
            </p>
            <div className="hero-actions">
              <button className="hero-primary" onClick={() => setActiveSection('report')}>
                Submit a report
              </button>
              <button className="hero-secondary" onClick={() => setActiveSection('map')}>
                Explore the map
              </button>
            </div>
          </div>
          <div className="ocean-visual" aria-hidden="true">
            <div className="globe-ring ring-one" />
            <div className="globe-ring ring-two" />
            <div className="globe-core">
              <div className="wave wave-back" />
              <div className="wave wave-front" />
              <span className="globe-spark spark-one" />
              <span className="globe-spark spark-two" />
              <span className="globe-spark spark-three" />
            </div>
          </div>
        </section>

        <section className="impact-grid" aria-label="Platform summary">
          {[
            ['01', 'Community Reports', 'Geo-tagged marine litter evidence', 'RP'],
            ['02', 'AI Advisory', 'YOLO detections require human review', 'AI'],
            ['03', 'Verified Map', 'Public reports after moderation', 'MAP'],
            ['04', 'Marine Data', 'Historical and biodiversity context', 'DATA']
          ].map(([number, title, text, code]) => (
            <article className="impact-card" key={number}>
              <div className="impact-card-top">
                <span className="impact-number">{number}</span>
                <span className="impact-code">{code}</span>
              </div>
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </section>

        <section className="activity-panel">
          <div className="activity-heading">
            <div>
              <p>BlueGuard workflow</p>
              <h2>From observation to verified evidence</h2>
            </div>
            <button className="text-action" onClick={() => setActiveSection('analytics')}>
              View analytics <span>→</span>
            </button>
          </div>
          <div className="workflow-track">
            {[
              ['1', 'Capture', 'Upload floating litter evidence'],
              ['2', 'Locate', 'Add longitude and latitude'],
              ['3', 'Detect', 'Review advisory AI boxes'],
              ['4', 'Moderate', 'Verify or reject a report'],
              ['5', 'Monitor', 'Display on the public map']
            ].map(([step, title, text]) => (
              <div className="workflow-step" key={step}>
                <span>{step}</span>
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  };

  return (
    startupPhase !== 'site' ? (
      <div className={`startup-screen startup-${startupPhase}`}>
        {startupPhase === 'splash' ? (
          <div className="startup-brand" aria-label="BlueGuard">
            <BlueFusionLogo size={88} />
            <div>
              <strong>BlueGuard</strong>
              <span>Floating Marine Litter Monitoring</span>
            </div>
          </div>
        ) : startupPhase === 'reset' ? (
          <div className="welcome-card">
            <div className="welcome-brand">
              <BlueFusionLogo size={64} />
              <div>
                <strong>BlueGuard</strong>
                <span>Reset account password</span>
              </div>
            </div>
            <div className="welcome-copy">
              <p>SECURE PASSWORD RESET</p>
              <h1>Choose a new password</h1>
            </div>
            <form className="welcome-auth" onSubmit={resetPassword}>
              <label>
                New password
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
              <label>
                Confirm password
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Repeat your new password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
              {authError && <p className="welcome-error">{authError}</p>}
              {authNotice && <p className="welcome-notice">{authNotice}</p>}
              <button className="welcome-primary" type="submit" disabled={isAuthenticating}>
                {isAuthenticating ? 'Updating password...' : 'Reset password'}
              </button>
            </form>
          </div>
        ) : (
          <div className="welcome-card">
            <div className="welcome-brand">
              <BlueFusionLogo size={64} />
              <div>
                <strong>BlueGuard</strong>
                <span>Floating Marine Litter Monitoring</span>
              </div>
            </div>

            <div className="welcome-copy">
              <p>WELCOME TO BLUEGUARD</p>
              <h1>Protecting coastal and marine environments</h1>
              <span>Choose how you want to continue.</span>
            </div>

            <form className="welcome-auth" onSubmit={authenticate}>
              <div className="auth-tabs" role="tablist" aria-label="Account access">
                <button
                  type="button"
                  className={authMode === 'login' ? 'active' : ''}
                  onClick={() => { setAuthMode('login'); setAuthError(''); }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={authMode === 'register' ? 'active' : ''}
                  onClick={() => { setAuthMode('register'); setAuthError(''); }}
                >
                  Register
                </button>
              </div>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com"
                  required
                  autoComplete="email"
                />
              </label>
              {authMode !== 'forgot' && (
                <label>
                  Password
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={authMode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                    minLength={8}
                    required
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                  />
                </label>
              )}
              {authMode === 'login' && (
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={() => {
                    setAuthMode('forgot');
                    setAuthError('');
                    setAuthNotice('');
                  }}
                >
                  Forgot password?
                </button>
              )}
              {authMode === 'forgot' && (
                <button
                  type="button"
                  className="forgot-password-link"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                    setAuthNotice('');
                  }}
                >
                  Back to sign in
                </button>
              )}
              {authError && <p className="welcome-error">{authError}</p>}
              {authNotice && <p className="welcome-notice">{authNotice}</p>}
              <button className="welcome-primary" type="submit" disabled={isAuthenticating}>
                {isAuthenticating
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign in'
                    : authMode === 'register'
                      ? 'Create account'
                      : 'Send reset email'}
              </button>
            </form>

            <div className="welcome-divider"><span>or</span></div>
            <button className="welcome-guest" type="button" onClick={continueAsGuest}>
              Continue as guest
              <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </div>
    ) :
    <div className="app-shell ocean-shell">
      <div className="ocean-ambient" aria-hidden="true">
        <span className="ambient-bubble bubble-one" />
        <span className="ambient-bubble bubble-two" />
        <span className="ambient-bubble bubble-three" />
        <span className="ambient-bubble bubble-four" />
      </div>

      <header className="ocean-header">
        <button className="ocean-brand" type="button" onClick={() => setActiveSection('overview')}>
          <BlueFusionLogo size={46} />
          <span>
            <strong>BlueGuard</strong>
            <small>Floating Marine Litter Monitoring</small>
          </span>
        </button>
        <button className="account-signout" type="button" onClick={signOut}>
          Sign out
        </button>

        <nav className="ocean-nav" aria-label="Primary navigation">
          {visibleNavItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`ocean-nav-item ${activeSection === item.id ? 'active' : ''}`}
              onClick={() => setActiveSection(item.id)}
              aria-current={activeSection === item.id ? 'page' : undefined}
              title={item.label}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="ocean-main">
        {activeSection !== 'overview' && (
          <div className="section-title">
            <p>BlueGuard / {activeLabel}</p>
          </div>
        )}
        {renderSection()}
      </main>
    </div>
  );
}

export default App;
