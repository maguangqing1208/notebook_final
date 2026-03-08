import React, { useEffect, useState } from 'react';
import { LogIn, Mail, Lock, UserPlus, Eye, EyeOff } from 'lucide-react';
import { authService, type AppSession } from '../services/authService';
import { LegalLinks } from './LegalLinks';
import { apiPost } from '../services/apiClient';

interface AuthGateProps {
  children: (session: AppSession) => React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children }) => {
  const [session, setSession] = useState<AppSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const bootstrap = async () => {
      const currentSession = await authService.getSession();
      setSession(currentSession);
      setLoading(false);
    };

    bootstrap();
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    setCanResendVerification(false);

    try {
      if (isSignup) {
        const { session: nextSession, message: signupMessage } = await authService.signUp(email, password);
        if (nextSession) setSession(nextSession);
        if (signupMessage) setMessage(signupMessage);
      } else {
        const nextSession = await authService.signIn(email, password);
        setSession(nextSession);
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Authentication failed';
      const lower = text.toLowerCase();
      if (lower.includes('email not confirmed')) {
        setCanResendVerification(true);
        setMessage('Email not confirmed. Please verify your email, or click below to resend verification email.');
      } else if (lower.includes('invalid login credentials')) {
        setMessage('invalid login credentials');
      } else if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
        setMessage('Cannot connect to login service. Please ensure backend is running: npm run dev:server');
      } else {
        setMessage(text);
      }
    }

    setSubmitting(false);
  };

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#020617] text-slate-200 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-indigo-600/20 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (session) return <>{children(session)}</>;

  const pixelTitle = 'A life-changing smart notebook';
  const appDownloadUrl = (import.meta.env.VITE_APP_DOWNLOAD_URL as string | undefined)?.trim() || '/downloads/MyDesktop.apk';
  const isApp =
    typeof window !== 'undefined' &&
    (Boolean((window as any).Capacitor) ||
      Boolean((window as any).cordova) ||
      /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
  const titleClass = isApp
    ? "mx-auto max-w-none text-slate-500 [font-family:'Courier_New',monospace] text-[clamp(15px,4.3vw,22px)] font-black leading-none tracking-[0.005em] whitespace-nowrap blur-[1.1px] [text-shadow:1px_1px_0_rgba(100,116,139,0.44),-1px_1px_0_rgba(51,65,85,0.38),1px_-1px_0_rgba(71,85,105,0.32),-1px_-1px_0_rgba(30,41,59,0.28),0_0_10px_rgba(71,85,105,0.24)]"
    : "mx-auto max-w-6xl text-slate-500 [font-family:'Courier_New',monospace] text-[clamp(12px,2.5vw,19px)] font-black leading-tight tracking-[0.05em] whitespace-normal blur-[1.25px] [text-shadow:1px_1px_0_rgba(100,116,139,0.48),-1px_1px_0_rgba(51,65,85,0.4),1px_-1px_0_rgba(71,85,105,0.34),-1px_-1px_0_rgba(30,41,59,0.3),0_0_12px_rgba(71,85,105,0.26)]";
  const titleStroke = isApp ? '1.9px rgba(100,116,139,0.5)' : '2.25px rgba(100,116,139,0.54)';

  return (
    <div className="min-h-screen w-screen bg-[#020617] text-slate-200 flex items-center justify-center p-4 sm:p-6 overflow-y-auto relative">
      <div className="pointer-events-none absolute inset-x-0 top-16 sm:top-[72px] z-0 px-3 text-center">
        <p
          className={titleClass}
          style={{ WebkitTextStroke: titleStroke }}
        >
          {pixelTitle}
        </p>
      </div>
      <div className="relative z-10 overflow-hidden w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-950/90 backdrop-blur-xl p-5 sm:p-6 shadow-2xl flex flex-col">
        <div className="pointer-events-none absolute -top-20 -right-16 h-44 w-44 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-fuchsia-500/20 blur-3xl" />

        <div className="relative z-10 mb-5 mt-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gradient-to-tr from-fuchsia-600 to-rose-500 rounded-xl flex items-center justify-center font-bold text-white shadow-lg text-lg">
              M
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-none">MyDesktop</h1>
              <span className="text-[10px] text-slate-500 font-semibold">version 1.0</span>
            </div>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 uppercase tracking-[0.2em]">AI Workspace</p>
        </div>

        <form className="space-y-3.5" onSubmit={handleAuth}>
          <label className="block">
              <span className="text-[11px] text-slate-400 mb-1 block">Email</span>
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5">
                <Mail size={13} className="text-slate-500" />
                <input
                  className="w-full bg-transparent text-[13px] outline-none placeholder:text-slate-600"
                placeholder="you@example.com"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </label>

          <label className="block">
              <span className="text-[11px] text-slate-400 mb-1 block">Password</span>
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5">
                <Lock size={13} className="text-slate-500" />
                <input
                  className="w-full bg-transparent text-[13px] outline-none placeholder:text-slate-600"
                placeholder="At least 6 characters"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
              <button
                type="button"
                className="text-slate-400 hover:text-slate-200 transition-colors"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
          </label>

          <button
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 transition-colors py-2 text-[13px] font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            type="submit"
          >
            {isSignup ? <UserPlus size={13} /> : <LogIn size={13} />}
            {isSignup ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <button
          className="mt-3 text-[11px] text-slate-400 hover:text-slate-200"
          onClick={() => {
            setIsSignup(!isSignup);
            setMessage('');
          }}
          type="button"
        >
          {isSignup ? 'Already have an account? Sign in' : 'No account yet? Sign up'}
        </button>

        {message && <p className="mt-4 text-xs text-amber-300 leading-relaxed">{message}</p>}
        {canResendVerification && (
          <button
            className="mt-3 text-xs text-indigo-300 hover:text-indigo-200"
            type="button"
            onClick={async () => {
              if (!email) return;
              try {
                const msg = await authService.resendSignupConfirmation(email);
                setMessage(msg);
              } catch (error) {
                const text = error instanceof Error ? error.message : 'Failed to resend verification email';
                setMessage(text);
              }
            }}
          >
            Resend verification email
          </button>
        )}
        <p className="mt-6 text-[10px] font-mono text-slate-500">
          You have 80MB of free space to start your AI desktop
        </p>
        <div className="mt-auto pt-6 border-t border-slate-800">
          <div className="text-[9px] text-slate-400/60 font-semibold mb-2">Legal & Downloads</div>
          <LegalLinks
            className="mt-2"
            extraLinks={
              !isApp ? (
                <a
                  href={appDownloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={trackDownload}
                  className="text-slate-300/50 hover:text-slate-200/80 underline underline-offset-4"
                >
                  Download App
                </a>
              ) : null
            }
          />
        </div>
      </div>
    </div>
  );
};
  const trackDownload = () => {
    if (isApp) return;
    void apiPost('/api/downloads/app', {
      channel: 'web_login',
      ts: new Date().toISOString(),
    }).catch(() => {
      // Ignore tracking failures; download should still work.
    });
  };
