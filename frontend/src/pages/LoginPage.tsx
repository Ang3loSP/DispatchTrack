import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { useTheme } from '../context/ThemeContext';
import { Sun, Moon, ShieldCheck, ArrowRight, AlertCircle } from 'lucide-react';
import axios from 'axios';

export const LoginPage: React.FC = () => {
  const { login, user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    if (user) {
      const from = (location.state as { from?: { pathname: string } })?.from?.pathname;
      const target = from || (user.role === 'Driver' ? '/driver' : '/dashboard');
      navigate(target, { replace: true });
    }
  }, [user, navigate, location]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please provide both email and password.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      await login(email, password);
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const detail = err.response?.data?.detail || err.response?.data?.title || 'Invalid credentials or login rejected.';
        setError(detail);
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickLogin = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Password123!');
    setError(null);
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)] p-4">
      {/* Top right theme toggle */}
      <div className="fixed top-4 right-4 z-50">
        <button
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)]"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="flex flex-col lg:flex-row h-full w-full min-h-screen max-w-full overflow-y-auto">
        {/* Left Telemetry Panel */}
        <div className="lg:w-1/2 p-6 lg:p-12 flex flex-col justify-between relative overflow-hidden hidden lg:flex" style={{ background: 'var(--bg-page)' }}>
          <div className="relative z-10 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-accent)]/15 border border-[var(--color-accent)]/30 text-[var(--color-accent)] font-bold">
              DT
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-[var(--text-main)] leading-none">DispatchTrack</span>
              <div className="font-mono text-[10px] tracking-wider uppercase mt-0.5 text-[var(--text-muted)] leading-none">Mission-Control Logistics</div>
            </div>
          </div>

          <div className="relative z-10 my-8">
            <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--color-accent)] mb-2 font-semibold">Real-time dispatch telemetry</div>
            <h2 className="text-3xl lg:text-5xl font-bold tracking-tight leading-tight text-[var(--text-main)]">
              End-to-end fleet visibility
            </h2>
            <p className="text-sm text-[var(--text-muted)] mt-4 max-w-md leading-relaxed">
              Job lifecycle enforcement, OSRM route optimization, Redis-cached KPIs, and live SignalR WebSocket tracking.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-[var(--border-hairline)] pt-6">
            <div>
              <div className="font-mono text-xl font-bold text-[var(--text-main)] tabular-nums">99.9%</div>
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mt-1">API Uptime</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[var(--color-success)] tabular-nums">&lt;18ms</div>
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mt-1">OSRM Cache</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[var(--color-info)] tabular-nums">3 Hubs</div>
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mt-1">SignalR Live</div>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex flex-col lg:flex-row items-center justify-center p-4 flex-1 min-h-screen max-w-full overflow-y-auto lg:overflow-hidden">
          <Card className="w-full max-w-md raised shadow-[var(--neu-raised)] p-8">
            <div className="text-center space-y-2">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-accent)]/15 border border-[var(--color-accent)]/30 text-[var(--color-accent)] font-bold text-sm">
                DT
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
                Sign in to DispatchTrack
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Choose a demo role or enter your credentials.
              </p>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-400" role="alert">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="name@dispatchtrack.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <Button type="submit" variant="primary" className="w-full" isLoading={isSubmitting}>
                Sign In
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </form>

            {/* Quick Demo Logins */}
            <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
              <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--text-muted)] uppercase tracking-wider mb-3">
                <ShieldCheck className="h-3 w-3" />
                <span>Quick-fill Demo Accounts</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('admin@dispatchtrack.local')}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-main)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] hover:border-[var(--color-accent)]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
                  aria-label="Fill login credentials for Admin account"
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('dispatcher@dispatchtrack.local')}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-main)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] hover:border-[var(--color-accent)]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
                  aria-label="Fill login credentials for Dispatcher account"
                >
                  Dispatcher
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('driver@dispatchtrack.local')}
                  className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-main)] shadow-[var(--neu-raised-sm)] active:shadow-[var(--neu-pressed)] hover:border-[var(--color-accent)]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
                  aria-label="Fill login credentials for Driver account"
                >
                  Driver
                </button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
