import { Resend } from "resend";

function getAppUrl(reqOrigin?: string): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    reqOrigin ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  fallbackText: string;
}): Promise<{ delivered: boolean; mode: "resend" | "console" }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.info(
      `\n[GOOGOL DEV MAILER]\nTo: ${params.to}\nSubject: ${params.subject}\n${params.fallbackText}\n`,
    );
    return { delivered: true, mode: "console" };
  }

  const resend = new Resend(apiKey);
  const from = process.env.MAIL_FROM || "Googol <noreply@resend.dev>";
  await resend.emails.send({
    from,
    to: params.to,
    subject: params.subject,
    html: params.html,
    text: params.fallbackText,
  });
  return { delivered: true, mode: "resend" };
}

export async function sendVerificationEmail(params: {
  to: string;
  displayName: string;
  rawToken: string;
  origin?: string;
}) {
  const url = `${getAppUrl(params.origin)}/auth/verify?token=${encodeURIComponent(params.rawToken)}`;
  return sendEmail({
    to: params.to,
    subject: "Verify your Googol account",
    fallbackText: `Hey ${params.displayName},\nVerify your Googol email (expires in 24h):\n${url}`,
    html: `
      <div style="font-family:system-ui,sans-serif;background:#060811;color:#eef2ff;padding:32px;border-radius:16px">
        <h1 style="color:#f59e0b;margin:0 0 12px">Welcome to GOOGOL 10¹⁰⁰</h1>
        <p style="color:#cbd5e1">Hey ${params.displayName}, confirm your email to verify your account for Global Leaderboards.</p>
        <a href="${url}" style="display:inline-block;margin:18px 0;padding:12px 22px;background:#f59e0b;color:#060811;font-weight:700;text-decoration:none;border-radius:10px">Verify Email</a>
        <p style="color:#64748b;font-size:12px">This link expires in 24 hours. If you didn't sign up, ignore this message.</p>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  displayName: string;
  rawToken: string;
  origin?: string;
}) {
  const url = `${getAppUrl(params.origin)}/auth/reset?token=${encodeURIComponent(params.rawToken)}`;
  return sendEmail({
    to: params.to,
    subject: "Reset your Googol password",
    fallbackText: `Hey ${params.displayName},\nReset your Googol password (expires in 1h):\n${url}`,
    html: `
      <div style="font-family:system-ui,sans-serif;background:#060811;color:#eef2ff;padding:32px;border-radius:16px">
        <h1 style="color:#22d3ee;margin:0 0 12px">Password Reset · GOOGOL</h1>
        <p style="color:#cbd5e1">Hey ${params.displayName}, click below to choose a new password. All existing sessions will be signed out.</p>
        <a href="${url}" style="display:inline-block;margin:18px 0;padding:12px 22px;background:#22d3ee;color:#060811;font-weight:700;text-decoration:none;border-radius:10px">Reset Password</a>
        <p style="color:#64748b;font-size:12px">Expires in 1 hour. If you didn't request this, your account is still safe.</p>
      </div>
    `,
  });
}
