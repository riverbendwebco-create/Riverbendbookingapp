export const dynamic = "force-dynamic";

/** Lets booking links open the Android app when it is installed. */
export function GET() {
  const { ANDROID_PACKAGE_NAME: pkg, ANDROID_SHA256_CERT_FINGERPRINT: prints } = process.env;
  if (!pkg || !prints) return new Response("Not set up", { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: prints.split(",").map((p) => p.trim()) },
    },
  ]);
}
