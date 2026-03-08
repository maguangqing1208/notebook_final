import React, { useMemo, useState } from "react";
import { X } from "lucide-react";

type LegalDoc = "privacy" | "terms" | "legal" | "cookies";

type CookiePrefs = {
  essential: boolean;
  analytics: boolean;
  marketing: boolean;
};

const COOKIE_PREFS_KEY = "cookie_preferences_v1";

const DEFAULT_PREFS: CookiePrefs = {
  essential: true,
  analytics: false,
  marketing: false,
};

const DOC_TITLES: Record<LegalDoc, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  legal: "Legal Notice / Disclaimer",
  cookies: "Cookie Preferences",
};

function loadPrefs(): CookiePrefs {
  try {
    const raw = window.localStorage.getItem(COOKIE_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<CookiePrefs>;
    return {
      essential: true,
      analytics: !!parsed.analytics,
      marketing: !!parsed.marketing,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: CookiePrefs) {
  try {
    window.localStorage.setItem(COOKIE_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors.
  }
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h4>
      <div className="text-xs leading-5 text-slate-300">{children}</div>
    </section>
  );
}

interface LegalLinksProps {
  className?: string;
  extraLinks?: React.ReactNode;
}

export const LegalLinks: React.FC<LegalLinksProps> = ({ className = "", extraLinks = null }) => {
  const [openDoc, setOpenDoc] = useState<LegalDoc | null>(null);
  const [prefs, setPrefs] = useState<CookiePrefs>(() => loadPrefs());
  const title = useMemo(() => (openDoc ? DOC_TITLES[openDoc] : ""), [openDoc]);

  const updatePrefs = (next: CookiePrefs) => {
    setPrefs(next);
    savePrefs(next);
  };

  return (
    <>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] ${className}`}>
        <button type="button" className="text-slate-300/50 hover:text-slate-200/80 underline underline-offset-4" onClick={() => setOpenDoc("privacy")}>
          Privacy Policy
        </button>
        <button type="button" className="text-slate-300/50 hover:text-slate-200/80 underline underline-offset-4" onClick={() => setOpenDoc("terms")}>
          Terms
        </button>
        <button type="button" className="text-slate-300/50 hover:text-slate-200/80 underline underline-offset-4" onClick={() => setOpenDoc("legal")}>
          Legal Notice
        </button>
        <button type="button" className="text-slate-300/50 hover:text-slate-200/80 underline underline-offset-4" onClick={() => setOpenDoc("cookies")}>
          Cookie Settings
        </button>
        {extraLinks}
      </div>

      {openDoc && (
        <div className="fixed inset-0 z-[320] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[82vh] rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="text-sm font-bold text-slate-100">{title}</div>
              <button type="button" className="text-slate-400 hover:text-white" onClick={() => setOpenDoc(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar max-h-[calc(82vh-56px)]">
              {openDoc === "privacy" && (
                <>
                  <Section title="Data We Collect">
                    We may collect account information (email), device and network data (IP address, browser/app metadata), usage events, and optional media inputs (files, audio, photos) you provide.
                  </Section>
                  <Section title="How We Use Data">
                    Data is used to provide account login, cloud sync, security monitoring, customer support, and core AI features such as transcription/OCR/content processing.
                  </Section>
                  <Section title="Data Retention and Deletion">
                    You can request account/data deletion by contacting support. We will delete or anonymize personal data unless legal retention obligations apply.
                  </Section>
                  <Section title="Third Parties">
                    We may use trusted processors (for hosting, authentication, analytics, AI processing, payment) under contractual and security controls.
                  </Section>
                </>
              )}

              {openDoc === "terms" && (
                <>
                  <Section title="Acceptance">
                    By using this service, you agree to these terms and all applicable laws.
                  </Section>
                  <Section title="User Responsibilities">
                    You are responsible for lawful content and activities. Do not upload illegal, infringing, or malicious material.
                  </Section>
                  <Section title="Service Availability">
                    We may modify, suspend, or discontinue parts of the service at any time for maintenance, security, or business reasons.
                  </Section>
                  <Section title="Termination">
                    We may suspend or terminate accounts that violate terms, abuse the platform, or present security/legal risks.
                  </Section>
                </>
              )}

              {openDoc === "legal" && (
                <>
                  <Section title="Copyright">
                    Unless otherwise noted, interface design, software code, trademarks, and documentation are owned by the service operator and protected by law.
                  </Section>
                  <Section title="No Legal/Professional Advice">
                    Content and AI-generated outputs are for general information only and do not constitute legal, medical, tax, or other professional advice.
                  </Section>
                  <Section title="Liability Disclaimer">
                    To the extent permitted by law, the service is provided as-is without warranties, and liability is limited for indirect or consequential damages.
                  </Section>
                </>
              )}

              {openDoc === "cookies" && (
                <div className="space-y-4">
                  <Section title="Manage Cookie Preferences">
                    Essential cookies are always enabled. You can allow or reject optional categories below.
                  </Section>
                  <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">Essential</span>
                      <span className="text-emerald-300">Always On</span>
                    </div>
                    <label className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">Analytics</span>
                      <input
                        type="checkbox"
                        checked={prefs.analytics}
                        onChange={(e) => updatePrefs({ ...prefs, analytics: e.target.checked })}
                      />
                    </label>
                    <label className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">Marketing / Tracking</span>
                      <input
                        type="checkbox"
                        checked={prefs.marketing}
                        onChange={(e) => updatePrefs({ ...prefs, marketing: e.target.checked })}
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                      onClick={() => updatePrefs({ essential: true, analytics: false, marketing: false })}
                    >
                      Reject Optional
                    </button>
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-xs text-emerald-200 hover:bg-emerald-500/25"
                      onClick={() => updatePrefs({ essential: true, analytics: true, marketing: true })}
                    >
                      Accept All
                    </button>
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 text-xs text-indigo-200 hover:bg-indigo-500/25"
                      onClick={() => setOpenDoc(null)}
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
