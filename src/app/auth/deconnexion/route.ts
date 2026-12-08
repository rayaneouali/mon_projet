import { NextResponse, type NextRequest } from "next/server";
import { supabaseServeur } from "@/lib/supabase/serveur";

async function deconnecter(requete: NextRequest) {
  const supabase = await supabaseServeur();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);

  const raison = requete.nextUrl.searchParams.get("raison");
  const url = new URL("/connexion", requete.url);
  if (raison) url.searchParams.set("raison", raison);

  const reponse = NextResponse.redirect(url, { status: 303 });
  // Ceinture et bretelles : on efface aussi les cookies de session restants
  // (cas d'un compte désactivé dont le serveur refuse la déconnexion).
  for (const c of requete.cookies.getAll()) {
    if (c.name.startsWith("sb-")) reponse.cookies.delete(c.name);
  }
  return reponse;
}

export const GET = deconnecter;
export const POST = deconnecter;
