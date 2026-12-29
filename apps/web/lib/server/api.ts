import "server-only";
import { BookingError } from "@rivbend/db";
import { after } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import type { Membership, User } from "./accounts";
import { config, NotConfiguredError } from "./config";
import { AppError } from "./errors";
import { live } from "./live";
import { rateLimit } from "./rate-limit";
import type { Services } from "./services";
import { bearerToken, currentMembership, currentUser } from "./session";

/** Who may call a route. "member" is an owner or their staff. */
type Access = "public" | "user" | "member" | "owner" | "admin";
type AuthFor<A extends Access> = A extends "public"
  ? { user: User | null; member: null }
  : A extends "member" | "owner"
    ? { user: User; member: Membership }
    : { user: User; member: null };

interface Options<A extends Access, B extends z.ZodType, Q extends z.ZodType> {
  access: A;
  body?: B;
  query?: Q;
  /** Calls allowed per person (or address) in a 10-minute window. */
  limit?: number;
}
interface Context<P, B, Q> {
  s: Services;
  params: P;
  body: B;
  query: Q;
  request: NextRequest;
  later: (task: () => Promise<void>) => void;
}

const BOOKING_STATUS: Record<string, number> = { slot_taken: 409, not_allowed: 409, booking_paused: 409, deposit_required: 422, not_bookable: 422, not_found: 404 };

export function toResponse(error: unknown): Response {
  const reply = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });
  if (error instanceof AppError) return reply(error.status, error.code, error.message);
  if (error instanceof BookingError) return reply(BOOKING_STATUS[error.code] ?? 400, error.code, error.message);
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return Response.json(
      { error: { code: "invalid", message: issue?.message ?? "Please check the form.", field: issue?.path.join(".") } },
      { status: 422 },
    );
  }
  if (error instanceof NotConfiguredError) {
    console.error("Missing setting:", error.message);
    return reply(503, "not_configured", "This isn't set up yet on this server.");
  }
  console.error("Request failed:", error);
  return reply(500, "server_error", "Something went wrong on our side. Please try again.");
}

/** Stops other websites from acting with a signed-in person's cookie. */
async function assertSameOrigin(request: NextRequest): Promise<void> {
  if (request.method === "GET" || (await bearerToken())) return;
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(config.baseUrl).origin) throw new AppError(403, "This request came from another site.", "bad_origin");
  if (!origin && request.headers.get("cookie")) throw new AppError(403, "This request is missing its origin.", "bad_origin");
}

/** Render sits behind Cloudflare, which sets cf-connecting-ip itself. x-forwarded-for can start with whatever the caller sent. */
export function clientAddress(request: NextRequest): string {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

async function authorize(access: Access) {
  const user = await currentUser();
  if (access === "public") return { user, member: null };
  if (!user) throw new AppError(401, "Please sign in.", "signed_out");
  if (access === "admin" && user.role !== "super_admin") throw new AppError(404, "Not found.", "not_found");
  if (access !== "member" && access !== "owner") return { user, member: null };
  const member = await currentMembership();
  if (!member) throw new AppError(403, "You don't have a business yet.", "no_business");
  if (access === "owner" && member.role !== "owner") throw new AppError(403, "Only the owner can do that.", "owner_only");
  return { user, member };
}

const nothing = z.undefined();

/** Every API route goes through here: sign-in, permissions, input checks, limits and errors. */
export function api<P, A extends Access, B extends z.ZodType = typeof nothing, Q extends z.ZodType = typeof nothing>(
  options: Options<A, B, Q>,
  run: (ctx: Context<P, z.output<B>, z.output<Q>> & AuthFor<A>) => Promise<unknown>,
) {
  return async (request: NextRequest, { params }: { params: Promise<P> }): Promise<Response> => {
    try {
      await assertSameOrigin(request);
      const auth = (await authorize(options.access)) as AuthFor<A>;
      if (options.limit) {
        rateLimit(`${request.method} ${request.nextUrl.pathname} ${auth.user?.id ?? clientAddress(request)}`, options.limit, 600);
      }
      const body = options.body
        ? options.body.parse(await request.json().catch(() => { throw new AppError(400, "The request was not valid JSON."); }))
        : undefined;
      const query = options.query ? options.query.parse(Object.fromEntries(request.nextUrl.searchParams)) : undefined;
      const result = await run({
        s: live(),
        params: await params,
        body: body as z.output<B>,
        query: query as z.output<Q>,
        request,
        later: (task) => after(() => task().catch((e) => console.error("Background task failed:", e))),
        ...auth,
      });
      return result instanceof Response ? result : Response.json(result ?? { ok: true });
    } catch (error) {
      return toResponse(error);
    }
  };
}
