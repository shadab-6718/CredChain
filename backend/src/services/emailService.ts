import nodemailer from "nodemailer";
import path from "path";
import fs from "fs";
import { ENV } from "../config/env";

export interface CredentialEmailPayload {
  toEmail: string;
  holderName: string;
  issuerName: string;
  credentialTitle: string;
  credentialId: string;
  isTest?: boolean;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c] || c));

export class EmailService {
  private static createTransporter() {
    if (!ENV.SMTP_USER || !ENV.SMTP_PASS) {
      return null;
    }

    return nodemailer.createTransport({
      host: ENV.SMTP_HOST,
      port: ENV.SMTP_PORT,
      secure: ENV.SMTP_SECURE,
      auth: {
        user: ENV.SMTP_USER,
        pass: ENV.SMTP_PASS,
      },
    });
  }

  /**
   * Sends a brief automated notification email to the holder when a credential is issued,
   * with a direct link to the Holder login page to accept the credential.
   */
  public static async sendCredentialIssuedEmail(
    payload: CredentialEmailPayload
  ): Promise<{ sent: boolean; messageId?: string; reason?: string; holderLoginUrl: string }> {
    const baseUrl = (ENV.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
    const holderLoginUrl = `${baseUrl}/auth/holder`;

    const subject = `Credential Issued by ${payload.issuerName.replace(/[\r\n]/g, " ")} \u2014 CredChain${payload.isTest ? " (Test)" : ""}`;
    const text = [
      `Hello ${payload.holderName},`,
      ``,
      ...(payload.isTest ? ["This is a test notification with fictional credential details.", ""] : []),
      `${payload.issuerName} has issued "${payload.credentialTitle}" (ID: ${payload.credentialId}) to you on CredChain.`,
      ``,
      `Please log in to your Holder account and accept the credential:`,
      holderLoginUrl,
      ``,
      `Regards,`,
      `CredChain`,
    ].join("\n");

    const logoPath = path.resolve(__dirname, "../../../frontend/public/credchain-email-logo.png");
    const hasLogo = fs.existsSync(logoPath);
    const logoSrc = hasLogo ? "cid:credchain-logo" : `${baseUrl}/credchain-email-logo.png`;

    const supportEmail = ENV.SMTP_USER || ENV.SMTP_FROM;
    const html = `
      <div style="margin:0;padding:24px 12px;background:#f4f7f8;font-family:Arial,Helvetica,sans-serif;color:#17242a">
        <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #d9e2ea;border-radius:12px;overflow:hidden">
          <div style="background:#0d3338;padding:22px 28px;border-bottom:4px solid #0d9488">
            <div style="margin-bottom:14px">
              <img src="${escapeHtml(logoSrc)}" alt="CredChain" width="28" height="28" style="vertical-align:middle;border-radius:6px">
              <strong style="font-size:20px;color:#ffffff;vertical-align:middle;margin-left:8px">CredChain</strong>
            </div>
            <div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#99f6e4;text-transform:uppercase">CREDENTIAL ISSUED</div>
          </div>
          <div style="padding:28px">
            <p style="margin:0 0 10px;font-size:15px;color:#475569">Hi ${escapeHtml(payload.holderName)},</p>
            <h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:#0f172a">Your credential is ready</h1>
            ${payload.isTest ? '<p style="margin:0 0 12px;font-size:12px;color:#b45309;font-weight:bold">MOCK TEST NOTIFICATION — Fictional credential details</p>' : ""}
            <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155">
              A credential has been issued to you. Sign in to CredChain to review and accept it into your wallet.
            </p>
            <div style="background:#eef8f5;border:1px solid #c5e7dc;border-radius:10px;padding:18px 20px;margin-bottom:24px">
              <div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#0d6e5d;text-transform:uppercase;margin-bottom:6px">CREDENTIAL</div>
              <div style="font-size:18px;font-weight:bold;color:#0f172a;margin-bottom:4px">${escapeHtml(payload.credentialTitle)}</div>
              <div style="font-size:14px;color:#475569">Issued by ${escapeHtml(payload.issuerName)} &bull; ID: ${escapeHtml(payload.credentialId)}</div>
            </div>
            <p style="margin:0 0 18px">
              <a href="${escapeHtml(holderLoginUrl)}" style="display:inline-block;background:#0d6e5d;color:#ffffff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Sign in &amp; accept</a>
            </p>
            <p style="margin:0;font-size:13px;color:#64748b">You can review the credential before accepting it.</p>
          </div>
          <div style="padding:18px 28px;border-top:1px solid #e2e8f0;background:#fafbfc;font-size:12px;line-height:1.6;color:#64748b">
            <strong style="color:#334155">CredChain &middot; Credential security</strong><br>
            If you weren&#39;t expecting this email, you can ignore it. For help, contact <a href="mailto:${escapeHtml(supportEmail)}" style="color:#0d6e5d">${escapeHtml(supportEmail)}</a>.
          </div>
        </div>
      </div>
    `;

    const transporter = this.createTransporter();
    if (!transporter) {
      console.warn(
        `[EmailService] SMTP_USER/SMTP_PASS not configured. Skipped sending email to ${payload.toEmail}. Holder login link: ${holderLoginUrl}`
      );
      return {
        sent: false,
        reason: "SMTP_USER and SMTP_PASS are not configured in backend/.env",
        holderLoginUrl,
      };
    }

    try {
      const info = await transporter.sendMail({
        from: ENV.SMTP_FROM,
        to: payload.toEmail,
        subject,
        text,
        html,
        ...(hasLogo
          ? {
              attachments: [
                {
                  filename: "credchain-logo.png",
                  path: logoPath,
                  cid: "credchain-logo",
                },
              ],
            }
          : {}),
      });
      console.log(`[EmailService] Credential notification sent to ${payload.toEmail} (messageId: ${info.messageId})`);
      return {
        sent: true,
        messageId: info.messageId,
        holderLoginUrl,
      };
    } catch (err: any) {
      console.error(`[EmailService] Failed to send email to ${payload.toEmail}:`, err?.message || err);
      return {
        sent: false,
        reason: err?.message || "Failed to send email",
        holderLoginUrl,
      };
    }
  }
}
