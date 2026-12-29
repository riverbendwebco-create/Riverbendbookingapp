export const dynamic = "force-dynamic";

/** Lets booking links open the iPhone app when it is installed. */
export function GET() {
  const { APPLE_TEAM_ID: team, APPLE_BUNDLE_ID: bundle } = process.env;
  if (!team || !bundle) return new Response("Not set up", { status: 404 });
  return Response.json({
    applinks: { details: [{ appIDs: [`${team}.${bundle}`], components: [{ "/": "/book/*" }] }] },
    webcredentials: { apps: [`${team}.${bundle}`] },
  });
}
