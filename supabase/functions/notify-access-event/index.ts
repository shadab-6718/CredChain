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

    try {
      await transport.sendMail({
        from,
        to: holderEmail,
        subject: `Verification Access Requested by ${verifierName.replace(/[\r\n]/g, " ")} — CredChain`,
        text: `Hello ${holderName},\n\n${verifierName}${verifierEmail ? ` (${verifierEmail})` : ""} is requesting ${durationHours}-hour access to verify your credential "${cred.title}" (ID: ${credentialId}).\nPurpose: ${purpose}\n\nReview and grant access here:\n${reviewUrl}\n\nRegards,\nCredChain`,
        html: `<div style="font-family:Arial,sans-serif;color:#17242a;line-height:1.5;max-width:560px;border:1px solid #d9e2ea;border-radius:10px;padding:24px;background:#fff">
          <div style="border-bottom:1px solid #d9e2ea;padding-bottom:16px;margin-bottom:22px">
            <img src="cid:credchain-logo" alt="" width="32" height="32" style="vertical-align:middle"> <strong style="font-size:22px;color:#004d40;vertical-align:middle">Cred<span style="color:#00acc1">Chain</span></strong>
          </div>
          <p>Hello ${escapeHtml(holderName)},</p>
          <p><strong>${escapeHtml(verifierName)}</strong>${verifierEmail ? ` (${escapeHtml(verifierEmail)})` : ""} has requested <strong>${escapeHtml(durationHours)}-hour access</strong> to verify your credential:</p>
          <p style="background:#f5f8fa;border:1px solid #d9e2ea;border-radius:6px;padding:12px">
            <strong>${escapeHtml(cred.title)}</strong><br>
            <span style="font-size:13px;color:#4f6470">ID: ${escapeHtml(credentialId)} &bull; Purpose: ${escapeHtml(purpose)}</span>
          </p>
          <p style="margin:22px 0"><a href="${escapeHtml(reviewUrl)}" style="display:inline-block;background:#006a6a;color:#fff;padding:12px 20px;border-radius:7px;text-decoration:none;font-weight:bold">Review &amp; Grant Access</a></p>
          <p style="font-size:13px">Direct link: <a href="${escapeHtml(reviewUrl)}">${escapeHtml(reviewUrl)}</a></p>
          <p>Regards,<br>CredChain</p></div>`,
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
  try {
    await transport.sendMail({
      from,
      to: verifierEmail,
      subject: `Access Granted to Verify ${String(cred.title).replace(/[\r\n]/g, " ")} — CredChain`,
      text: `Hello ${verifierName},\n\n${cred.holder_name || "The credential holder"} has granted you ${durationHours}-hour access to verify "${cred.title}" (ID: ${credentialId}).\n\nVerify the credential here:\n${verifyUrl}\n\nRegards,\nCredChain`,
      html: `<div style="font-family:Arial,sans-serif;color:#17242a;line-height:1.5;max-width:560px;border:1px solid #d9e2ea;border-radius:10px;padding:24px;background:#fff">
        <div style="border-bottom:1px solid #d9e2ea;padding-bottom:16px;margin-bottom:22px">
          <img src="cid:credchain-logo" alt="" width="32" height="32" style="vertical-align:middle"> <strong style="font-size:22px;color:#004d40;vertical-align:middle">Cred<span style="color:#00acc1">Chain</span></strong>
        </div>
        <p>Hello ${escapeHtml(verifierName)},</p>
        <p><strong>${escapeHtml(cred.holder_name || "The credential holder")}</strong> has granted you <strong>${escapeHtml(durationHours)}-hour access</strong> to verify:</p>
        <p style="background:#f5f8fa;border:1px solid #d9e2ea;border-radius:6px;padding:12px">
          <strong>${escapeHtml(cred.title)}</strong><br>
          <span style="font-size:13px;color:#4f6470">ID: ${escapeHtml(credentialId)}</span>
        </p>
        <p style="margin:22px 0"><a href="${escapeHtml(verifyUrl)}" style="display:inline-block;background:#006a6a;color:#fff;padding:12px 20px;border-radius:7px;text-decoration:none;font-weight:bold">Verify Credential Now</a></p>
        <p style="font-size:13px">Direct link: <a href="${escapeHtml(verifyUrl)}">${escapeHtml(verifyUrl)}</a></p>
        <p>Regards,<br>CredChain</p></div>`,
      attachments: [{ filename: "credchain-logo.png", content: logoBase64, encoding: "base64", contentType: "image/png", cid: "credchain-logo" }],
    });
    return reply({ sent: true });
  } catch {
    return reply({ sent: false, reason: "SMTP delivery failed." }, 502);
  }
});
