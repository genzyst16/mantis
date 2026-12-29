import crypto from "crypto";

export const DEFAULT_ACUMATICA_BASE_URL = "https://hhg.p4pclouderp.com/PRD";

export interface AcumaticaConfig {
  baseUrl: string;
  origin: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
  authorizeUrl: string;
  tokenUrl: string;
  userinfoUrl: string;
  configured: boolean;
}

export function getAcumaticaConfig(): AcumaticaConfig {
  const rawBaseUrl =
    process.env.ACUMATICA_BASE_URL?.trim() || DEFAULT_ACUMATICA_BASE_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");

  let origin = "https://hhg.p4pclouderp.com";
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    origin = "https://hhg.p4pclouderp.com";
  }

  const clientId = process.env.ACUMATICA_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.ACUMATICA_CLIENT_SECRET?.trim() || "";
  const scopes =
    process.env.ACUMATICA_SCOPES?.trim() || "openid profile email";

  return {
    baseUrl,
    origin,
    clientId,
    clientSecret,
    scopes,
    authorizeUrl: `${baseUrl}/identity/connect/authorize`,
    tokenUrl: `${baseUrl}/identity/connect/token`,
    userinfoUrl: `${baseUrl}/identity/connect/userinfo`,
    configured: Boolean(clientId),
  };
}

export function generateState(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateCodeVerifier(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generateCodeChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = Buffer.from(padded, "base64").toString("utf8");
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return "/job-orders";
  const trimmed = next.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/job-orders";
  }
  return trimmed;
}
