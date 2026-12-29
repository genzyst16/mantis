import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import {
  decodeJwtPayload,
  getAcumaticaConfig,
  sanitizeNextPath,
} from "@/lib/acumatica";
import { createAdminClient } from "@/lib/supabase/server";

const STATE_COOKIE_NAME = "acumatica_oidc_state";

interface StoredOidcState {
  state: string;
  verifier: string;
  next: string;
  embed: string;
  popup: string;
}

function buildErrorRedirect(
  appOrigin: string,
  errorCode: string,
  embed: string,
  popup: string,
  isHttps: boolean
): NextResponse {
  if (popup === "1") {
    const safeErr = encodeURIComponent(errorCode);
    const html = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Acumatica SSO Error</title></head>
  <body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;">
    <div style="text-align:center;padding:24px;max-width:420px;">
      <h2 style="margin:0 0 8px;">Sign-in Failed</h2>
      <p style="margin:0 0 16px;color:#475569;font-size:14px;">Error: ${safeErr}</p>
      <a href="/job-orders?error=${safeErr}" style="color:#059669;font-size:14px;">Return to Job Order Portal</a>
    </div>
  </body>
</html>`;
    const res = new NextResponse(html, {
      status: 400,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
    res.cookies.set(STATE_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: isHttps ? "none" : "lax",
      secure: isHttps,
      maxAge: 0,
      path: "/",
    });
    return res;
  }

  const target = new URL("/job-orders", appOrigin);
  target.searchParams.set("error", errorCode);
  if (embed === "1") target.searchParams.set("embed", "1");

  const res = NextResponse.redirect(target);
  res.cookies.set(STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: isHttps ? "none" : "lax",
    secure: isHttps,
    maxAge: 0,
    path: "/",
  });
  return res;
}

export async function GET(request: NextRequest) {
  const config = getAcumaticaConfig();
  const appOrigin = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin
  ).replace(/\/+$/, "");
  const isHttps =
    request.headers.get("x-forwarded-proto") === "https" ||
    request.nextUrl.protocol === "https:";

  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");
  const oidcError = request.nextUrl.searchParams.get("error");

  const rawCookie = request.cookies.get(STATE_COOKIE_NAME)?.value;
  let stored: StoredOidcState | null = null;
  if (rawCookie) {
    try {
      stored = JSON.parse(rawCookie) as StoredOidcState;
    } catch {
      stored = null;
    }
  }

  const embed = stored?.embed === "1" ? "1" : "0";
  const popup = stored?.popup === "1" ? "1" : "0";
  const nextPath = sanitizeNextPath(stored?.next);

  if (oidcError) {
    return buildErrorRedirect(appOrigin, oidcError, embed, popup, isHttps);
  }

  if (!config.configured) {
    return buildErrorRedirect(
      appOrigin,
      "acumatica_not_configured",
      embed,
      popup,
      isHttps
    );
  }

  if (!code || !returnedState || !stored || stored.state !== returnedState) {
    return buildErrorRedirect(
      appOrigin,
      "invalid_sso_state",
      embed,
      popup,
      isHttps
    );
  }

  const redirectUri = `${appOrigin}/api/auth/acumatica/callback`;

  // Exchange authorization code for tokens
  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: config.clientId,
    code_verifier: stored.verifier,
  });
  if (config.clientSecret) {
    tokenBody.set("client_secret", config.clientSecret);
  }

  let tokenJson: {
    access_token?: string;
    id_token?: string;
    error?: string;
  };

  try {
    const tokenRes = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenBody.toString(),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return buildErrorRedirect(
        appOrigin,
        "token_exchange_failed",
        embed,
        popup,
        isHttps
      );
    }
    tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      id_token?: string;
      error?: string;
    };
  } catch {
    return buildErrorRedirect(
      appOrigin,
      "acumatica_unreachable",
      embed,
      popup,
      isHttps
    );
  }

  // Fetch userinfo claims, falling back to ID token payload
  let claims: Record<string, unknown> = {};
  if (tokenJson.access_token) {
    try {
      const userinfoRes = await fetch(config.userinfoUrl, {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        cache: "no-store",
      });
      if (userinfoRes.ok) {
        const parsed = await userinfoRes.json();
        if (parsed && typeof parsed === "object") {
          claims = parsed as Record<string, unknown>;
        }
      }
    } catch {
      // Fallback to id_token claims below
    }
  }

  if (Object.keys(claims).length === 0 && tokenJson.id_token) {
    claims = decodeJwtPayload(tokenJson.id_token) || {};
  }

  const rawEmail =
    typeof claims.email === "string" && claims.email.trim()
      ? claims.email.trim().toLowerCase()
      : "";
  const preferredUsername =
    typeof claims.preferred_username === "string" &&
    claims.preferred_username.trim()
      ? claims.preferred_username.trim()
      : typeof claims.sub === "string" && claims.sub.trim()
      ? claims.sub.trim()
      : "";

  const email =
    rawEmail ||
    (preferredUsername
      ? `${preferredUsername.toLowerCase().replace(/[^a-z0-9._-]/g, ".")}@acumatica.local`
      : "");

  if (!email) {
    return buildErrorRedirect(
      appOrigin,
      "missing_user_identity",
      embed,
      popup,
      isHttps
    );
  }

  const givenName =
    typeof claims.given_name === "string" ? claims.given_name.trim() : "";
  const familyName =
    typeof claims.family_name === "string" ? claims.family_name.trim() : "";
  const fullName =
    (typeof claims.name === "string" && claims.name.trim()) ||
    [givenName, familyName].filter(Boolean).join(" ") ||
    preferredUsername ||
    email.split("@")[0];
  const acumaticaSub =
    typeof claims.sub === "string" ? claims.sub.trim() : undefined;

  const supabaseAdmin = createAdminClient();

  // Check if profile already exists
  const { data: existingProfile } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (!existingProfile) {
    const { data: createdUser, error: createErr } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          sso_provider: "acumatica",
          acumatica_sub: acumaticaSub,
        },
      });

    if (!createErr && createdUser?.user?.id) {
      await supabaseAdmin.from("profiles").upsert(
        {
          id: createdUser.user.id,
          email,
          full_name: fullName,
          access_level: "dashboard",
          force_password_change: false,
        },
        { onConflict: "id" }
      );
    }
    // If createErr indicates email already exists in auth.users, proceed to generateLink below.
  }

  const { data: linkData, error: linkError } =
    await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });

  const tokenHash = linkData?.properties?.hashed_token;
  if (linkError || !tokenHash) {
    return buildErrorRedirect(
      appOrigin,
      "session_link_failed",
      embed,
      popup,
      isHttps
    );
  }

  // Ensure profile row exists if user existed in auth.users without one
  if (!existingProfile && linkData?.user?.id) {
    await supabaseAdmin.from("profiles").upsert(
      {
        id: linkData.user.id,
        email,
        full_name: fullName,
        access_level: "dashboard",
        force_password_change: false,
      },
      { onConflict: "id" }
    );
  }

  // Prepare final response (popup closer or redirect)
  let response: NextResponse;
  if (popup === "1") {
    const html = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Signed In</title></head>
  <body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;">
    <div style="text-align:center;padding:24px;">
      <p style="margin:0 0 12px;font-size:15px;">Signed in with Acumatica ERP. Returning to Job Order Portal...</p>
      <a href="${nextPath}" style="color:#059669;font-size:14px;">Continue</a>
    </div>
    <script>
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage({ type: "mantis-sso-complete" }, window.location.origin);
          window.close();
        } else {
          window.location.replace(${JSON.stringify(nextPath)});
        }
      } catch (e) {
        window.location.replace(${JSON.stringify(nextPath)});
      }
    </script>
  </body>
</html>`;
    response = new NextResponse(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } else {
    const target = new URL(nextPath, appOrigin);
    if (embed === "1") target.searchParams.set("embed", "1");
    response = NextResponse.redirect(target);
  }

  // Bind Supabase SSR client to write auth cookies onto response
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, {
              ...options,
              sameSite: isHttps ? "none" : "lax",
              secure: isHttps,
            });
          });
        },
      },
    }
  );

  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });

  if (verifyError) {
    return buildErrorRedirect(
      appOrigin,
      "session_verify_failed",
      embed,
      popup,
      isHttps
    );
  }

  // Clear temporary OIDC state cookie
  response.cookies.set(STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: isHttps ? "none" : "lax",
    secure: isHttps,
    maxAge: 0,
    path: "/",
  });

  return response;
}
