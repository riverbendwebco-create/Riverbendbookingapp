import { cookies } from "next/headers";
import { api } from "@/lib/server/api";
import { config } from "@/lib/server/config";
import { connectSquare } from "@/lib/server/payments";
import { verify } from "@/lib/server/signed";
import { z } from "zod";

const query = z.object({ code: z.string().max(1000).optional(), state: z.string().max(3000).optional() });

export const GET = api({ access: "owner", query }, async ({ s, user, member, query }) => {
  const back = (result: string) => new Response(null, { status: 303, headers: { Location: `${config.baseUrl}/dashboard/payments?square=${result}` } });
  const jar = await cookies();
  const nonce = jar.get("rivbend_square")?.value;
  jar.set("rivbend_square", "", { path: "/api/square/oauth", maxAge: 0 });
  const state = query.state ? await verify<{ sub: string; tenantId: string; nonce: string }>("square-oauth", query.state) : null;
  // The same person, business and browser that started this must finish it.
  if (!state || !nonce || state.nonce !== nonce || state.sub !== user.id || state.tenantId !== member.tenantId) return back("expired");
  if (!query.code) return back("declined");
  try {
    await connectSquare(s, member.tenantId, query.code);
    return back("connected");
  } catch (error) {
    console.error("Connecting Square failed:", error);
    return back("failed");
  }
});
