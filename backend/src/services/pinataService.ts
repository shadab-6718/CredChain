import axios from "axios";
import FormData from "form-data";
import { ENV } from "../config/env";
import crypto from "crypto";
import fs from "fs";
import path from "path";

export interface PinataUploadResult {
  cid: string;
  pinSize: number;
  timestamp: string;
  gatewayUrl: string;
  isMock?: boolean;
}

export interface LocalProofFile {
  buffer: Buffer;
  fileName: string;
  mimetype: string;
  size: number;
  uploadedAt: string;
}

const LOCAL_PROOF_DIR = path.resolve(__dirname, "../../.local-ipfs");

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

function isRealSecret(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !trimmed.toLowerCase().startsWith("your-");
}

function sanitizeCidForFs(cid: string): string {
  return cid.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export class PinataService {
  /**
   * Returns true if real Pinata credentials (not placeholders) are configured
   */
  public static isConfigured(): boolean {
    return (
      isRealSecret(ENV.PINATA_JWT) ||
      (isRealSecret(ENV.PINATA_API_KEY) && isRealSecret(ENV.PINATA_SECRET_API_KEY))
    );
  }

  /**
   * Saves a document buffer locally so simulated/offline IPFS proofs can still be viewed
   */
  public static saveLocalProof(
    cid: string,
    fileBuffer: Buffer,
    fileName: string,
    mimetype: string = "application/octet-stream"
  ): void {
    try {
      fs.mkdirSync(LOCAL_PROOF_DIR, { recursive: true });
      const safeCid = sanitizeCidForFs(cid);
      fs.writeFileSync(path.join(LOCAL_PROOF_DIR, safeCid), fileBuffer);
      fs.writeFileSync(
        path.join(LOCAL_PROOF_DIR, `${safeCid}.meta.json`),
        JSON.stringify({
          fileName,
          mimetype,
          size: fileBuffer.length,
          uploadedAt: new Date().toISOString(),
        })
      );
    } catch (err) {
      console.warn("⚠️ Failed to persist local proof file:", err);
    }
  }

  /**
   * Checks if a proof file exists in local storage
   */
  public static hasLocalProof(cid: string): boolean {
    if (!cid) return false;
    const safeCid = sanitizeCidForFs(cid);
    return fs.existsSync(path.join(LOCAL_PROOF_DIR, safeCid));
  }

  /**
   * Retrieves a locally stored proof file if present
   */
  public static getLocalProof(cid: string): LocalProofFile | null {
    if (!cid) return null;
    const safeCid = sanitizeCidForFs(cid);
    const filePath = path.join(LOCAL_PROOF_DIR, safeCid);
    const metaPath = path.join(LOCAL_PROOF_DIR, `${safeCid}.meta.json`);

    if (!fs.existsSync(filePath)) return null;

    const buffer = fs.readFileSync(filePath);
    let meta = {
      fileName: `${safeCid}.bin`,
      mimetype: "application/octet-stream",
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
    };

    if (fs.existsSync(metaPath)) {
      try {
        meta = { ...meta, ...JSON.parse(fs.readFileSync(metaPath, "utf-8")) };
      } catch {
        // ignore malformed meta
      }
    }

    return { buffer, ...meta };
  }

  /**
   * Returns true if the CID is simulated, a seeded demo CID, stored locally, or not a valid IPFS CID
   */
  public static isSimulatedCid(cid?: string): boolean {
    if (!cid) return true;
    const trimmed = cid.trim();
    if (!trimmed) return true;
    if (trimmed.startsWith("bafybeicredchain")) return true;
    if (KNOWN_DEMO_CIDS.has(trimmed)) return true;
    if (this.hasLocalProof(trimmed)) return true;

    const isCidV0 = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(trimmed);
    const isCidV1 = /^baf[a-z2-7]{50,}$/i.test(trimmed);
    return !isCidV0 && !isCidV1;
  }

  /**
   * Uploads a file buffer to Pinata IPFS (with local proof storage fallback)
   */
  public static async uploadFile(
    fileBuffer: Buffer,
    fileName: string,
    metadata?: Record<string, any>
  ): Promise<PinataUploadResult> {
    // If real Pinata JWT or API keys are provided, upload to real IPFS
    if (this.isConfigured()) {
      try {
        const formData = new FormData();
        formData.append("file", fileBuffer, { filename: fileName });

        const sanitizedKeyValues: Record<string, string | number> = {
          platform: "CredChain",
        };
        if (metadata) {
          for (const [key, val] of Object.entries(metadata)) {
            if (val === undefined || val === null) continue;
            sanitizedKeyValues[key] =
              typeof val === "number" || typeof val === "string" ? val : String(val);
          }
        }

        const pinataMetadata = JSON.stringify({
          name: `CredChain_${fileName}_${Date.now()}`,
          keyvalues: sanitizedKeyValues,
        });
        formData.append("pinataMetadata", pinataMetadata);

        const pinataOptions = JSON.stringify({
          cidVersion: 1,
        });
        formData.append("pinataOptions", pinataOptions);

        const headers: Record<string, string> = {
          ...formData.getHeaders(),
        };

        if (isRealSecret(ENV.PINATA_JWT)) {
          headers["Authorization"] = `Bearer ${ENV.PINATA_JWT}`;
        } else {
          headers["pinata_api_key"] = ENV.PINATA_API_KEY;
          headers["pinata_secret_api_key"] = ENV.PINATA_SECRET_API_KEY;
        }

        const response = await axios.post(
          "https://api.pinata.cloud/pinning/pinFileToIPFS",
          formData,
          {
            maxBodyLength: Infinity,
            headers,
          }
        );

        const cid = response.data.IpfsHash;
        return {
          cid,
          pinSize: response.data.PinSize || fileBuffer.length,
          timestamp: response.data.Timestamp || new Date().toISOString(),
          gatewayUrl: `${ENV.PINATA_GATEWAY_URL}${cid}`,
          isMock: false,
        };
      } catch (error: any) {
        console.error("⚠️ Pinata real upload error:", error.response?.data || error.message);
        console.warn("⚠️ Falling back to local proof storage + deterministic IPFS simulation.");
      }
    }

    // Deterministic Mock IPFS CID for offline / unconfigured demo
    const mockHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");
    const simulatedCid = `bafybeicredchain${mockHash.substring(0, 32)}`;
    const mimetype = typeof metadata?.mimetype === "string" ? metadata.mimetype : "application/octet-stream";

    this.saveLocalProof(simulatedCid, fileBuffer, fileName, mimetype);

    return {
      cid: simulatedCid,
      pinSize: fileBuffer.length,
      timestamp: new Date().toISOString(),
      gatewayUrl: this.getDocumentUrl(simulatedCid),
      isMock: true,
    };
  }

  /**
   * Generates a working document proof URL (Pinata gateway for real CIDs, local proof endpoint for simulated/demo CIDs)
   */
  public static getDocumentUrl(cid?: string, credentialId?: string): string {
    if (!cid) return "";
    if (this.isSimulatedCid(cid)) {
      const base = `/api/files/proof/${encodeURIComponent(cid)}`;
      return credentialId ? `${base}?credentialId=${encodeURIComponent(credentialId)}` : base;
    }
    return `${ENV.PINATA_GATEWAY_URL}${cid}`;
  }

  /**
   * Generates gateway URL for a given CID
   */
  public static getGatewayUrl(cid: string): string {
    return this.getDocumentUrl(cid);
  }
}
