import { onboardingSchema } from "@rivbend/shared";
import { api } from "@/lib/server/api";
import { createBusiness } from "@/lib/server/businesses";

export const POST = api({ access: "user", body: onboardingSchema, limit: 20 }, async ({ s, user, body }) => {
  await createBusiness(s.db, user, body);
  return { slug: body.business.slug };
});
