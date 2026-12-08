import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

/**
 * Client Supabase côté serveur, au nom de la personne connectée
 * (session lue dans les cookies). Clé publique uniquement : les règles RLS
 * s'appliquent exactement comme dans le navigateur.
 */
export async function supabaseServeur() {
  const magasin = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return magasin.getAll();
        },
        setAll(aEcrire) {
          try {
            aEcrire.forEach(({ name, value, options }) => magasin.set(name, value, options));
          } catch {
            // Appelé depuis un composant serveur (lecture seule) : le proxy
            // se charge de rafraîchir la session, on peut ignorer.
          }
        },
      },
    },
  );
}
