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
    await transport.sendMail({
      from, to: recipient,
      subject: `Credential Issued by ${String(cred.issuer_name).replace(/[\r\n]/g, " ")} — CredChain`,
      text: `Hello ${holderName},\n\n${cred.issuer_name} has issued ${cred.title} (ID: ${credentialId}) to you on CredChain.\n\nLog in to accept the credential:\n${holderUrl}\n\nRegards,\nCredChain`,
      html: `<div style="font-family:Arial,sans-serif;color:#17242a;line-height:1.5;max-width:560px;border:1px solid #d9e2ea;border-radius:10px;padding:24px;background:#fff">
        <div style="border-bottom:1px solid #d9e2ea;padding-bottom:16px;margin-bottom:22px">
          <img src="cid:credchain-logo" alt="" width="32" height="32" style="vertical-align:middle"> <strong style="font-size:22px;color:#004d40;vertical-align:middle">Cred<span style="color:#00acc1">Chain</span></strong>
        </div>
        <p>Hello ${escapeHtml(holderName)},</p>
        <p><strong>${escapeHtml(cred.issuer_name)}</strong> has issued <strong>${escapeHtml(cred.title)}</strong> (ID: ${escapeHtml(credentialId)}) to you on CredChain.</p>
        <p>Please log in to your Holder account to accept the credential:</p>
        <p style="margin:22px 0"><a href="${escapeHtml(holderUrl)}" style="display:inline-block;background:#006a6a;color:#fff;padding:12px 20px;border-radius:7px;text-decoration:none;font-weight:bold">Log in to Holder Account</a></p>
        <p style="font-size:13px">Direct link: <a href="${escapeHtml(holderUrl)}">${escapeHtml(holderUrl)}</a></p>
        <p>Regards,<br>CredChain</p></div>`,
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
