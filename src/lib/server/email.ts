import "server-only";

import nodemailer from "nodemailer";

type MailSettings = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
  baseUrl: string;
};

const REQUIRED_EMAIL_ENV_VARS = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_FROM",
  "APP_BASE_URL",
] as const;

export function hasEmailDeliverySettings() {
  return REQUIRED_EMAIL_ENV_VARS.some((name) => Boolean(process.env[name]));
}

function getMailSettings(): MailSettings {
  const missing = REQUIRED_EMAIL_ENV_VARS.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    throw new Error(`Email delivery is not configured. Set: ${missing.join(", ")}.`);
  }

  const port = Number(process.env["SMTP_PORT"]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(process.env["APP_BASE_URL"]!);
  } catch {
    throw new Error("APP_BASE_URL must be an absolute URL.");
  }
  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new Error("APP_BASE_URL must use HTTP or HTTPS.");
  }
  if (process.env.NODE_ENV === "production" && baseUrl.protocol !== "https:") {
    throw new Error("APP_BASE_URL must use HTTPS in production.");
  }

  return {
    host: process.env["SMTP_HOST"]!,
    port,
    secure: process.env["SMTP_SECURE"] === "true" || port === 465,
    user: process.env["SMTP_USER"]!,
    password: process.env["SMTP_PASSWORD"]!,
    from: process.env["SMTP_FROM"]!,
    baseUrl: baseUrl.origin,
  };
}

export function assertEmailDeliveryConfigured() {
  getMailSettings();
}

async function sendActionEmail(email: string, token: string, action: "reset" | "verify") {
  const settings = getMailSettings();
  const url = new URL("/", settings.baseUrl);
  url.searchParams.set(action === "reset" ? "reset_token" : "verify_token", token);
  const htmlUrl = url
    .toString()
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const subject =
    action === "reset" ? "Reset your Lead Market password" : "Verify your Lead Market email";
  const instruction =
    action === "reset"
      ? "Use the link below to set a new password. This link expires in 30 minutes."
      : "Use the link below to verify your email address. This link expires in 24 hours.";
  const transporter = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: { user: settings.user, pass: settings.password },
  });

  await transporter.sendMail({
    from: settings.from,
    to: email,
    subject,
    text: `${instruction}\n\n${url.toString()}\n\nIf you did not request this, you can ignore this message.`,
    html: `<p>${instruction}</p><p><a href="${htmlUrl}">Continue securely</a></p><p>If you did not request this, you can ignore this message.</p>`,
  });
}

export function sendPasswordResetEmail(email: string, token: string) {
  return sendActionEmail(email, token, "reset");
}

export function sendEmailVerification(email: string, token: string) {
  return sendActionEmail(email, token, "verify");
}
