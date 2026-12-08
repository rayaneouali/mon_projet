import type { MetadataRoute } from "next";

/** Permet d'installer l'agenda sur l'écran d'accueil du téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  const nom = process.env.NEXT_PUBLIC_NOM_APPLI || "Agenda";
  return {
    name: nom,
    short_name: nom,
    description: "L'agenda partagé de l'équipe.",
    lang: "fr",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/icone-masquable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
