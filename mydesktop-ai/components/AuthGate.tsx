import React, { useEffect, useState } from 'react';
import { LogIn, Mail, Lock, UserPlus, Eye, EyeOff } from 'lucide-react';
import { authService, type AppSession } from '../services/authService';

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

  const pixelTitle = 'Your Personal AI desktop';

  return (
    <div className="h-screen w-screen bg-[#020617] text-slate-200 flex items-center justify-center p-6">
      <div className="relative overflow-hidden w-full max-w-md scale-[1.35] origin-center rounded-3xl border border-slate-800 bg-slate-950/90 backdrop-blur p-8 shadow-2xl">
        <p className="pointer-events-none absolute left-6 right-6 top-6 z-0 text-transparent opacity-30 [font-family:'Courier_New',monospace] text-[24px] font-black leading-none tracking-[0.1em] whitespace-nowrap [text-shadow:2px_0_0_rgba(255,255,255,0.96),-2px_0_0_rgba(255,255,255,0.96),0_2px_0_rgba(255,255,255,0.96),0_-2px_0_rgba(255,255,255,0.96),2px_2px_0_rgba(255,255,255,0.96),-2px_2px_0_rgba(255,255,255,0.96),2px_-2px_0_rgba(255,255,255,0.96),-2px_-2px_0_rgba(255,255,255,0.96)]">
          {pixelTitle}
        </p>
        <div className="relative z-10 mb-6">
          <p className="mb-3 text-transparent [font-family:'Courier_New',monospace] text-[24px] font-black leading-none tracking-[0.1em] opacity-0 whitespace-nowrap">
            {pixelTitle}
          </p>
          <div className="flex items-baseline gap-2">
            <h1 className="text-2xl font-black tracking-tight">MyDesktop</h1>
            <span className="text-[10px] text-slate-500 font-semibold">version 1.0</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-[0.2em]">AI Workspace</p>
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
      </div>
    </div>
  );
};
