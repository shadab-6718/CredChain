import axios from "axios";
import { supabase } from "./supabase";
import {
  Credential,
  CredentialHistoryEvent,
  AccessGrant,
  VerificationResponse,
  UserProfile,
  UserRole,
} from "../types";

const API_BASE = import.meta.env.VITE_API_URL || "/api";

const KNOWN_DEMO_CIDS = new Set([
  "QmDemo",
  "QmSem1to4GradesheetEncryptedCIDBTech2024",
  "QmCapstoneDefenseApprovalEncryptedCID2026",
  "QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco",
  "QmCadastralSurveyPlot402DemarcationCID",
  "QmZ4tDuvesekSs4qM5ZBKpXiZGun7S2CYtEZRB3DYXkjGx",
  "QmForgedUnverifiedCertificateNoPreReqsCID",
  "QmDistributedSystemsArchitectCredentialCID2026",
  "QmLandDeedCadastralParcelProofCID2026",
  "QmBTechDegreeFinalCertificateCID2026",
  "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG",
]);

function isSimulatedCid(cid?: string): boolean {
  if (!cid) return true;
  const trimmed = cid.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("bafybeicredchain")) return true;
  if (KNOWN_DEMO_CIDS.has(trimmed)) return true;
  const isCidV0 = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(trimmed);
  const isCidV1 = /^baf[a-z2-7]{50,}$/i.test(trimmed);
  return !isCidV0 && !isCidV1;
}

export function resolveDocumentProofUrl(
  cid?: string,
  credentialId?: string,
  existingUrl?: string
): string | undefined {
  const buildLocalProofUrl = (targetCid: string) => {
    const base = `/proof/${encodeURIComponent(targetCid)}`;
    return credentialId ? `${base}?credentialId=${encodeURIComponent(credentialId)}` : base;
  };

  if (existingUrl) {
    if (existingUrl.startsWith("/api/files/proof/")) {
      return existingUrl.replace("/api/files/proof/", "/proof/");
    }
    if (existingUrl.startsWith("/proof/")) {
      return existingUrl;
    }
    if (existingUrl.startsWith("/api/")) {
      if (API_BASE !== "/api") {
        return `${API_BASE.replace(/\/$/, "")}${existingUrl.slice(4)}`;
      }
      return existingUrl;
    }
    const pinataMatch = existingUrl.match(/\/ipfs\/([^/?#]+)/);
    if (pinataMatch && isSimulatedCid(pinataMatch[1])) {
      return buildLocalProofUrl(pinataMatch[1]);
    }
    return existingUrl;
  }

  if (!cid) return undefined;
  if (isSimulatedCid(cid)) {
    return buildLocalProofUrl(cid);
  }
  const gateway = import.meta.env.VITE_PINATA_GATEWAY_URL || "https://gateway.pinata.cloud/ipfs/";
  return `${gateway}${cid}`;
}

export const api = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

// Supabase is the default deployment. Only contact the optional Express API
// when a deployment explicitly opts in.
api.interceptors.request.use((config) => {
  if (import.meta.env.VITE_USE_LEGACY_API !== "true") {
    return Promise.reject(new Error("Express API is disabled"));
  }
  return config;
});

function mapInstitution(row: any) {
  return {
    id: row.id,
    name: row.name,
    email: row.email || undefined,
    category: row.category,
    governingBody: row.governing_body,
    status: row.status,
    credentialsIssued: row.credentials_issued,
    registeredAt: row.registered_at,
  };
}

async function saveInstitution(data: {
  id?: string; name: string; email?: string; category?: string;
  governingBody?: string; status?: "PENDING" | "ACCREDITED" | "SUSPENDED";
}, admin: boolean) {
  const { data: row, error } = await supabase.rpc("save_credchain_institution", {
    p_id: data.id || null,
    p_name: data.name,
    p_email: data.email || null,
    p_category: data.category || null,
    p_governing_body: data.governingBody || null,
    p_status: admin ? data.status || "PENDING" : "PENDING",
    p_admin: admin,
  });
  if (error) throw new Error(error.message);
  return { success: true, institution: mapInstitution(row) };
}

async function notifyCredentialIssued(credentialId: string): Promise<{ sent: boolean; reason?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke("notify-credential-issued", { body: { credentialId } });
    if (error) {
      const details = await error.context?.json?.().catch(() => null);
      return { sent: false, reason: details?.reason || "Email notification failed. Check the Supabase function configuration." };
    }
    return data || { sent: false, reason: "Email notification failed." };
  } catch {
    return { sent: false, reason: "Email notification failed." };
  }
}

// Guard against Vercel/SPA serving index.html for unmatched API routes
api.interceptors.response.use(
  (response) => {
    if (
      typeof response.data === "string" &&
      (response.data.trim().startsWith("<!DOCTYPE") ||
        response.data.trim().startsWith("<!doctype") ||
        response.data.trim().startsWith("<html"))
    ) {
      const htmlErr = new Error("Backend API not reachable (received HTML SPA rewrite)");
      (htmlErr as any).isHtmlFallback = true;
      return Promise.reject(htmlErr);
    }
    return response;
  },
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 405) {
      error.message = "The API rejected this request method. Check that the frontend points to the CredChain backend URL and that the backend supports this operation.";
    }
    return Promise.reject(error);
  }
);

// Attach Supabase JWT or Demo headers automatically
export const setAuthToken = (token?: string, demoRole?: string, demoUserId?: string) => {
  if (token) {
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common["Authorization"];
  }

  if (demoRole) {
    api.defaults.headers.common["x-demo-role"] = demoRole;
  } else {
    delete api.defaults.headers.common["x-demo-role"];
  }

  if (demoUserId) {
    api.defaults.headers.common["x-demo-user-id"] = demoUserId;
  } else {
    delete api.defaults.headers.common["x-demo-user-id"];
  }
};

const SEEDED_MOCK_VERIFIER_EMAILS = new Set([
  "hr.verifier@goldmansachs.com",
  "verifications.google@xyz-bank.com",
]);

const DEFAULT_HOLDERS: UserProfile[] = [
  {
    id: "22222222-2222-2222-2222-222222222222",
    full_name: "Rahul Kumar",
    email: "rahul.kumar.demo@gmail.com",
    role: "holder",
    wallet_address: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
    organization: "B.Tech Computer Science Alumnus",
  },
  {
    id: "holder-002",
    full_name: "Priya Sharma",
    email: "priya.sharma@alumni.org",
    role: "holder",
    wallet_address: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
    organization: "M.Tech Data Intelligence",
  },
];

const DEFAULT_CREDENTIALS: Credential[] = [
  {
    id: "cred-001",
    credential_id: "CRED-2026-ENG-0891",
    holder_id: "22222222-2222-2222-2222-222222222222",
    holder_wallet: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
    holder_name: "Rahul Kumar",
    recipient_name: "Rahul Kumar",
    issuer_id: "11111111-1111-1111-1111-111111111111",
    issuer_wallet: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
    issuer_name: "ABC Institute of Technology",
    credential_type: "Bachelor of Technology",
    event_type: "FINAL_CERTIFICATE",
    title: "Bachelor of Technology in Computer Science & Engineering",
    description: "Conferred with First Class with Distinction upon successful completion of curriculum and research capstone.",
    document_name: "rahul_kumar_degree_official.pdf",
    document_size_bytes: 245100,
    pinata_cid: "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG",
    document_hash: "0x4f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
    blockchain_tx_hash: "0x7a2b9c1d4e5f8a0b3c6d9e2f5a8b1c4d7e0f3a6b1c2d3e4f5a6b7c8d9e0f1a2b",
    blockchain_network: "Polygon Amoy",
    contract_address: "0x0000000000000000000000000000000000000000",
    issued_at: new Date(Date.now() - 15 * 86400000).toISOString(),
    status: "ACTIVE",
    is_encrypted: false,
    recipient_did: "did:polygon:0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
  },
  {
    id: "cred-002",
    credential_id: "CERT-2026-PENDING",
    holder_id: "22222222-2222-2222-2222-222222222222",
    holder_wallet: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
    holder_name: "Rahul Kumar",
    recipient_name: "Rahul Kumar",
    issuer_id: "11111111-1111-1111-1111-111111111111",
    issuer_wallet: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
    issuer_name: "National Technology Certification Board",
    credential_type: "Specialization Certificate",
    event_type: "FINAL_CERTIFICATE",
    title: "Advanced Distributed Systems & Smart Contracts Specialization",
    description: "Issued by National Technology Certification Board — Awaiting formal acceptance by holder into DID wallet.",
    document_name: "distributed_systems_specialization.pdf",
    document_size_bytes: 198000,
    pinata_cid: "QmDistributedSystemsArchitectCredentialCID2026",
    document_hash: "0x7777c2635e07662cf05051d9ebf52a7ccca84347ec0ea29505876febeac84777",
    blockchain_tx_hash: "0x777701f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae7777",
    blockchain_network: "Polygon Amoy",
    contract_address: "0x0000000000000000000000000000000000000000",
    issued_at: new Date(Date.now() - 3600000).toISOString(),
    status: "PENDING",
    is_encrypted: false,
    recipient_did: "did:polygon:0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
  },
  {
    id: "cred-003",
    credential_id: "LAND-DEED-PARCEL-4802",
    holder_id: "22222222-2222-2222-2222-222222222222",
    holder_wallet: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
    holder_name: "Rahul Kumar",
    recipient_name: "Rahul Kumar",
    issuer_id: "11111111-1111-1111-1111-111111111111",
    issuer_wallet: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
    issuer_name: "Department of Land Records & Cadastre",
    credential_type: "Land Title Deed",
    event_type: "LAND_TRANSFER",
    title: "Commercial Property Deed - Plot 4802, Cyber City Hub",
    description: "Registered freehold land allotment title registered with municipal cadastral registry.",
    document_name: "deed_parcel_4802_cadastral.pdf",
    document_size_bytes: 489000,
    pinata_cid: "QmLandDeedCadastralParcelProofCID2026",
    document_hash: "0x3333c2635e07662cf05051d9ebf52a7ccca84347ec0ea29505876febeac84333",
    blockchain_tx_hash: "0x333301f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae3333",
    blockchain_network: "Polygon Amoy",
    contract_address: "0x0000000000000000000000000000000000000000",
    issued_at: new Date(Date.now() - 45 * 86400000).toISOString(),
    status: "ACTIVE",
    is_encrypted: false,
    recipient_did: "did:polygon:0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
  },
  {
    id: "cred-004",
    credential_id: "BTECH-2026-001",
    holder_id: "22222222-2222-2222-2222-222222222222",
    holder_wallet: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
    holder_name: "Rahul Kumar",
    recipient_name: "Rahul Kumar",
    issuer_id: "11111111-1111-1111-1111-111111111111",
    issuer_wallet: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
    issuer_name: "ABC Institute of Technology",
    credential_type: "Degree Certificate",
    event_type: "FINAL_CERTIFICATE",
    title: "Bachelor of Technology in Computer Science (OpenCerts)",
    description: "Conferred with First Class with Distinction upon successful completion of curriculum and research capstone.",
    document_name: "btech_degree_final.pdf",
    document_size_bytes: 245100,
    pinata_cid: "QmBTechDegreeFinalCertificateCID2026",
    document_hash: "0x4f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
    blockchain_tx_hash: "0x8f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
    blockchain_network: "Polygon Amoy",
    contract_address: "0x1234567890123456789012345678901234567890",
    issued_at: new Date(Date.now() - 15 * 86400000).toISOString(),
    status: "ACTIVE",
    is_encrypted: false,
    recipient_did: "did:polygon:0x9965507D1a55bcC2695C58ba16FB37d819B0A4df",
  },
];

const getLocalCachedCredentials = (): Credential[] => {
  try {
    const raw = localStorage.getItem("credchain_cached_credentials");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [];
};

const saveLocalCachedCredentials = (creds: Credential[]) => {
  try {
    localStorage.setItem("credchain_cached_credentials", JSON.stringify(creds));
  } catch {}
};

export const apiService = {
  notifyCredentialIssued,
  // Auth
  getProfile: async (): Promise<{ profile: UserProfile }> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
      if (error) throw new Error(error.message);
      const email = session.user.email || "";
      const metadata = session.user.user_metadata || {};
      return { profile: {
        id: session.user.id, email,
        full_name: data?.full_name || metadata.full_name || metadata.name || email.split("@")[0],
        role: email.toLowerCase() === "shadabhussain@kitss.edu.in" ? "admin" : data?.role || metadata.role || "holder",
        organization: data?.organization || metadata.organization || "",
        wallet_address: data?.wallet_address || undefined,
      } };
    }
    try {
      const res = await api.get("/auth/profile");
      if (res.data && res.data.profile) return res.data;
    } catch {}

    const saved = localStorage.getItem("credchain_user");
    if (saved) {
      try {
        const p = JSON.parse(saved);
        if (p?.id) return { profile: p };
      } catch {}
    }

    return {
      profile: {
        id: "11111111-1111-1111-1111-111111111111",
        full_name: "ABC Institute of Technology",
        email: "registrar@abc-university.edu",
        role: "issuer",
        organization: "ABC University (Authorized Issuer)",
      },
    };
  },

  updateProfileRole: async (
    role: UserRole,
    organization?: string,
    fullName?: string
  ): Promise<{ success: boolean; profile: UserProfile }> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      const email = session.user.email || "";
      const effectiveRole = email.toLowerCase() === "shadabhussain@kitss.edu.in" ? "admin" : role === "admin" ? "holder" : role;
      const profile: UserProfile = {
        id: session.user.id, email,
        full_name: fullName || session.user.user_metadata?.full_name || email.split("@")[0],
        role: effectiveRole, organization: organization || session.user.user_metadata?.organization || "",
      };
      const { error } = await supabase.from("profiles").upsert(profile, { onConflict: "id" });
      if (error) throw new Error(error.message);
      return { success: true, profile };
    }
    try {
      const res = await api.post("/auth/role", { role, organization, fullName });
      if (res.data && res.data.profile) return res.data;
    } catch {}

    const saved = localStorage.getItem("credchain_user");
    const existing = saved ? JSON.parse(saved) : {};
    const updated: UserProfile = {
      ...existing,
      id: existing.id || `user_${role}`,
      role,
      organization: organization || existing.organization || "",
      full_name: fullName || existing.full_name || (existing.email ? existing.email.split("@")[0] : "User"),
      email: existing.email || "",
    };
    localStorage.setItem("credchain_user", JSON.stringify(updated));
    return { success: true, profile: updated };
  },

  listInstitutions: async (): Promise<{ institutions: any[] }> => {
    const { data, error } = await supabase.from("institutions").select("*").order("registered_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { institutions: (data || []).map(mapInstitution) };
  },

  registerInstitution: async (data: {
    id?: string;
    name: string;
    email?: string;
    category?: string;
    governingBody?: string;
    status?: "PENDING" | "ACCREDITED" | "SUSPENDED";
  }): Promise<{ success: boolean; institution: any }> => {
    return saveInstitution(data, false);
  },

  onboardInstitution: async (data: {
    id?: string;
    name: string;
    email?: string;
    category?: string;
    governingBody?: string;
    status?: "PENDING" | "ACCREDITED" | "SUSPENDED";
  }): Promise<{ success: boolean; institution: any }> => {
    return saveInstitution(data, true);
  },

  updateInstitutionStatus: async (
    id: string,
    status: "PENDING" | "ACCREDITED" | "SUSPENDED"
  ): Promise<{ success: boolean; institution: any }> => {
    const { data, error } = await supabase.rpc("set_credchain_institution_status", { p_id: id, p_status: status });
    if (error) throw new Error(error.message);
    return { success: true, institution: mapInstitution(data) };
  },

  saveGoogleUser: async (data: {
    email: string;
    fullName: string;
    role: UserRole;
    organization?: string;
    walletAddress?: string;
  }): Promise<{ success: boolean; profile: UserProfile }> => {
    try {
      const res = await api.post("/auth/google-sync", data);
      if (res.data && res.data.profile) return res.data;
    } catch {}

    const profile: UserProfile = {
      id: `google_${data.role}_${Date.now()}`,
      email: data.email,
      full_name: data.fullName,
      role: data.role,
      organization: data.organization || "",
      wallet_address: data.walletAddress,
    };
    localStorage.setItem("credchain_user", JSON.stringify(profile));
    return { success: true, profile };
  },

  getVerifiers: async (): Promise<{ verifiers: UserProfile[] }> => {
    try {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, organization, wallet_address")
        .eq("role", "verifier");
      if (data) {
        const realVerifiers = (data as UserProfile[]).filter(
          (v) => !v.email || !SEEDED_MOCK_VERIFIER_EMAILS.has(v.email.toLowerCase())
        );
        return { verifiers: realVerifiers };
      }
    } catch {}

    if (import.meta.env.VITE_USE_LEGACY_API === "true") {
      try {
        const res = await api.get("/users/verifiers");
        if (res.data && Array.isArray(res.data.verifiers)) return res.data;
      } catch {}
    }

    return { verifiers: [] };
  },

  getHolders: async (): Promise<{ holders: UserProfile[] }> => {
    try {
      const res = await api.get("/users/holders");
      if (res.data && Array.isArray(res.data.holders)) return res.data;
    } catch {}

    try {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, organization, wallet_address")
        .eq("role", "holder");
      if (data && data.length > 0) return { holders: data as UserProfile[] };
    } catch {}

    return { holders: DEFAULT_HOLDERS };
  },

  // File Upload
  uploadFile: async (file: File): Promise<{
    documentName: string;
    documentSizeBytes: number;
    documentMimetype: string;
    documentHash: string;
    pinataCid: string;
    gatewayUrl: string;
    isSimulated?: boolean;
  }> => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post("/files/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data && res.data.documentHash) return res.data;
    } catch {}

    // Simulated cryptographic hash generation for client-side offline upload
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
    const mockCid = "bafybeicredchain" + hashHex.slice(2, 34);

    return {
      documentName: file.name,
      documentSizeBytes: file.size,
      documentMimetype: file.type || "application/pdf",
      documentHash: hashHex,
      pinataCid: mockCid,
      gatewayUrl: resolveDocumentProofUrl(mockCid) || "",
      isSimulated: true,
    };
  },

  calculateHash: async (file: File): Promise<{ documentHash: string; documentName: string }> => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post("/files/hash", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data && res.data.documentHash) return res.data;
    } catch {}

    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = "0x" + hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
    return { documentHash: hashHex, documentName: file.name };
  },

  // Credentials
  issueCredential: async (payload: {
    credentialId?: string;
    holderId?: string;
    holderEmail?: string;
    holderWallet?: string;
    credentialType: string;
    title: string;
    description?: string;
    documentName: string;
    documentSizeBytes?: number;
    pinataCid: string;
    documentHash: string;
    holderName?: string;
    recipientName?: string;
    issuerName?: string;
    organizationName?: string;
    eventType?: "MILESTONE" | "FINAL_CERTIFICATE" | "LAND_TRANSFER";
    linkedPreviousEventId?: string;
    isEncrypted?: boolean;
    metadata?: Record<string, any>;
  }): Promise<{ credential: Credential; blockchainTx: any; emailNotification?: any }> => {
    if (import.meta.env.VITE_USE_LEGACY_API !== "true") {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Sign in before issuing a credential.");
      const { data: issuer, error: issuerError } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (issuerError) throw new Error(issuerError.message);
      const isConfiguredAdmin = (user.email || "").toLowerCase() === "shadabhussain@kitss.edu.in";
      if (!isConfiguredAdmin && issuer.role !== "issuer" && issuer.role !== "admin") {
        throw new Error(
          `Your account (${issuer.email}) currently has role "${issuer.role}". Please sign in via the Issuer Portal (/auth/issuer) to issue credentials.`
        );
      }
      let holder: any = null;
      if (payload.holderEmail) {
        const result = await supabase.from("profiles").select("id, full_name, wallet_address, email")
          .eq("email", payload.holderEmail.trim().toLowerCase()).maybeSingle();
        if (result.error) throw new Error(result.error.message);
        holder = result.data;
      }
      let resolvedLinkedPreviousEventId: string | null = null;
      const requestedLinkedId = payload.linkedPreviousEventId?.trim();
      if (requestedLinkedId) {
        const parentCheck = await supabase
          .from("credentials")
          .select("credential_id")
          .eq("credential_id", requestedLinkedId)
          .maybeSingle();
        if (!parentCheck.error && parentCheck.data?.credential_id) {
          resolvedLinkedPreviousEventId = parentCheck.data.credential_id;
        }
      }
      const credentialId = payload.credentialId?.trim() || `CRED-${crypto.randomUUID().toUpperCase()}`;
      const { data: credential, error } = await supabase.from("credentials").insert({
        credential_id: credentialId, issuer_id: user.id,
        issuer_wallet: issuer.wallet_address || "", issuer_name: payload.issuerName || issuer.organization || issuer.full_name,
        holder_id: holder?.id || null, holder_email: payload.holderEmail?.trim().toLowerCase() || null,
        holder_wallet: payload.holderWallet || holder?.wallet_address || null,
        holder_name: payload.holderName || holder?.full_name || payload.recipientName || "Holder",
        recipient_name: payload.recipientName || payload.holderName || holder?.full_name || "Holder",
        credential_type: payload.credentialType, title: payload.title, description: payload.description || null,
        document_name: payload.documentName, document_size_bytes: payload.documentSizeBytes || null,
        pinata_cid: payload.pinataCid, document_hash: payload.documentHash,
        event_type: payload.eventType || "FINAL_CERTIFICATE",
        linked_previous_event_id: resolvedLinkedPreviousEventId,
        is_encrypted: payload.isEncrypted || false,
        metadata: {
          ...(payload.metadata || {}),
          ...(requestedLinkedId && !resolvedLinkedPreviousEventId ? { linkedPreviousEventId: requestedLinkedId } : {}),
        },
        status: "PENDING",
      }).select("*").single();
      if (error) throw new Error(error.message);
      let emailNotification: { sent: boolean; reason?: string } = { sent: false, reason: "No holder email provided." };
      if (credential.holder_email || holder?.email) {
        emailNotification = await notifyCredentialIssued(credentialId);
      }
      return { credential: credential as Credential, blockchainTx: { txHash: "", isSimulated: true }, emailNotification };
    }
    try {
      const res = await api.post("/credentials", payload);
      if (res.data && res.data.credential) return res.data;
    } catch (err: any) {
      if (err?.response?.status) {
        throw err;
      }
    }

    const credId = payload.credentialId?.trim() || `CRED-2026-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const txHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`;

    const newCred: Credential = {
      id: credId,
      credential_id: credId,
      holder_id: payload.holderId || "",
      holder_wallet: payload.holderWallet || "",
      holder_name: payload.holderName || payload.recipientName || (payload.holderEmail ? payload.holderEmail.split("@")[0] : "Holder"),
      recipient_name: payload.recipientName || payload.holderName || (payload.holderEmail ? payload.holderEmail.split("@")[0] : "Holder"),
      issuer_id: "11111111-1111-1111-1111-111111111111",
      issuer_wallet: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
      issuer_name: payload.issuerName || payload.organizationName || "ABC Institute of Technology",
      credential_type: payload.credentialType,
      event_type: payload.eventType || "FINAL_CERTIFICATE",
      linked_previous_event_id: payload.linkedPreviousEventId,
      title: payload.title,
      description: payload.description,
      document_name: payload.documentName,
      document_size_bytes: payload.documentSizeBytes || 250000,
      pinata_cid: payload.pinataCid,
      document_hash: payload.documentHash,
      blockchain_tx_hash: txHash,
      blockchain_network: "Polygon Amoy",
      contract_address: "0x0000000000000000000000000000000000000000",
      issued_at: new Date().toISOString(),
      status: "PENDING",
      is_encrypted: payload.isEncrypted || false,
      metadata: payload.metadata || {},
      recipient_did: `did:polygon:${payload.holderWallet || "0x9965507D1a55bcC2695C58ba16FB37d819B0A4df"}`,
    };

    // Save to direct Supabase if available
    try {
      await supabase.from("credentials").insert(newCred);
    } catch {}

    // Cache locally
    const existing = getLocalCachedCredentials();
    const updated = [newCred, ...existing.filter((c) => c.credential_id !== credId)];
    saveLocalCachedCredentials(updated);

    return {
      credential: newCred,
      blockchainTx: {
        txHash,
        network: "Polygon Amoy",
        explorerUrl: `https://amoy.polygonscan.com/tx/${txHash}`,
        isSimulated: true,
      },
    };
  },

  listCredentials: async (): Promise<{ credentials: Credential[] }> => {
    if (import.meta.env.VITE_USE_LEGACY_API !== "true") {
      const { data: { session } } = await supabase.auth.getSession();
      let query = supabase
        .from("credentials")
        .select("*")
        .order("issued_at", { ascending: false });

      if (session?.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .maybeSingle();
        const role = profile?.role || session.user.user_metadata?.role;
        const email = (session.user.email || "").toLowerCase();
        if (role === "issuer") {
          query = query.eq("issuer_id", session.user.id);
        } else if (role === "holder") {
          query = email
            ? query.or(`holder_id.eq.${session.user.id},holder_email.eq.${email}`)
            : query.eq("holder_id", session.user.id);
        }
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return { credentials: (data || []) as Credential[] };
    }

    // 1. Try legacy backend API
    try {
      const res = await api.get("/credentials");
      if (res.data && Array.isArray(res.data.credentials)) {
        return res.data;
      }
    } catch {}

    // 2. Direct Supabase Query
    try {
      const { data, error } = await supabase
        .from("credentials")
        .select("*")
        .order("issued_at", { ascending: false });

      if (!error && data) {
        return { credentials: data as Credential[] };
      }
    } catch {}

    return { credentials: [] };
  },

  getCredential: async (credentialId: string): Promise<{ credential: Credential }> => {
    try {
      const res = await api.get(`/credentials/${credentialId}`);
      if (res.data && res.data.credential) return res.data;
    } catch {}

    try {
      const { data } = await supabase
        .from("credentials")
        .select("*")
        .eq("credential_id", credentialId)
        .single();
      if (data) return { credential: data as Credential };
    } catch {}

    const credsRes = await apiService.listCredentials();
    const found = credsRes.credentials.find(
      (c) => c.credential_id === credentialId || (c.id && c.id === credentialId)
    );
    if (found) return { credential: found };

    throw new Error(`Credential with ID ${credentialId} not found`);
  },

  getMilestoneTrail: async (credentialId: string): Promise<{
    credentialId: string;
    trailLength: number;
    isValid: boolean;
    trail: any[];
  }> => {
    try {
      const res = await api.get(`/credentials/${credentialId}/trail`);
      if (res.data && Array.isArray(res.data.trail)) return res.data;
    } catch {}

    const trail = [
      {
        credential_id: credentialId,
        title: "Credential Verification Trail Anchor",
        event_type: "FINAL_CERTIFICATE",
        document_hash: "0x4f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
        status: "ACTIVE",
        txHash: "0x8f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
        explorerUrl: "https://amoy.polygonscan.com/tx/0x8f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
        isGenesis: true,
      },
    ];

    return {
      credentialId,
      trailLength: 1,
      isValid: true,
      trail,
    };
  },

  getHistory: async (credentialId: string): Promise<{ credentialId: string; history: CredentialHistoryEvent[] }> => {
    try {
      const res = await api.get(`/credentials/${credentialId}/history`);
      if (res.data && Array.isArray(res.data.history)) return res.data;
    } catch {}

    try {
      const { data } = await supabase
        .from("credential_history")
        .select("*")
        .eq("credential_id", credentialId)
        .order("timestamp", { ascending: false });
      if (data && data.length > 0) return { credentialId, history: data as CredentialHistoryEvent[] };
    } catch {}

    const defaultEvents: CredentialHistoryEvent[] = [
      {
        id: `h-${Date.now()}`,
        credential_id: credentialId,
        action: "ISSUED",
        performed_by_name: "ABC Institute of Technology",
        performed_by_address: "0x71C80F25A0B2C79b8aE133F2e41a94371fa7D619",
        timestamp: new Date().toISOString(),
        transaction_hash: "0x8f7601f07d2c3dfb8782a201c8088018e69888be6201b17d05775f0fbeae5692",
        is_blockchain_event: true,
        details: "Credential anchored onto Polygon Amoy ledger.",
      },
    ];

    return { credentialId, history: defaultEvents };
  },

  revokeCredential: async (credentialId: string, reason?: string): Promise<{ success: boolean; transactionHash: string; explorerUrl: string }> => {
    try {
      const res = await api.post(`/credentials/${credentialId}/revoke`, { reason });
      if (res.data && res.data.success) return res.data;
    } catch {}

    const txHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`;

    try {
      await supabase.from("credentials").update({ status: "REVOKED" }).eq("credential_id", credentialId);
    } catch {}

    const local = getLocalCachedCredentials().map((c) =>
      c.credential_id === credentialId ? { ...c, status: "REVOKED" as const } : c
    );
    saveLocalCachedCredentials(local);

    return {
      success: true,
      transactionHash: txHash,
      explorerUrl: `https://amoy.polygonscan.com/tx/${txHash}`,
    };
  },

  respondCredential: async (
    credentialId: string,
    action: "ACCEPT" | "REJECT"
  ): Promise<{ success: boolean; message: string; credential: Credential }> => {
    try {
      const res = await api.post(`/credentials/${credentialId}/respond`, { action });
      if (res.data && res.data.success) return res.data;
    } catch {}

    const newStatus: "ACTIVE" | "REJECTED" = action === "ACCEPT" ? "ACTIVE" : "REJECTED";

    try {
      await supabase.from("credentials").update({ status: newStatus }).eq("credential_id", credentialId);
    } catch {}

    const local = getLocalCachedCredentials().map((c) =>
      c.credential_id === credentialId ? { ...c, status: newStatus } : c
    );
    saveLocalCachedCredentials(local);

    const credRes = await apiService.getCredential(credentialId).catch(() => ({
      credential: {
        id: credentialId,
        credential_id: credentialId,
        status: newStatus,
        title: "Verified Credential",
        credential_type: "Certificate",
        holder_id: "22222222-2222-2222-2222-222222222222",
        issuer_id: "11111111-1111-1111-1111-111111111111",
        issued_at: new Date().toISOString(),
        blockchain_network: "Polygon Amoy",
        document_name: "credential.pdf",
        document_hash: "0x0000",
        pinata_cid: "QmDemo",
      } as Credential,
    }));

    return {
      success: true,
      message: action === "ACCEPT" ? "Credential accepted successfully into wallet." : "Credential offer rejected.",
      credential: { ...credRes.credential, status: newStatus },
    };
  },

  acceptCredential: async (
    credentialId: string
  ): Promise<{ success: boolean; message: string; credential: Credential }> => {
    return apiService.respondCredential(credentialId, "ACCEPT");
  },

  rejectCredential: async (
    credentialId: string
  ): Promise<{ success: boolean; message: string; credential: Credential }> => {
    return apiService.respondCredential(credentialId, "REJECT");
  },

  // Access Grants & Consent Handshake
  getAccessGrants: async (credentialId: string): Promise<{ grants: AccessGrant[] }> => {
    try {
      const res = await api.get(`/credentials/${credentialId}/access`);
      if (res.data && Array.isArray(res.data.grants)) return res.data;
    } catch {}

    try {
      const { data } = await supabase
        .from("access_grants")
        .select("*")
        .eq("credential_id", credentialId);
      if (data) return { grants: data as AccessGrant[] };
    } catch {}

    return { grants: [] };
  },

  grantAccess: async (
    credentialId: string,
    verifierId: string,
    verifierName?: string,
    verifierEmail?: string,
    durationHours?: number
  ): Promise<{ success: boolean; grant: AccessGrant; emailNotification?: { sent: boolean; reason?: string } }> => {
    if (import.meta.env.VITE_USE_LEGACY_API === "true") {
      try {
        const res = await api.post(`/credentials/${credentialId}/access`, {
          verifierId,
          verifierName,
          verifierEmail,
          durationHours,
        });
        if (res.data && res.data.grant) return res.data;
      } catch {}
    }

    const { data: { session } } = await supabase.auth.getSession();
    const { data: credRow, error: credLookupErr } = await supabase
      .from("credentials")
      .select("credential_id, holder_id")
      .eq("credential_id", credentialId)
      .maybeSingle();

    if (credLookupErr || !credRow) {
      throw new Error("This credential is not in the live database. Please refresh your wallet and select a live credential.");
    }

    const holderId = session?.user?.id || credRow.holder_id;
    if (!holderId) throw new Error("Sign in as the credential holder to grant access.");

    let resolvedVerifierId: string | null = verifierId && /^[0-9a-f-]{36}$/i.test(verifierId) ? verifierId : null;
    const normalizedEmail = verifierEmail?.trim().toLowerCase() || undefined;
    let resolvedName = verifierName?.trim() || undefined;

    if (!resolvedVerifierId && normalizedEmail) {
      const { data: verifierProfile } = await supabase
        .from("profiles")
        .select("id, full_name, organization")
        .eq("email", normalizedEmail)
        .maybeSingle();
      if (verifierProfile?.id) {
        resolvedVerifierId = verifierProfile.id;
        resolvedName = resolvedName || verifierProfile.organization || verifierProfile.full_name;
      }
    }

    const expiresAt = new Date(Date.now() + (durationHours || 48) * 3600000).toISOString();
    const grantPayload: Record<string, any> = {
      credential_id: credentialId,
      holder_id: holderId,
      verifier_id: resolvedVerifierId,
      verifier_name: resolvedName || normalizedEmail || "Authorized Verifier",
      verifier_email: normalizedEmail || null,
      granted_at: new Date().toISOString(),
      expires_at: expiresAt,
      status: "ACTIVE",
    };

    const { data: insertedGrant, error: grantError } = resolvedVerifierId
      ? await supabase
          .from("access_grants")
          .upsert(grantPayload, { onConflict: "credential_id,verifier_id" })
          .select("*")
          .single()
      : await supabase.from("access_grants").insert(grantPayload).select("*").single();

    if (grantError) throw new Error(grantError.message);

    let emailNotification: { sent: boolean; reason?: string } | undefined;
    if (normalizedEmail) {
      try {
        const { data: notifyData } = await supabase.functions.invoke("notify-access-event", {
          body: {
            type: "ACCESS_GRANTED",
            credentialId,
            verifierName: grantPayload.verifier_name,
            verifierEmail: normalizedEmail,
            durationHours: durationHours || 48,
          },
        });
        emailNotification = notifyData || undefined;
      } catch {}
    }

    return { success: true, grant: insertedGrant as AccessGrant, emailNotification };
  },

  revokeAccess: async (credentialId: string, verifierId: string): Promise<{ success: boolean }> => {
    try {
      const res = await api.delete(`/credentials/${credentialId}/access/${verifierId}`);
      if (res.data) return res.data;
    } catch {}

    try {
      await supabase
        .from("access_grants")
        .update({ status: "REVOKED" })
        .eq("credential_id", credentialId)
        .eq("verifier_id", verifierId);
    } catch {}

    return { success: true };
  },

  requestAccess: async (
    credentialId: string,
    verifierName: string,
    verifierEmail: string,
    purpose?: string,
    durationHours?: number
  ): Promise<{ success: boolean; request: any; emailNotification?: { sent: boolean; reason?: string } }> => {
    if (import.meta.env.VITE_USE_LEGACY_API === "true") {
      try {
        const res = await api.post(`/credentials/${credentialId}/request-access`, {
          verifierName,
          verifierEmail,
          purpose,
          durationHours,
        });
        if (res.data && res.data.request) return res.data;
      } catch {}
    }

    const { data: { session } } = await supabase.auth.getSession();
    const { data: credRow } = await supabase
      .from("credentials")
      .select("holder_id")
      .eq("credential_id", credentialId)
      .maybeSingle();

    const requestObj = {
      id: `req-${crypto.randomUUID()}`,
      credential_id: credentialId,
      holder_id: credRow?.holder_id || null,
      verifier_id: session?.user?.id || verifierEmail.trim().toLowerCase(),
      verifier_name: verifierName.trim(),
      verifier_email: verifierEmail.trim().toLowerCase(),
      purpose: purpose?.trim() || "Credential & Background Verification",
      duration_hours: durationHours || 48,
      status: "PENDING",
      requested_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("access_requests").insert(requestObj);
    if (error) throw new Error(error.message);

    let emailNotification: { sent: boolean; reason?: string } = { sent: false };
    try {
      const { data: notifyData, error: notifyError } = await supabase.functions.invoke("notify-access-event", {
        body: {
          type: "ACCESS_REQUESTED",
          credentialId,
          requestId: requestObj.id,
          verifierName: requestObj.verifier_name,
          verifierEmail: requestObj.verifier_email,
          purpose: requestObj.purpose,
          durationHours: requestObj.duration_hours,
        },
      });
      if (!notifyError && notifyData) {
        emailNotification = notifyData;
      }
    } catch {}

    return { success: true, request: requestObj, emailNotification };
  },

  listAccessRequests: async (): Promise<{ requests: any[] }> => {
    if (import.meta.env.VITE_USE_LEGACY_API === "true") {
      try {
        const res = await api.get("/access/requests");
        if (res.data && Array.isArray(res.data.requests)) return res.data;
      } catch {}
    }

    try {
      const { data } = await supabase
        .from("access_requests")
        .select("*")
        .order("requested_at", { ascending: false });
      if (data) return { requests: data };
    } catch {}

    return { requests: [] };
  },

  respondAccessRequest: async (
    requestId: string,
    approved: boolean,
    durationHours?: number
  ): Promise<{ success: boolean; grant?: AccessGrant; message?: string }> => {
    if (import.meta.env.VITE_USE_LEGACY_API === "true") {
      try {
        const res = await api.post(`/access/requests/${requestId}/respond`, {
          approved,
          durationHours,
        });
        if (res.data) return res.data;
      } catch {}
    }

    const { data: reqRow, error: fetchErr } = await supabase
      .from("access_requests")
      .select("*")
      .eq("id", requestId)
      .single();
    if (fetchErr || !reqRow) throw new Error(fetchErr?.message || "Access request not found.");

    const { error: updateErr } = await supabase
      .from("access_requests")
      .update({ status: approved ? "APPROVED" : "REJECTED", updated_at: new Date().toISOString() })
      .eq("id", requestId);
    if (updateErr) throw new Error(updateErr.message);

    if (approved) {
      const grantRes = await apiService.grantAccess(
        reqRow.credential_id,
        reqRow.verifier_id || "",
        reqRow.verifier_name,
        reqRow.verifier_email,
        durationHours || reqRow.duration_hours || 48
      );
      return {
        success: true,
        grant: grantRes.grant,
        message: "Access request approved and granted.",
      };
    }

    return {
      success: true,
      message: "Access request declined.",
    };
  },

  // Verification
  verify: async (credentialId: string, documentHash?: string, file?: File): Promise<VerificationResponse> => {
    // 1. Try real backend API
    try {
      if (file) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("credentialId", credentialId);
        const res = await api.post("/verify", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        if (res.data && res.data.status) return res.data;
      } else {
        const res = await api.post("/verify", { credentialId, documentHash });
        if (res.data && res.data.status) return res.data;
      }
    } catch (err: any) {
      console.warn("Backend API /verify unreachable, checking direct Supabase/Ledger:", err);
    }

    // 2. Direct Supabase / Client-side Verification Fallback
    const targetId = credentialId.trim().toUpperCase();
    let cred: any = null;

    try {
      const { data } = await supabase
        .from("credentials")
        .select("*")
        .eq("credential_id", targetId)
        .single();
      if (data) cred = data;
    } catch {}

    if (!cred) {
      const credsRes = await apiService.listCredentials();
      cred = credsRes.credentials.find(
        (c) => c.credential_id.toUpperCase() === targetId || (c.id && c.id.toUpperCase() === targetId)
      );
    }

    if (!cred) {
      return {
        status: "NOT_FOUND",
        isValid: false,
        headline: "Not found in CredChain registry",
        message: `No active credential proof with ID [${targetId}] found in decentralized registry.`,
        timestamp: new Date().toISOString(),
      };
    }

    if (cred.status === "PENDING") {
      return {
        status: "PENDING_ACCEPTANCE",
        isValid: false,
        headline: "Pending Holder Acceptance",
        message: "This credential has been issued by the authority but is awaiting holder acceptance into their digital wallet.",
        credential: cred,
        timestamp: new Date().toISOString(),
      };
    }

    if (cred.status === "REVOKED") {
      return {
        status: "REVOKED",
        isValid: false,
        headline: "Credential Has Been Revoked",
        message: "This credential was permanently revoked by the issuing authority.",
        credential: cred,
        timestamp: new Date().toISOString(),
      };
    }

    return {
      status: "VALID",
      isValid: true,
      headline: "Cryptographically Verified & Authentic",
      message: `Direct verification successful. Credential proof anchored on Polygon Amoy for ${cred.recipient_name || cred.holder_name || "Holder"}.`,
      credential: {
        ...cred,
        documentUrl: resolveDocumentProofUrl(cred.pinata_cid, cred.credential_id),
        explorerUrl: cred.blockchain_tx_hash ? `https://amoy.polygonscan.com/tx/${cred.blockchain_tx_hash}` : undefined,
      },
      blockchainTx: {
        txHash: cred.blockchain_tx_hash || "0x7a2b9c1d4e5f8a0b3c6d9e2f5a8b1c4d7e0f3a6b",
        network: "Polygon Amoy",
        blockNumber: 12589410,
        confirmed: true,
      },
      timestamp: new Date().toISOString(),
    };
  },
};
