import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";
import { logoBase64 } from "./logo.ts";

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c] || c));

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ sent: false }, 405);

  let body: {
    type?: string;
    credentialId?: string;
    requestId?: string;
    verifierName?: string;
    verifierEmail?: string;
    purpose?: string;
    durationHours?: number;
  };
  try {
    body = await req.json();
  } catch {
    return reply({ sent: false, reason: "Invalid JSON payload." }, 400);
  }

  const eventType = body.type;
  const credentialId = typeof body.credentialId === "string" ? body.credentialId.trim() : "";
  if (!credentialId || (eventType !== "ACCESS_REQUESTED" && eventType !== "ACCESS_GRANTED")) {
    return reply({ sent: false, reason: "Valid type and credentialId are required." }, 400);
  }

  const host = Deno.env.get("SMTP_HOST");
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  const from = Deno.env.get("SMTP_FROM") || smtpUser;
  const clientUrl = Deno.env.get("CLIENT_URL")?.replace(/\/$/, "");
  if (!host || !smtpUser || !smtpPass || !from || !clientUrl) {
    return reply({ sent: false, reason: "SMTP or CLIENT_URL is not configured." }, 503);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: cred, error: credError } = await db
    .from("credentials")
    .select("*")
    .eq("credential_id", credentialId)
    .maybeSingle();

  if (credError || !cred) {
    return reply({ sent: false, reason: "Credential not found." }, 404);
  }

  const port = Number(Deno.env.get("SMTP_PORT") || "587");
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: Deno.env.get("SMTP_SECURE") === "true" || port === 465,
    auth: { user: smtpUser, pass: smtpPass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });

  if (eventType === "ACCESS_REQUESTED") {
    let holderEmail = cred.holder_email;
    if (!holderEmail && cred.holder_id) {
      const { data: holderProfile } = await db
        .from("profiles")
        .select("email")
        .eq("id", cred.holder_id)
        .maybeSingle();
      holderEmail = holderProfile?.email;
    }

    if (!holderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(holderEmail)) {
      return reply({ sent: false, reason: "Holder email unavailable." }, 400);
    }

    let verifierName = body.verifierName?.trim() || "Authorized Verifier";
    let verifierEmail = body.verifierEmail?.trim() || "";
    let purpose = body.purpose?.trim() || "Credential Verification";
    let durationHours = body.durationHours || 48;

    if (body.requestId) {
      const { data: reqRow } = await db
        .from("access_requests")
        .select("*")
        .eq("id", body.requestId)
        .eq("credential_id", credentialId)
        .maybeSingle();
      if (reqRow) {
        verifierName = reqRow.verifier_name || verifierName;
        verifierEmail = reqRow.verifier_email || verifierEmail;
        purpose = reqRow.purpose || purpose;
        durationHours = reqRow.duration_hours || durationHours;
      }
    }

    const holderName = cred.holder_name || "Holder";
    const reviewUrl = `${clientUrl}/access-requests`;
    const supportEmail = Deno.env.get("SMTP_USER") || from;

    try {
      await transport.sendMail({
        from,
        to: holderEmail,
        subject: `Review an access request from ${verifierName.replace(/[\r\n]/g, " ")} — CredChain`,
        text: `Hi ${holderName},\n\nReview an access request.\n\n${verifierName}${verifierEmail ? ` (${verifierEmail})` : ""} wants to check your credential "${cred.title}" (ID: ${credentialId}).\nRequested access: ${durationHours}-hour verification (${purpose}).\n\nReview & grant access:\n${reviewUrl}\n\nYou control who can access your credential.\n\nCredChain · Credential security`,
        html: `<div style="margin:0;padding:24px 12px;background:#f4f4f8;font-family:Arial,Helvetica,sans-serif;color:#17242a">
          <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
            <div style="padding:20px 28px 16px;background:#ffffff">
              <div style="margin-bottom:8px">
                <img src="cid:credchain-logo" alt="CredChain" width="26" height="26" style="vertical-align:middle;border-radius:6px">
                <strong style="font-size:20px;color:#172448;vertical-align:middle;margin-left:8px">CredChain</strong>
              </div>
              <div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#4f4678;text-transform:uppercase">HOLDER NOTIFICATIONS</div>
            </div>
            <div style="background:#5b32b4;padding:11px 28px;color:#ffffff;font-size:12px;letter-spacing:1.8px;font-weight:bold;text-transform:uppercase">
              &#9670;&nbsp;&nbsp;PERMISSION REQUEST
            </div>
            <div style="padding:28px">
              <p style="margin:0 0 10px;font-size:15px;color:#475569">Hi ${escapeHtml(holderName)},</p>
              <h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:#172448">Review an access request</h1>
              <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155">
                A verifier wants to check your credential. Review the request and choose how to manage access in CredChain.
              </p>
              <div style="background:#f6f4ff;border:1px solid #e2dcf8;border-radius:10px;overflow:hidden;margin-bottom:24px">
                <div style="padding:16px 20px;border-bottom:1px solid #e2dcf8">
                  <div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#5b32b4;text-transform:uppercase;margin-bottom:5px">REQUESTED BY</div>
                  <div style="font-size:17px;font-weight:bold;color:#0f172a">${escapeHtml(verifierName)}</div>
                  ${verifierEmail ? `<div style="font-size:13px;color:#475569;margin-top:2px">${escapeHtml(verifierEmail)}</div>` : ""}
                </div>
                <div style="padding:16px 20px">
                  <div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#5b32b4;text-transform:uppercase;margin-bottom:5px">CREDENTIAL</div>
                  <div style="font-size:17px;font-weight:bold;color:#0f172a;margin-bottom:4px">${escapeHtml(cred.title)}</div>
                  <div style="font-size:14px;color:#475569">Requested access: ${escapeHtml(durationHours)}-hour verification (${escapeHtml(purpose)})</div>
                </div>
              </div>
              <p style="margin:0 0 18px">
                <a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#5b32b4;color:#ffffff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Review &amp; grant access</a>
              </p>
              <p style="margin:0 0 12px;font-size:14px;color:#475569">
                Need to withdraw existing access? <a href="${escapeHtml(reviewUrl)}" style="color:#5b32b4;font-weight:bold">Review &amp; revoke access</a>.
              </p>
              <p style="margin:0;font-size:13px;color:#64748b">You control who can access your credential.</p>
            </div>
            <div style="padding:18px 28px;border-top:1px solid #e2e8f0;background:#fafbfc;font-size:12px;line-height:1.6;color:#64748b">
              <strong style="color:#334155">CredChain &middot; Credential security</strong><br>
              If you weren&#39;t expecting this email, you can ignore it. For help, contact <a href="mailto:${escapeHtml(supportEmail)}" style="color:#5b32b4">${escapeHtml(supportEmail)}</a>.
            </div>
          </div>
        </div>`,
        attachments: [{ filename: "credchain-logo.png", content: logoBase64, encoding: "base64", contentType: "image/png", cid: "credchain-logo" }],
      });
      return reply({ sent: true });
    } catch {
      return reply({ sent: false, reason: "SMTP delivery failed." }, 502);
    }
  }

  // ACCESS_GRANTED: requires authenticated holder session
  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return reply({ sent: false, reason: "Sign in required." }, 401);
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (authError || !user) return reply({ sent: false, reason: "Invalid session." }, 401);
  if (cred.holder_id && cred.holder_id !== user.id) {
    return reply({ sent: false, reason: "Only the credential holder can notify access grants." }, 403);
  }

  const verifierEmail = body.verifierEmail?.trim();
  const verifierName = body.verifierName?.trim() || "Verifier";
  const durationHours = body.durationHours || 48;
  if (!verifierEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verifierEmail)) {
    return reply({ sent: false, reason: "Verifier email unavailable." }, 400);
  }

  const verifyUrl = `${clientUrl}/verify/${encodeURIComponent(credentialId)}`;
  const supportEmail = Deno.env.get("SMTP_USER") || from;
  try {
    await transport.sendMail({
      from,
      to: verifierEmail,
      subject: `Access granted to verify ${String(cred.title).replace(/[\r\n]/g, " ")} — CredChain`,
      text: `Hi ${verifierName},\n\n${cred.holder_name || "The credential holder"} has granted you ${durationHours}-hour access to verify "${cred.title}" (ID: ${credentialId}).\n\nVerify credential now:\n${verifyUrl}\n\nCredChain · Credential security`,
      html: `<div style="margin:0;padding:24px 12px;background:#f4f7f8;font-family:Arial,Helvetica,sans-serif;color:#17242a">
        <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #d9e2ea;border-radius:12px;overflow:hidden">
          <div style="background:#0d3338;padding:22px 28px;border-bottom:4px solid #0d9488">
            <div style="margin-bottom:14px">
              <img src="cid:credchain-logo" alt="CredChain" width="28" height="28" style="vertical-align:middle;border-radius:6px">
              <strong style="font-size:20px;color:#ffffff;vertical-align:middle;margin-left:8px">CredChain</strong>
            </div>
            <div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#99f6e4;text-transform:uppercase">ACCESS GRANTED</div>
          </div>
          <div style="padding:28px">
            <p style="margin:0 0 10px;font-size:15px;color:#475569">Hi ${escapeHtml(verifierName)},</p>
            <h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:#0f172a">Verification access granted</h1>
            <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155">
              <strong>${escapeHtml(cred.holder_name || "The credential holder")}</strong> has granted you <strong>${escapeHtml(durationHours)}-hour access</strong> to verify this credential.
            </p>
            <div style="background:#eef8f5;border:1px solid #c5e7dc;border-radius:10px;padding:18px 20px;margin-bottom:24px">
              <div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#0d6e5d;text-transform:uppercase;margin-bottom:6px">CREDENTIAL</div>
              <div style="font-size:18px;font-weight:bold;color:#0f172a;margin-bottom:4px">${escapeHtml(cred.title)}</div>
              <div style="font-size:14px;color:#475569">ID: ${escapeHtml(credentialId)} &bull; Expires in ${escapeHtml(durationHours)} hours</div>
            </div>
            <p style="margin:0 0 18px">
              <a href="${escapeHtml(verifyUrl)}" style="display:inline-block;background:#0d6e5d;color:#ffffff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Verify credential now</a>
            </p>
            <p style="margin:0;font-size:13px;color:#64748b">This time-boxed permission can be revoked by the holder at any time.</p>
          </div>
          <div style="padding:18px 28px;border-top:1px solid #e2e8f0;background:#fafbfc;font-size:12px;line-height:1.6;color:#64748b">
            <strong style="color:#334155">CredChain &middot; Credential security</strong><br>
            If you weren&#39;t expecting this email, you can ignore it. For help, contact <a href="mailto:${escapeHtml(supportEmail)}" style="color:#0d6e5d">${escapeHtml(supportEmail)}</a>.
          </div>
        </div>
      </div>`,
      attachments: [{ filename: "credchain-logo.png", content: logoBase64, encoding: "base64", contentType: "image/png", cid: "credchain-logo" }],
    });
    return reply({ sent: true });
  } catch {
    return reply({ sent: false, reason: "SMTP delivery failed." }, 502);
  }
});
