import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource/mrs-saint-delafield/latin-400.css";
import "./globals.css";
import { AUTEUR } from "@/components/marque/Signature";
import { SignatureConsole } from "@/components/marque/SignatureConsole";

const NOM_APPLI = process.env.NEXT_PUBLIC_NOM_APPLI || "Agenda";

export const metadata: Metadata = {
  title: { default: NOM_APPLI, template: `%s · ${NOM_APPLI}` },
  description: "Le planning partagé de l'équipe : tâches, tournées, chantiers.",
  applicationName: NOM_APPLI,
  authors: [{ name: AUTEUR }],
  creator: AUTEUR,
  appleWebApp: { capable: true, title: NOM_APPLI, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full">
      <body className="min-h-full">
        {children}
        <SignatureConsole />
      </body>
    </html>
  );
}
