import { NextResponse, type NextRequest } from "next/server";
import { getToken, type JWT } from "next-auth/jwt";
import { collectCookieNamesToExpire } from "@/lib/sessionTimeout";

export interface VerifiedAuthToken extends JWT {
  id?: string;
  role?: string;
  isPermanent?: boolean;
  permissions?: unknown;
  loginAt?: number;
}

const SESSION_COOKIE_CANDIDATES = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
  "__Secure-next-auth.session-token",
  "next-auth.session-token",
] as const;

function getAuthSecrets(): string[] {
  return [process.env.AUTH_SECRET, process.env.NEXTAUTH_SECRET].filter(
    (s): s is string => typeof s === "string" && s.length > 0
  );
}

function extractCookieNames(req: NextRequest | Request): string[] {
  if ("cookies" in req && typeof req.cookies?.getAll === "function") {
    return req.cookies.getAll().map((c) => c.name);
  }
  const cookieHeader = req.headers.get("cookie") || "";
  if (!cookieHeader) return [];
  return cookieHeader
    .split(";")
    .map((part) => part.trim().split("=")[0]?.trim() || "")
    .filter(Boolean);
}

/**
 * Decodes and verifies the NextAuth v5 session JWT (including chunked `.0`/`.1` cookies)
 * without mutating or re-issuing `Set-Cookie` headers on the response.
 */
export async function getVerifiedAuthToken(
  req: NextRequest | Request
): Promise<VerifiedAuthToken | null> {
  const secrets = getAuthSecrets();
  if (secrets.length === 0) return null;

  const secretParam = secrets.length === 1 ? secrets[0] : secrets;

  for (const cookieName of SESSION_COOKIE_CANDIDATES) {
    try {
      const token = await getToken({
        req,
        secret: secretParam,
        cookieName,
        salt: cookieName,
      });
      if (token && (token.sub || token.id || token.email)) {
        return token as VerifiedAuthToken;
      }
    } catch {
      // Ignore malformed/unreadable candidate cookie and try the next prefix
    }
  }

  return null;
}

function isSecureRequest(req: NextRequest | Request): boolean {
  const protoHeader = req.headers.get("x-forwarded-proto");
  if (protoHeader) {
    return protoHeader.split(",")[0].trim().toLowerCase() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

/**
 * Expires every Auth.js cookie (including chunked `.0`, `.1`, `__Secure-`, `__Host-`)
 * plus the `ytk_last_active` cookie with matching `secure` flags.
 */
export function expireAllAuthCookies(
  req: NextRequest | Request,
  res: NextResponse
): NextResponse {
  const isHttps = isSecureRequest(req);
  const names = collectCookieNamesToExpire(extractCookieNames(req));

  for (const name of names) {
    const needsSecure =
      name.startsWith("__Secure-") || name.startsWith("__Host-") || isHttps;
    res.cookies.set(name, "", {
      path: "/",
      maxAge: 0,
      expires: new Date(0),
      httpOnly: true,
      sameSite: "lax",
      ...(needsSecure ? { secure: true } : {}),
    });
  }

  return res;
}
