import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BookBox",
    short_name: "BookBox",
    description: "My reading log",
    id: "/",
    // The app opens on the library. (The id stays "/" so existing home screen installs are the same app.)
    start_url: "/library",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#111214",
    theme_color: "#111214",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    // BookBox itself, so a browser tab can ask whether it's on the home screen (navigator.getInstalledRelatedApps,
    // Chrome on Android) and not offer to add it again.
    related_applications: [{ platform: "webapp", url: "/manifest.webmanifest" }],
    shortcuts: [{ name: "Add a book", url: "/books/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }],
  };
}
