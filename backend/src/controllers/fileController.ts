import { Request, Response } from "express";
import { HashService } from "../services/hashService";
import { PinataService } from "../services/pinataService";
import { CryptoService } from "../services/cryptoService";
import { SupabaseService } from "../services/supabaseService";
import { ENV } from "../config/env";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export class FileController {
  public static async uploadFile(req: Request, res: Response): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No file uploaded", message: "Please select a certificate or document file." });
        return;
      }

      const { buffer, originalname, size, mimetype } = req.file;
      const shouldEncrypt = req.query.encrypt === "true" || req.body.encrypt === "true";

      // 1. Calculate SHA-256 hash of original document for on-chain integrity
      const documentHash = HashService.calculateSHA256(buffer);

      let bufferToUpload = buffer;
      let encryptionMetadata: Record<string, any> = {};

      // 2. Client-side / Pre-upload encryption (PRD Section 3B & 9)
      if (shouldEncrypt) {
        const encrypted = CryptoService.encryptDocument(buffer);
        bufferToUpload = encrypted.encryptedBuffer;
        encryptionMetadata = {
          isEncrypted: true,
          encryptionAlgorithm: encrypted.algorithm,
          encryptionKey: encrypted.encryptionKey,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
        };
      }

      // 3. Upload to Pinata IPFS
      const pinataResult = await PinataService.uploadFile(bufferToUpload, originalname, {
        uploader: req.user?.email || "anonymous",
        mimetype: shouldEncrypt ? "application/octet-stream" : mimetype,
        isEncrypted: shouldEncrypt,
      });

      res.status(200).json({
        success: true,
        documentName: originalname,
        documentSizeBytes: size,
        documentMimetype: mimetype,
        documentHash,
        pinataCid: pinataResult.cid,
        gatewayUrl: pinataResult.gatewayUrl,
        isSimulated: pinataResult.isMock,
        ...encryptionMetadata,
      });
    } catch (error: any) {
      console.error("File upload error:", error);
      res.status(500).json({
        error: "Upload Failed",
        message: error.message || "Failed to process and store document.",
      });
    }
  }

  public static async calculateHashOnly(req: Request, res: Response): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }

      const documentHash = HashService.calculateSHA256(req.file.buffer);
      res.json({
        documentName: req.file.originalname,
        documentHash,
        sizeBytes: req.file.size,
      });
    } catch (error: any) {
      res.status(500).json({ error: "Hashing failed", message: error.message });
    }
  }

  public static async getDocumentProof(req: Request, res: Response): Promise<void> {
    try {
      const cidParam = (req.params.cid || "").trim();
      const credIdParam = ((req.params.credentialId || req.query.credentialId || "") as string).trim();

      let credential: any = null;
      if (credIdParam) {
        credential = await SupabaseService.getCredentialById(credIdParam);
      }

      const targetCid = cidParam || credential?.pinata_cid || "";

      // 1. If we have the actual uploaded file stored locally, serve it directly
      if (targetCid) {
        const localProof = PinataService.getLocalProof(targetCid);
        if (localProof) {
          res.setHeader("Content-Type", localProof.mimetype || "application/octet-stream");
          res.setHeader(
            "Content-Disposition",
            `inline; filename="${localProof.fileName.replace(/"/g, "")}"`
          );
          res.send(localProof.buffer);
          return;
        }
      }

      // 2. If credential wasn't found by ID, try matching by pinata_cid
      if (!credential && targetCid) {
        const allCredentials = await SupabaseService.listCredentials();
        credential = allCredentials.find((c: any) => c.pinata_cid === targetCid) || null;
      }

      // 3. If it's a real Pinata-hosted CID, redirect to the Pinata gateway
      if (targetCid && !PinataService.isSimulatedCid(targetCid)) {
        res.redirect(`${ENV.PINATA_GATEWAY_URL}${targetCid}`);
        return;
      }

      if (!credential && !targetCid) {
        res.status(404).json({
          error: "Not Found",
          message: "No document proof or CID was specified.",
        });
        return;
      }

      const credId = credential?.credential_id || credIdParam || "N/A";
      const title = credential?.title || credential?.document_name || "CredChain Document Proof";
      const docName = credential?.document_name || "credential-proof.pdf";
      const docHash = credential?.document_hash || "N/A";
      const issuer = credential?.issuer_name || "Authorized Issuer";
      const holder = credential?.holder_name || credential?.recipient_name || "Credential Holder";
      const status = credential?.status || "ACTIVE";
      const issuedAt = credential?.issued_at
        ? new Date(credential.issued_at).toLocaleString()
        : new Date().toLocaleString();
      const txHash = credential?.blockchain_tx_hash || "Anchored on Polygon Amoy";

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CredChain Document Proof — ${escapeHtml(credId)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #0d1517; color: #e1e3e5; margin: 0; padding: 32px 16px; }
    .card { max-width: 760px; margin: 0 auto; background: #151d1f; border: 1px solid #223138; border-radius: 12px; padding: 28px; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(16,185,129,0.15); color: #34d399; border: 1px solid rgba(16,185,129,0.35); }
    h1 { font-size: 22px; margin: 12px 0 4px; color: #ffffff; }
    .sub { color: #9ca3af; font-size: 13px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 20px; }
    .field { background: #0d1517; border: 1px solid #223138; border-radius: 8px; padding: 12px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #9ca3af; margin-bottom: 4px; }
    .val { font-size: 13px; font-weight: 600; color: #f3f4f6; word-break: break-all; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .note { background: rgba(20,184,166,0.1); border: 1px solid rgba(20,184,166,0.3); color: #5eead4; padding: 12px 14px; border-radius: 8px; font-size: 12px; line-height: 1.5; }
    @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">CREDCHAIN VERIFIED DOCUMENT PROOF &bull; ${escapeHtml(status)}</span>
    <h1>${escapeHtml(title)}</h1>
    <div class="sub">Cryptographic off-chain &amp; on-chain proof summary for <strong>${escapeHtml(docName)}</strong></div>
    <div class="grid">
      <div class="field"><div class="label">Credential ID</div><div class="val">${escapeHtml(credId)}</div></div>
      <div class="field"><div class="label">Issued Date</div><div class="val">${escapeHtml(issuedAt)}</div></div>
      <div class="field"><div class="label">Issuing Authority</div><div class="val">${escapeHtml(issuer)}</div></div>
      <div class="field"><div class="label">Credential Holder</div><div class="val">${escapeHtml(holder)}</div></div>
      <div class="field" style="grid-column: 1 / -1;"><div class="label">SHA-256 Document Hash</div><div class="val">${escapeHtml(docHash)}</div></div>
      <div class="field" style="grid-column: 1 / -1;"><div class="label">IPFS / Pinata CID (Demo / Simulated)</div><div class="val">${escapeHtml(targetCid || "N/A")}</div></div>
      <div class="field" style="grid-column: 1 / -1;"><div class="label">Polygon Amoy Transaction Hash</div><div class="val">${escapeHtml(txHash)}</div></div>
    </div>
    <div class="note">
      This document proof is served from CredChain's local verification registry because this credential uses a demo/simulated IPFS CID (or Pinata API credentials are not configured in <code>backend/.env</code>). Configure <code>PINATA_JWT</code> or <code>PINATA_API_KEY</code> in <code>backend/.env</code> to pin newly uploaded files directly to Pinata IPFS.
    </div>
  </div>
</body>
</html>`;

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(html);
    } catch (error: any) {
      res.status(500).json({ error: "Failed to load document proof", message: error.message });
    }
  }
}
