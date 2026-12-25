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

    const html = `
      <div style="font-family: Arial, sans-serif; color: #1a2224; line-height: 1.5; max-width: 560px; border: 1px solid #e2e8f0; border-radius: 10px; padding: 24px; background-color: #ffffff;">
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
          <img src="${escapeHtml(logoSrc)}" alt="" width="32" height="32" style="vertical-align:middle;" />
          <span style="font-size: 18px; font-weight: bold; color: #004d40; letter-spacing: -0.3px;">Cred<span style="color: #00acc1;">Chain</span></span>
        </div>
        <p style="margin-top: 0;">Hello ${escapeHtml(payload.holderName)},</p>
        ${payload.isTest ? '<p><strong>Test notification with fictional credential details.</strong></p>' : ''}
        <p><strong>${escapeHtml(payload.issuerName)}</strong> has issued <strong>${escapeHtml(payload.credentialTitle)}</strong> (ID: <code>${escapeHtml(payload.credentialId)}</code>) to you on CredChain.</p>
        <p>Please log in to your Holder account to accept the credential:</p>
        <p style="margin: 20px 0;">
          <a href="${holderLoginUrl}" style="background-color: #006a6a; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
            Log in to Holder Account
          </a>
        </p>
        <p style="font-size: 12px; color: #555;">Direct link: <a href="${holderLoginUrl}">${holderLoginUrl}</a></p>
        <p style="margin-bottom: 0;">Regards,<br/>CredChain</p>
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
