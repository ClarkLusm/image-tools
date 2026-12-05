import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import { normalizeReleaseSha } from "./src/app/lib/release-health";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * NEXT_PUBLIC_* values are inlined at build time, so a missing or invalid
 * value would silently ship a broken bundle. Fail the production build
 * instead, and only warn during development.
 */
const REQUIRED_PUBLIC_URL_ENV = [
  "NEXT_PUBLIC_IMAGE_TOOLS_API_URL",
  "NEXT_PUBLIC_SITE_URL",
] as const;

function findEnvProblems() {
  return REQUIRED_PUBLIC_URL_ENV.flatMap((name) => {
    const value = process.env[name]?.trim();

    if (!value) {
      return [`${name} is not set`];
    }

    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:"
        ? []
        : [`${name} must be an http(s) URL (got "${value}")`];
    } catch {
      return [`${name} must be an absolute URL (got "${value}")`];
    }
  });
}

const nextConfig: NextConfig = {
  output: "standalone",
  // Next inlines this single validated public identifier at build time. Do not
  // read a runtime env file or the current symlink to identify a running build.
  env: { OPTIMGES_BUILD_SHA: normalizeReleaseSha(process.env.GITHUB_SHA) ?? "" },
};

export default function config(phase: string): NextConfig {
  const problems = findEnvProblems();
  if (phase === PHASE_PRODUCTION_BUILD && process.env.GITHUB_ACTIONS === "true" && !normalizeReleaseSha(process.env.GITHUB_SHA)) {
    throw new Error("GitHub build requires a valid GITHUB_SHA.");
  }

  if (problems.length > 0) {
    const message = `Invalid environment:\n- ${problems.join("\n- ")}\nSee .env.example.`;

    if (phase === PHASE_PRODUCTION_BUILD) {
      throw new Error(message);
    }

    console.warn(`[image-tools] ${message}`);
  }

  return withNextIntl(nextConfig);
}
