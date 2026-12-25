import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";
import { logoBase64 } from "./logo.ts";

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c] || c));

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ sent: false }, 405);
  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return reply({ sent: false, reason: "Sign in required." }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (authError || !user) return reply({ sent: false, reason: "Invalid session." }, 401);

  let credentialId: string;
  try {
    const body = await req.json();
    if (typeof body.credentialId !== "string" || !body.credentialId.trim()) throw new Error();
    credentialId = body.credentialId.trim();
  } catch {
    return reply({ sent: false, reason: "Credential ID required." }, 400);
  }
  const { data: cred, error } = await db.from("credentials").select("*")
    .eq("credential_id", credentialId).eq("issuer_id", user.id).maybeSingle();
  if (error || !cred) return reply({ sent: false, reason: "Credential not found." }, 404);
  if (cred.status !== "PENDING") return reply({ sent: false, reason: "Credential is not pending." }, 409);
  let recipient = cred.holder_email;
  if (!recipient && cred.holder_id) {
    const { data } = await db.from("profiles").select("email").eq("id", cred.holder_id).maybeSingle();
    recipient = data?.email;
  }
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return reply({ sent: false, reason: "Holder email unavailable." }, 400);
  }
  const host = Deno.env.get("SMTP_HOST");
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  const from = Deno.env.get("SMTP_FROM") || smtpUser;
  const clientUrl = Deno.env.get("CLIENT_URL")?.replace(/\/$/, "");
  if (!host || !smtpUser || !smtpPass || !from || !clientUrl) {
    return reply({ sent: false, reason: "SMTP or CLIENT_URL is not configured." }, 503);
  }
  const { error: claimError } = await db.from("credential_email_notifications")
    .insert({ credential_id: credentialId, status: "processing" });
  if (claimError?.code === "23505") {
    const { data } = await db.from("credential_email_notifications").select("status")
      .eq("credential_id", credentialId).single();
    return reply({ sent: data?.status === "sent", reason: data?.status === "sent" ? "Already sent." : "Notification is processing." });
  }
  if (claimError) return reply({ sent: false, reason: "Notification tracking unavailable." }, 503);
  try {
    const port = Number(Deno.env.get("SMTP_PORT") || "587");
    const holderUrl = `${clientUrl}/auth/holder`;
    const holderName = cred.holder_name || "Holder";
    const transport = nodemailer.createTransport({
      host, port, secure: Deno.env.get("SMTP_SECURE") === "true" || port === 465,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    });
    const supportEmail = Deno.env.get("SMTP_USER") || from;
    await transport.sendMail({
      from, to: recipient,
      subject: `Your credential is ready — ${String(cred.issuer_name).replace(/[\r\n]/g, " ")} | CredChain`,
      text: `Hi ${holderName},\n\nYour credential is ready.\n\nA credential has been issued to you by ${cred.issuer_name}: ${cred.title} (ID: ${credentialId}).\n\nSign in & accept:\n${holderUrl}\n\nYou can review the credential before accepting it.\n\nCredChain · Credential security`,
      html: `<div style="margin:0;padding:24px 12px;background:#f4f7f8;font-family:Arial,Helvetica,sans-serif;color:#17242a">
        <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #d9e2ea;border-radius:12px;overflow:hidden">
          <div style="background:#0d3338;padding:22px 28px;border-bottom:4px solid #0d9488">
            <div style="margin-bottom:14px">
              <img src="cid:credchain-logo" alt="CredChain" width="28" height="28" style="vertical-align:middle;border-radius:6px">
              <strong style="font-size:20px;color:#ffffff;vertical-align:middle;margin-left:8px">CredChain</strong>
            </div>
            <div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#99f6e4;text-transform:uppercase">CREDENTIAL ISSUED</div>
          </div>
          <div style="padding:28px">
            <p style="margin:0 0 10px;font-size:15px;color:#475569">Hi ${escapeHtml(holderName)},</p>
            <h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:#0f172a">Your credential is ready</h1>
            <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155">
              A credential has been issued to you. Sign in to CredChain to review and accept it into your wallet.
            </p>
            <div style="background:#eef8f5;border:1px solid #c5e7dc;border-radius:10px;padding:18px 20px;margin-bottom:24px">
              <div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#0d6e5d;text-transform:uppercase;margin-bottom:6px">CREDENTIAL</div>
              <div style="font-size:18px;font-weight:bold;color:#0f172a;margin-bottom:4px">${escapeHtml(cred.title)}</div>
              <div style="font-size:14px;color:#475569">Issued by ${escapeHtml(cred.issuer_name)} &bull; ID: ${escapeHtml(credentialId)}</div>
            </div>
            <p style="margin:0 0 18px">
              <a href="${escapeHtml(holderUrl)}" style="display:inline-block;background:#0d6e5d;color:#ffffff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Sign in &amp; accept</a>
            </p>
            <p style="margin:0;font-size:13px;color:#64748b">You can review the credential before accepting it.</p>
          </div>
          <div style="padding:18px 28px;border-top:1px solid #e2e8f0;background:#fafbfc;font-size:12px;line-height:1.6;color:#64748b">
            <strong style="color:#334155">CredChain &middot; Credential security</strong><br>
            If you weren&#39;t expecting this email, you can ignore it. For help, contact <a href="mailto:${escapeHtml(supportEmail)}" style="color:#0d6e5d">${escapeHtml(supportEmail)}</a>.
          </div>
        </div>
      </div>`,
      attachments: [{ filename: "credchain-logo.png", content: logoBase64, encoding: "base64", contentType: "image/png", cid: "credchain-logo" }],
    });
  } catch {
    await db.from("credential_email_notifications").delete().eq("credential_id", credentialId);
    return reply({ sent: false, reason: "SMTP delivery failed. Retry after checking SMTP settings." }, 502);
  }
  await db.from("credential_email_notifications").update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("credential_id", credentialId);
  return reply({ sent: true });
});
