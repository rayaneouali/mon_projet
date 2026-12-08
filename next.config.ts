import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Toutes les pages dépendent de la personne connectée : rendu à la demande,
  // pas de mise en cache des données (un statut changé doit se voir tout de suite).
  poweredByHeader: false,
  // En développement, accepter aussi http://127.0.0.1:3000 (même machine).
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
