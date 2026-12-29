import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { MetadataRoute } from "next";

/** Built once with the site, never per visit. */
export const dynamic = "force-static";

/** Android Chrome only offers a new icon to phones that already added Rivbend when its address changes. */
const icon = (file: string, sizes: string) => {
  const version = createHash("sha256").update(readFileSync(`${process.cwd()}/app/${file}`)).digest("hex").slice(0, 8);
  return { src: `/${file}?v=${version}`, sizes, type: "image/png" };
};

/** Added to a phone's Home Screen, Rivbend opens full screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Rivbend", short_name: "Rivbend", start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [icon("icon.png", "any"), icon("apple-icon.png", "180x180")],
  };
}
