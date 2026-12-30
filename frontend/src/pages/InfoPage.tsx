import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Navbar } from "../components/Navbar";

export type InfoPageTopic = "privacy" | "terms" | "api-docs";

interface InfoPageProps {
  topic: InfoPageTopic;
}

const GITHUB_REPO_URL = "https://github.com/shadab-6718/CredChain";

export const InfoPage: React.FC<InfoPageProps> = ({ topic }) => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    return (
      localStorage.getItem("theme") === "dark" ||
      (!("theme" in localStorage) && window.matchMedia("(prefers-color-scheme: dark)").matches)
    );
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const titles: Record<InfoPageTopic, { badge: string; title: string; subtitle: string }> = {
    privacy: {
      badge: "PRIVACY & DATA PROTECTION",
      title: "Privacy Policy",
      subtitle: "How CredChain protects holder identity, off-chain documents, and verification records.",
    },
    terms: {
      badge: "PLATFORM GOVERNANCE",
      title: "Terms of Service",
      subtitle: "Rules and responsibilities for issuing authorities, credential holders, and verifiers.",
    },
    "api-docs": {
      badge: "DEVELOPER REFERENCE",
      title: "CredChain API & Edge Functions",
      subtitle: "Endpoints, Supabase RPCs, and smart contract interfaces powering CredChain.",
    },
  };

  const header = titles[topic];

  return (
    <div className="min-h-screen flex flex-col bg-background dark:bg-[#0d1517] text-on-background dark:text-[#e1e3e5] transition-colors">
      <Navbar />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex flex-wrap gap-2">
            <Link
              to="/privacy"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                topic === "privacy"
                  ? "bg-primary text-white border-primary"
                  : "border-border-subtle dark:border-[#223138] hover:bg-surface-container-low dark:hover:bg-[#151d1f]"
              }`}
            >
              Privacy
            </Link>
            <Link
              to="/terms"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                topic === "terms"
                  ? "bg-primary text-white border-primary"
                  : "border-border-subtle dark:border-[#223138] hover:bg-surface-container-low dark:hover:bg-[#151d1f]"
              }`}
            >
              Terms
            </Link>
            <Link
              to="/api-docs"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                topic === "api-docs"
                  ? "bg-primary text-white border-primary"
                  : "border-border-subtle dark:border-[#223138] hover:bg-surface-container-low dark:hover:bg-[#151d1f]"
              }`}
            >
              API Docs
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setIsDark(!isDark)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-border-subtle dark:border-[#223138] hover:bg-surface-container-low dark:hover:bg-[#151d1f] cursor-pointer"
          >
            {isDark ? "Light Mode" : "Dark Mode"}
          </button>
        </div>

        <div className="bg-surface dark:bg-[#151d1f] border border-border-subtle dark:border-[#223138] rounded-2xl p-6 sm:p-8 shadow-sm">
          <span className="inline-block text-[11px] font-bold tracking-widest uppercase px-2.5 py-1 rounded bg-primary/10 text-primary dark:text-teal-300 border border-primary/20 mb-3">
            {header.badge}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface dark:text-white mb-2">
            {header.title}
          </h1>
          <p className="text-sm text-on-surface-variant dark:text-neutral-400 mb-8">
            {header.subtitle}
          </p>

          {topic === "privacy" && (
            <div className="space-y-6 text-sm leading-relaxed text-on-surface-variant dark:text-neutral-300">
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">1. Zero PII On-Chain</h2>
                <p>
                  CredChain never writes names, emails, or raw PDFs to the Polygon Amoy blockchain. Only cryptographic SHA-256 document hashes, credential IDs, milestone links, timestamps, and issuer/holder wallet addresses are anchored on-chain.
                </p>
              </section>
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">2. Off-Chain Storage &amp; IPFS</h2>
                <p>
                  Uploaded credential files are hashed with SHA-256 and pinned to IPFS via Pinata. Credential metadata and access-control records are stored in Supabase with Row-Level Security (RLS) so only authorized issuers, holders, and approved verifiers can access them.
                </p>
              </section>
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">3. Holder Consent &amp; Time-Boxed Access</h2>
                <p>
                  Holders must accept newly issued credentials into their wallet. When a verifier requests permission, the holder receives an email notification and decides whether to grant time-boxed access or revoke it early at any time.
                </p>
              </section>
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">4. Account &amp; Notification Emails</h2>
                <p>
                  Email addresses are used strictly for authentication, account activation, credential delivery notices, and access-request alerts. CredChain does not sell or share user data with third-party advertisers.
                </p>
              </section>
            </div>
          )}

          {topic === "terms" && (
            <div className="space-y-6 text-sm leading-relaxed text-on-surface-variant dark:text-neutral-300">
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">1. Issuing Authorities</h2>
                <p>
                  Institutions and organizations must register truthfully and only issue credentials that represent authentic academic, professional, or property records. Issuers are responsible for revoking compromised or erroneous credentials promptly.
                </p>
              </section>
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">2. Credential Holders</h2>
                <p>
                  Holders are responsible for safeguarding their login credentials and wallet keys, reviewing pending credentials before accepting them, and managing verifier access grants responsibly.
                </p>
              </section>
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">3. Verifiers</h2>
                <p>
                  Verifiers may only inspect credential proofs for legitimate verification purposes stated in their access request and must respect time-boxed access expirations and revocations.
                </p>
              </section>
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-1.5">4. Network &amp; Availability</h2>
                <p>
                  On-chain anchoring currently targets the Polygon Amoy testnet (<code className="font-mono text-xs px-1 py-0.5 rounded bg-surface-container dark:bg-[#0d1517]">Chain ID 80002</code>). Cryptographic verification reflects the latest confirmed state across Supabase and the smart contract registry.
                </p>
              </section>
            </div>
          )}

          {topic === "api-docs" && (
            <div className="space-y-6 text-sm leading-relaxed text-on-surface-variant dark:text-neutral-300">
              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-2">1. Supabase Edge Functions</h2>
                <div className="space-y-2 font-mono text-xs">
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST</span> /functions/v1/notify-account-created — Sends branded Account Activation email on signup.
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST</span> /functions/v1/notify-credential-issued — Sends Credential Issued email to holder (with duplicate-send protection).
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST</span> /functions/v1/notify-access-event — Sends Permission Request emails to holders and Access Granted emails to verifiers.
                  </div>
                </div>
              </section>

              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-2">2. Express Backend Endpoints</h2>
                <div className="space-y-2 font-mono text-xs">
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-sky-600 dark:text-sky-400 font-bold">GET</span> /api/health — Service &amp; network health status.
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST</span> /api/files/upload — Computes SHA-256 hash and pins document to Pinata IPFS.
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">POST</span> /api/verify — Verifies credential ID, document hash, milestone trail, and revocation status.
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-low dark:bg-[#0d1517] border border-border-subtle dark:border-[#223138]">
                    <span className="text-sky-600 dark:text-sky-400 font-bold">GET</span> /api/credentials/:credentialId/trail — Returns progressive milestone chain for a credential.
                  </div>
                </div>
              </section>

              <section>
                <h2 className="text-base font-bold text-on-surface dark:text-white mb-2">3. Smart Contract</h2>
                <p>
                  Deployed on Polygon Amoy at{" "}
                  <a
                    href="https://amoy.polygonscan.com/address/0x0434a91eECd6a05be3383d5AA3F63f9C7edA2A1A"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-primary dark:text-teal-300 underline break-all"
                  >
                    0x0434a91eECd6a05be3383d5AA3F63f9C7edA2A1A
                  </a>
                  .
                </p>
              </section>
            </div>
          )}
        </div>
      </main>

      <footer className="bg-surface-container dark:bg-[#181818] border-t border-outline/20 dark:border-outline-variant/30 mt-auto">
        <div className="w-full py-6 px-4 sm:px-6 flex flex-col md:flex-row justify-between items-center gap-4 max-w-4xl mx-auto text-xs">
          <div className="text-on-surface dark:text-gray-300 font-medium">
            © 2026 CredChain Ledger. Built on open standards.
          </div>
          <nav className="flex items-center gap-6">
            <Link className="text-on-surface-variant dark:text-gray-400 hover:text-primary dark:hover:text-teal-300 underline" to="/privacy">
              Privacy
            </Link>
            <Link className="text-on-surface-variant dark:text-gray-400 hover:text-primary dark:hover:text-teal-300 underline" to="/terms">
              Terms
            </Link>
            <Link className="text-on-surface-variant dark:text-gray-400 hover:text-primary dark:hover:text-teal-300 underline" to="/api-docs">
              API Docs
            </Link>
            <a
              className="inline-flex items-center gap-1.5 text-on-surface-variant dark:text-gray-400 hover:text-primary dark:hover:text-teal-300 underline"
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg aria-hidden="true" className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
              </svg>
              Source
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
};
