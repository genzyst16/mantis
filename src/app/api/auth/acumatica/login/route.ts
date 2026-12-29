import { NextRequest, NextResponse } from "next/server";
import {
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  getAcumaticaConfig,
  sanitizeNextPath,
} from "@/lib/acumatica";

const STATE_COOKIE_NAME = "acumatica_oidc_state";

export async function GET(request: NextRequest) {
  const config = getAcumaticaConfig();
  const next = sanitizeNextPath(request.nextUrl.searchParams.get("next"));
  const embed = request.nextUrl.searchParams.get("embed") === "1" ? "1" : "0";
  const popup = request.nextUrl.searchParams.get("popup") === "1" ? "1" : "0";

  const appOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin
  ).replace(/\/+$/, "");

  if (!config.configured) {
    const target = new URL("/job-orders", appOrigin);
    target.searchParams.set("error", "acumatica_not_configured");
    if (embed === "1") target.searchParams.set("embed", "1");
    return NextResponse.redirect(target);
  }

  const state = generateState();
  const verifier = generateCodeVerifier();
  const challenge = generateCodeChallenge(verifier);
  const redirectUri = `${appOrigin}/api/auth/acumatica/callback`;

  const authorizeUrl = new URL(config.authorizeUrl);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", config.clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("scope", config.scopes);
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("code_challenge", challenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");

  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    request.nextUrl.protocol === "https:";

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(
    STATE_COOKIE_NAME,
    JSON.stringify({ state, verifier, next, embed, popup }),
    {
      httpOnly: true,
      sameSite: isHttps ? "none" : "lax",
      secure: isHttps,
      maxAge: 600,
      path: "/",
    }
  );

  return response;
}
