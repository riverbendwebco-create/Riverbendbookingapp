import { api } from "@/lib/server/api";
import { cancelSubscription, replaceCard, subscribe, syncSubscription } from "@/lib/server/billing";
import { z } from "zod";

const card = z.object({ sourceId: z.string().min(1).max(500), attemptId: z.uuid() });

export const GET = api({ access: "owner" }, async ({ s, member }) => syncSubscription(s, member.tenantId));
export const POST = api({ access: "owner", body: card, limit: 15 }, async ({ s, member, body }) => syncResult(await subscribe(s, member.tenantId, body)));
export const PUT = api({ access: "owner", body: card, limit: 15 }, async ({ s, member, body }) => syncResult(await replaceCard(s, member.tenantId, body)));
export const DELETE = api({ access: "owner", limit: 15 }, async ({ s, member }) => syncResult(await cancelSubscription(s, member.tenantId)));

const syncResult = ({ status }: { status: string }) => ({ status });
