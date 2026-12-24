import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AI Council",
    short_name: "AI Council",
    description: "Your personal board of experts, simulated by AI.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#06191b",
    theme_color: "#06191b",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New meeting", url: "/new" },
      { name: "History", url: "/history" },
    ],
  };
}
