import React, { useState, useEffect } from "react";
import { UserRole } from "../types";
import { supabase, getSupabaseUrl, getSupabaseAnonKey, updateSupabaseCredentials } from "../services/supabase";

interface GoogleAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (googleData: {
    email: string;
    fullName: string;
    organization?: string;
  }) => void;
  role: UserRole;
  initialOrganization?: string;
}

export const GoogleAuthModal: React.FC<GoogleAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  role,
  initialOrganization = "",
}) => {
  const currentSupabaseUrl = getSupabaseUrl();
  const isLiveSupabase = Boolean(
    currentSupabaseUrl &&
      !currentSupabaseUrl.includes("placeholder-project") &&
      !currentSupabaseUrl.includes("your-project") &&
      !currentSupabaseUrl.includes("example.com")
  );

  const [organization, setOrganization] = useState(initialOrganization);
  const [showConfigDrawer, setShowConfigDrawer] = useState(!isLiveSupabase);
  const [customSupabaseUrl, setCustomSupabaseUrl] = useState(
    currentSupabaseUrl.includes("your-project") ? "" : currentSupabaseUrl
  );
  const [customAnonKey, setCustomAnonKey] = useState(getSupabaseAnonKey());
  const [error, setError] = useState("");
  const [isRedirecting, setIsRedirecting] = useState(false);

  // Sync defaults when role or modal opens
  useEffect(() => {
    setOrganization(initialOrganization);
    setError("");
    setIsRedirecting(false);
  }, [role, initialOrganization, isOpen]);

  if (!isOpen) return null;

  const roleLabel =
    role === "issuer"
      ? "Institutional Issuer (University / Agency)"
      : role === "verifier"
      ? "Enterprise Verifier (Employer / Bank / Govt)"
      : "Credential Holder (Student / Property Owner)";

  // Launch Live Google OAuth via Supabase
  const handleLiveOAuth = async (forceRedirect: boolean = false) => {
    setError("");

    // Check if URL is still placeholder
    const activeUrl = getSupabaseUrl();
    const isPlaceholder =
      !activeUrl ||
      activeUrl.includes("placeholder-project") ||
      activeUrl.includes("your-project") ||
      activeUrl.includes("example.com");

    if (isPlaceholder && !forceRedirect) {
      setShowConfigDrawer(true);
      setError(
        "Live Google OAuth requires a real Supabase Project URL. Enter your Supabase Project URL below, or use 1-Click Instant Login."
      );
      return;
    }

    setIsRedirecting(true);
    try {
      localStorage.setItem("credchain_selected_role", role);
      const targetOrg = (organization || initialOrganization || "").trim();
      if (targetOrg) {
        localStorage.setItem("credchain_selected_org", targetOrg);
      }

      const redirectUrl =
        role === "issuer"
          ? `${window.location.origin}/issuer`
          : role === "verifier"
          ? `${window.location.origin}/verify`
          : `${window.location.origin}/wallet`;

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectUrl,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });

      if (oauthErr) throw oauthErr;
    } catch (err: any) {
      console.warn("Live Google OAuth error:", err);
      setIsRedirecting(false);
      setError(
        err.message ||
          "Could not reach Supabase Google OAuth endpoint. Check your Supabase URL or use 1-Click Login below."
      );
    }
  };

  // Save custom Supabase credentials from UI
  const handleSaveCredentialsAndLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSupabaseUrl || !customSupabaseUrl.startsWith("http")) {
      setError("Please enter a valid Supabase URL starting with https://");
      return;
    }
    updateSupabaseCredentials(customSupabaseUrl, customAnonKey);
    setError("");
    await handleLiveOAuth(true);
  };

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div
        className="w-full max-w-lg bg-white dark:bg-[#1a2224] text-gray-800 dark:text-gray-100 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Google Header */}
        <div className="p-5 border-b border-gray-100 dark:border-gray-800 text-center shrink-0">
          <div className="flex justify-center mb-2">
            <svg className="w-10 h-10" viewBox="0 0 24 24">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                fill="#EA4335"
              />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">Sign in with Google</h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Continue to <span className="font-semibold text-teal-700 dark:text-teal-400">CredChain</span> as{" "}
            <span className="font-semibold uppercase tracking-wider text-xs text-primary dark:text-primary-fixed">
              {role}
            </span>
          </p>
          <div className="mt-1.5 text-[11px] text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-[#131b1d] py-0.5 px-3 rounded-full inline-block">
            {roleLabel}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Error Banner */}
          {error && (
            <div className="p-3 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-start gap-2">
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5">error</span>
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          {/* ============================================================ */}
          {/* OPTION 1: LIVE GOOGLE OAUTH 2.0 */}
          {/* ============================================================ */}
          <div className="border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 rounded-xl p-4 transition-all">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-blue-800 dark:text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm">lock</span>
                Option 1: Google OAuth 2.0 (Live Redirect)
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  isLiveSupabase
                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                    : "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800"
                }`}
              >
                {isLiveSupabase ? "Supabase URL Connected" : "Supabase Config Needed"}
              </span>
            </div>

            <p className="text-xs text-gray-600 dark:text-gray-300 mb-3 leading-relaxed">
              Redirects your browser to Google Cloud Accounts to select your real Google profile.
            </p>

            <button
              type="button"
              onClick={() => handleLiveOAuth(false)}
              disabled={isRedirecting}
              className="w-full bg-white dark:bg-[#12191b] hover:bg-gray-100 dark:hover:bg-[#192427] text-gray-800 dark:text-gray-100 font-semibold text-xs py-2.5 px-4 rounded-xl border border-gray-300 dark:border-gray-600 flex items-center justify-center gap-2.5 transition-all shadow-sm hover:shadow cursor-pointer disabled:opacity-70"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  fill="#EA4335"
                />
              </svg>
              <span>{isRedirecting ? "Connecting to Google Cloud..." : "Launch Google OAuth Pop-up / Redirect"}</span>
            </button>

            {/* Collapsible Supabase live configuration if URL is placeholder */}
            {showConfigDrawer && (
              <form
                onSubmit={handleSaveCredentialsAndLaunch}
                className="mt-3 pt-3 border-t border-blue-200/70 dark:border-blue-900/50 space-y-2.5 animate-fadeIn"
              >
                <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800 leading-relaxed">
                  ⚠️ Google OAuth needs your live Supabase project to handle Google's redirect. Paste your Supabase URL &amp; Anon Key below:
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    value={customSupabaseUrl}
                    onChange={(e) => setCustomSupabaseUrl(e.target.value)}
                    placeholder="https://xyzprojectid.supabase.co"
                    className="w-full text-xs px-3 py-1.5 bg-white dark:bg-[#12191b] border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Supabase Anon Key (optional)
                  </label>
                  <input
                    type="text"
                    value={customAnonKey}
                    onChange={(e) => setCustomAnonKey(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsIn..."
                    className="w-full text-xs px-3 py-1.5 bg-white dark:bg-[#12191b] border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Save &amp; Connect Google OAuth
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLiveOAuth(true)}
                    className="py-1.5 px-3 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg transition-colors cursor-pointer"
                    title="Attempt redirect anyway with current URL"
                  >
                    Redirect Anyway
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-gray-50 dark:bg-[#141b1d] border-t border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 cursor-pointer"
          >
            Cancel
          </button>
          <span className="text-[11px] text-gray-400 dark:text-gray-500">
            CredChain Decentralized Identity
          </span>
        </div>
      </div>
    </div>
  );
};

