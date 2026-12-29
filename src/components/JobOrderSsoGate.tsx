"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AlertCircle, ExternalLink, KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function getErrorMessage(code: string | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "acumatica_not_configured":
      return "Acumatica SSO is not configured yet. Set ACUMATICA_CLIENT_ID and ACUMATICA_CLIENT_SECRET in environment variables.";
    case "invalid_sso_state":
      return "SSO sign-in session expired or was invalid. Please try again.";
    case "token_exchange_failed":
      return "Could not exchange authorization code with Acumatica ERP. Verify your Client ID, Client Secret, and Redirect URI.";
    case "acumatica_unreachable":
      return "Unable to reach Acumatica ERP. Please verify the instance URL and try again.";
    case "missing_user_identity":
      return "Acumatica did not return a user email or username claim.";
    case "session_link_failed":
    case "session_verify_failed":
      return "Acumatica sign-in succeeded, but creating your Mantis session failed. Please try again.";
    default:
      return `Sign-in error: ${code}`;
  }
}

export function JobOrderSsoGate({
  embedProp,
  acumaticaBaseUrl,
  acumaticaConfigured,
  errorCode,
}: {
  embedProp: boolean;
  acumaticaBaseUrl: string;
  acumaticaConfigured: boolean;
  errorCode?: string;
}) {
  const [inIframe, setInIframe] = useState(embedProp);
  const [popupPending, setPopupPending] = useState(false);

  useEffect(() => {
    try {
      if (window.self !== window.top) {
        setInIframe(true);
      }
    } catch {
      setInIframe(true);
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.type === "mantis-sso-complete") {
        setPopupPending(false);
        window.location.reload();
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const nextParam = embedProp ? "/job-orders?embed=1" : "/job-orders";
  const loginHref = `/api/auth/acumatica/login?next=${encodeURIComponent(nextParam)}${embedProp ? "&embed=1" : ""}`;
  const popupHref = `/api/auth/acumatica/login?next=${encodeURIComponent(nextParam)}&popup=1${embedProp ? "&embed=1" : ""}`;

  const handleOpenPopup = () => {
    const width = 540;
    const height = 680;
    const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
    const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);
    const win = window.open(
      popupHref,
      "acumatica-sso",
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );
    if (win) {
      setPopupPending(true);
      const timer = window.setInterval(() => {
        if (win.closed) {
          window.clearInterval(timer);
          setPopupPending(false);
        }
      }, 600);
    }
  };

  const errorMessage = getErrorMessage(errorCode);

  return (
    <div
      className={`flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 ${
        inIframe ? "min-h-[420px]" : "min-h-screen"
      }`}
    >
      <Card className="w-full max-w-md shadow-md">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center mb-1">
            <Image
              src="/logo.png"
              alt="Mantis Logo"
              width={140}
              height={42}
              className="h-10 w-auto object-contain"
            />
          </div>
          <CardTitle className="text-xl">Job Order Request Portal</CardTitle>
          <CardDescription>
            Sign in with your Acumatica ERP account to file and track your Job
            Order Requests.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="truncate">SSO Provider: {acumaticaBaseUrl}</span>
          </div>

          {!acumaticaConfigured && !errorMessage && (
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Acumatica SSO environment variables (`ACUMATICA_CLIENT_ID`,
                `ACUMATICA_CLIENT_SECRET`) are not set yet.
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-2">
            <a href={loginHref} className="block">
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
                <KeyRound className="mr-2 h-4 w-4" />
                Sign in with Acumatica ERP
              </Button>
            </a>

            {inIframe && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleOpenPopup}
                disabled={popupPending}
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                {popupPending
                  ? "Waiting for Acumatica sign-in..."
                  : "Sign in via Popup Window"}
              </Button>
            )}
          </div>

          <div className="pt-2 border-t text-center">
            <Link
              href="/login"
              className="text-xs text-muted-foreground hover:text-emerald-600 hover:underline"
            >
              Use standard Mantis email &amp; password sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
