import type { MetadataRoute } from "next";

/** Added to a phone's Home Screen, Rivbend opens full screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Rivbend", short_name: "Rivbend", start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [{ src: "/icon.png", sizes: "any", type: "image/png" }, { src: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  };
}
