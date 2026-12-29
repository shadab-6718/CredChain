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

  let body: { email?: string; fullName?: string; role?: string; redirectTo?: string };
  try {
    body = await req.json();
  } catch {
    return reply({ sent: false, reason: "Invalid JSON payload." }, 400);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return reply({ sent: false, reason: "Valid email is required." }, 400);
  }

  const host = Deno.env.get("SMTP_HOST");
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPass = Deno.env.get("SMTP_PASS");
  const from = Deno.env.get("SMTP_FROM") || smtpUser;
  const clientUrl = Deno.env.get("CLIENT_URL")?.replace(/\/$/, "");
  if (!host || !smtpUser || !smtpPass || !from || !clientUrl) {
    return reply({ sent: false, reason: "SMTP or CLIENT_URL is not configured." }, 503);
  }

  const rolePath = body.role === "issuer" || body.role === "verifier" || body.role === "holder"
    ? body.role
    : "holder";
  const fallbackRedirect = `${clientUrl}/auth/${rolePath}`;
  const redirectTo = typeof body.redirectTo === "string" && body.redirectTo.startsWith("http")
    ? body.redirectTo
    : fallbackRedirect;

  let confirmUrl = redirectTo;
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: linkData } = await db.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: { redirectTo },
    });
    if (linkData?.properties?.action_link) {
      confirmUrl = linkData.properties.action_link;
    }
  } catch {
    // Use fallback login URL if link generation is unavailable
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

  try {
    await transport.sendMail({
      from,
      to: email,
      subject: "Welcome to CredChain — Confirm your email address",
      text: `Welcome to CredChain\n\nYou're one step away from activating your account (${email}). Confirm your email address to finish signing up:\n${confirmUrl}\n\nAfter confirmation, return to CredChain to sign in.\n\nCredChain · Account security\nIf you didn't create an account, you can safely ignore this email.`,
      html: `<div style="margin:0;padding:24px 12px;background:#eef5f3;font-family:Arial,Helvetica,sans-serif;color:#17242a">
        <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #cce3dc;border-radius:12px;overflow:hidden">
          <div style="background:#0d3338;padding:22px 28px;border-bottom:4px solid #0d9488">
            <div style="margin-bottom:14px">
              <img src="cid:credchain-logo" alt="CredChain" width="28" height="28" style="vertical-align:middle;border-radius:6px">
              <strong style="font-size:20px;color:#ffffff;vertical-align:middle;margin-left:8px">CredChain</strong>
            </div>
            <div style="font-size:11px;letter-spacing:2px;font-weight:bold;color:#99f6e4;text-transform:uppercase">ACCOUNT ACTIVATION</div>
          </div>
          <div style="padding:28px">
            <h1 style="margin:0 0 14px;font-size:26px;line-height:1.25;color:#0f172a">Welcome to CredChain</h1>
            <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#334155">
              You&#39;re one step away from activating your account. Confirm your email address to finish signing up.
            </p>
            <div style="background:#eef8f5;border:1px solid #c5e7dc;border-radius:10px;padding:18px 20px;margin-bottom:24px">
              <div style="font-size:11px;letter-spacing:1.4px;font-weight:bold;color:#0d6e5d;text-transform:uppercase;margin-bottom:6px">EMAIL TO CONFIRM</div>
              <div style="font-size:16px;font-weight:bold;color:#0f172a;word-break:break-all">${escapeHtml(email)}</div>
            </div>
            <p style="margin:0 0 18px">
              <a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#0d6e5d;color:#ffffff;padding:13px 24px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Confirm email address</a>
            </p>
            <p style="margin:0;font-size:13px;color:#64748b">After confirmation, return to CredChain to sign in.</p>
          </div>
          <div style="padding:18px 28px;border-top:1px solid #e2e8f0;background:#fafbfc;font-size:12px;line-height:1.6;color:#64748b">
            <strong style="color:#334155">CredChain &middot; Account security</strong><br>
            If you didn&#39;t create an account, you can safely ignore this email.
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
