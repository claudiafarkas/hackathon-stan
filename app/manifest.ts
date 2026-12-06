import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LinkUp",
    short_name: "LinkUp",
    description: "A personal connection graph.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f4f6",
    theme_color: "#f8f4f6",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
