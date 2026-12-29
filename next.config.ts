import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
});

const ACUMATICA_ORIGIN = (() => {
  const defaultOrigin = "https://hhg.p4pclouderp.com";
  const raw = process.env.ACUMATICA_BASE_URL?.trim();
  if (!raw) return defaultOrigin;
  try {
    const parsedOrigin = new URL(raw).origin;
    return parsedOrigin === defaultOrigin
      ? defaultOrigin
      : `${defaultOrigin} ${parsedOrigin}`;
  } catch {
    return defaultOrigin;
  }
})();

const frameAncestorsHeader = [
  {
    key: "Content-Security-Policy",
    value: `frame-ancestors 'self' ${ACUMATICA_ORIGIN}`,
  },
];

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      { source: "/job-orders", headers: frameAncestorsHeader },
      { source: "/job-orders/:path*", headers: frameAncestorsHeader },
      { source: "/api/auth/acumatica/:path*", headers: frameAncestorsHeader },
      { source: "/login", headers: frameAncestorsHeader },
    ];
  },
};

export default withPWA(nextConfig);
