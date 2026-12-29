import { NextResponse, type NextRequest } from "next/server";

/** Pages a business may show inside its own website. */
const EMBEDDABLE = /^\/(book|pay)\//;
/** Pages with Square's card form, which runs from Square's servers. */
const CARD_FORM = /^\/(pay\/|dashboard\/billing)/;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const card = CARD_FORM.test(pathname);
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'${card ? " https://*.squarecdn.com" : ""}`,
    "img-src 'self' data: https:",
    `font-src 'self'${card ? " https://*.squarecdn.com https://d1g145x70srn7h.cloudfront.net" : ""}`,
    `connect-src 'self'${card ? " https://*.squarecdn.com https://*.squareupsandbox.com https://*.ingest.sentry.io" : ""}`,
    // A bank's own approval page can appear in a frame during payment.
    `frame-src ${card ? "https:" : "'self'"}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    `frame-ancestors ${EMBEDDABLE.test(pathname) ? "*" : "'none'"}`,
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("content-security-policy", csp);
  headers.set("x-nonce", nonce);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [{ source: "/((?!api/|_next/static|_next/image|favicon.ico|embed.js|.well-known/).*)" }],
};
