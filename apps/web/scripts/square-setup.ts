/** Creates the $25/month plan in Rivbend's Square Sandbox account. Run once. */
import { assertNotProduction, loadLocalEnv, requireEnv } from "@rivbend/db";
import { SquareClient, SquareEnvironment } from "square";

loadLocalEnv();
assertNotProduction();
const client = new SquareClient({ token: requireEnv("SQUARE_ACCESS_TOKEN"), environment: SquareEnvironment.Sandbox });
const result = await client.catalog.batchUpsert({
  idempotencyKey: "rivbend-plan-25-monthly-v1",
  batches: [
    {
      objects: [
        { type: "SUBSCRIPTION_PLAN", id: "#plan", subscriptionPlanData: { name: "Rivbend" } },
        {
          type: "SUBSCRIPTION_PLAN_VARIATION",
          id: "#monthly",
          subscriptionPlanVariationData: {
            name: "Rivbend monthly",
            subscriptionPlanId: "#plan",
            phases: [{ cadence: "MONTHLY", ordinal: BigInt(0), pricing: { type: "STATIC", priceMoney: { amount: BigInt(2500), currency: "USD" } } }],
          },
        },
      ],
    },
  ],
});
const id = result.idMappings?.find((m) => m.clientObjectId === "#monthly")?.objectId;
if (!id) throw new Error("Square did not return the plan ID.");
console.log(`Add this line to .env.local:\n\nSQUARE_SUBSCRIPTION_PLAN_VARIATION_ID=${id}`);
