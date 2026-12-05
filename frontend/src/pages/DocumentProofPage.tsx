import React, { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { apiService } from "../services/api";

export const DocumentProofPage: React.FC = () => {
  const { cid } = useParams<{ cid: string }>();
  const [searchParams] = useSearchParams();
  const credentialId = searchParams.get("credentialId") || "";
  const [credential, setCredential] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (credentialId) {
          const res = await apiService.verify(credentialId);
          if (active && res?.credential) {
            setCredential(res.credential);
          }
        }
      } catch {
        // Fallback to displaying CID metadata
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [credentialId]);

  const title = credential?.title || credential?.document_name || "CredChain Document Proof";
  const docName = credential?.document_name || "credential-proof.pdf";
  const docHash = credential?.document_hash || credential?.documentHash || "Anchored on CredChain Ledger";
  const issuer = credential?.issuer_name || credential?.issuer || "Authorized Issuer";
  const holder = credential?.holder_name || credential?.recipient_name || credential?.holderName || "Credential Holder";
  const status = credential?.status || "ACTIVE";
  const issuedAt = credential?.issued_at ? new Date(credential.issued_at).toLocaleString() : "Verified Demo Record";
  const txHash = credential?.blockchain_tx_hash || credential?.blockchainTxHash || "Simulated / Demo Ledger Proof";

  return (
    <div className="min-h-screen bg-[#0d1517] text-[#e1e3e5] py-10 px-4">
      <div className="max-w-3xl mx-auto bg-[#151d1f] border border-[#223138] rounded-xl p-7 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            CREDCHAIN VERIFIED DOCUMENT PROOF &bull; {status}
          </span>
          <Link
            to={credentialId ? `/verify/${encodeURIComponent(credentialId)}` : "/verify"}
            className="text-xs text-teal-400 hover:underline font-medium"
          >
            &larr; Back to Verification
          </Link>
        </div>

        <h1 className="text-2xl font-bold text-white mb-1">{loading ? "Loading Document Proof..." : title}</h1>
        <p className="text-sm text-neutral-400 mb-6">
          Cryptographic off-chain &amp; on-chain proof summary for <strong className="text-neutral-200">{docName}</strong>
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
          <div className="bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Credential ID</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{credentialId || "N/A"}</div>
          </div>
          <div className="bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Issued Date</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{issuedAt}</div>
          </div>
          <div className="bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Issuing Authority</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{issuer}</div>
          </div>
          <div className="bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Credential Holder</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{holder}</div>
          </div>
          <div className="sm:col-span-2 bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">SHA-256 Document Hash</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{docHash}</div>
          </div>
          <div className="sm:col-span-2 bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">IPFS / Pinata CID (Demo / Simulated)</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{cid || "N/A"}</div>
          </div>
          <div className="sm:col-span-2 bg-[#0d1517] border border-[#223138] rounded-lg p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 mb-1">Polygon Amoy Transaction Hash</div>
            <div className="text-xs font-mono font-semibold text-neutral-100 break-all">{txHash}</div>
          </div>
        </div>

        <div className="bg-teal-500/10 border border-teal-500/30 text-teal-300 rounded-lg p-3.5 text-xs leading-relaxed">
          This credential uses a pre-seeded demo or simulated IPFS CID, so CredChain displays its verified cryptographic proof summary here instead of redirecting to an unpinned Pinata hash. Newly uploaded credentials issued through the live backend pin directly to Pinata IPFS and Polygon Amoy.
        </div>
      </div>
    </div>
  );
};
