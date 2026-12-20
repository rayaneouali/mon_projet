"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { Alerte } from "@/components/ui/Alerte";
import { Rotor } from "@/components/ui/Chargement";

/**
 * Page d'arrivée des liens reçus par email (invitation, mot de passe oublié).
 * Gère les trois formats possibles de lien Supabase :
 *   ?token_hash=…&type=…   (nos modèles d'email)
 *   ?code=…                 (flux PKCE)
 *   #access_token=…         (modèles d'email par défaut)
 */
export default function PageConfirmer() {
  const router = useRouter();
  const [erreur, setErreur] = useState<string | null>(null);
  const deja = useRef(false);

  useEffect(() => {
    if (deja.current) return;
    deja.current = true;

    (async () => {
      const supabase = supabaseNavigateur();
      const params = new URLSearchParams(window.location.search);
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const type = (params.get("type") ?? fragment.get("type")) as EmailOtpType | null;
      // « bienvenue=1 » : lien d'invitation envoyé par SMS (jeton de type recovery).
      const destination =
        type === "invite" || params.get("bienvenue") === "1"
          ? "/definir-mot-de-passe?bienvenue=1"
          : type === "recovery"
            ? "/definir-mot-de-passe?reinitialisation=1"
            : "/";

      const erreurLien = params.get("error_description") ?? fragment.get("error_description");
      if (erreurLien) {
        setErreur("Ce lien n'est plus valable : il a expiré ou a déjà été utilisé.");
        return;
      }

      const tokenHash = params.get("token_hash");
      const code = params.get("code");
      const accessToken = fragment.get("access_token");
      const refreshToken = fragment.get("refresh_token");

      let echec = false;
      if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        echec = Boolean(error);
      } else if (code) {
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          echec = Boolean(error);
        }
      } else if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        echec = Boolean(error);
      } else {
        echec = true;
      }

      if (echec) {
        setErreur("Ce lien n'est plus valable : il a expiré ou a déjà été utilisé.");
        return;
      }
      router.replace(destination);
      router.refresh();
    })();
  }, [router]);

  if (erreur) {
    return (
      <div>
        <p className="etiquette text-corail">Lien expiré</p>
        <h1 className="mt-5 text-titre-xl titre-lumineux">Ce lien a fait son temps.</h1>
        <Alerte ton="erreur" className="mt-8">
          {erreur} Les invitations sont valables 24 heures, les liens de mot de passe 1 heure.
        </Alerte>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/mot-de-passe-oublie" className="bouton-principal">
            Recevoir un nouveau lien
          </Link>
          <Link href="/connexion" className="bouton-contour">
            Connexion
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div aria-live="polite">
      <p className="etiquette text-safran">Un instant</p>
      <h1 className="mt-5 text-titre-xl titre-lumineux">Vérification du lien…</h1>
      <Rotor className="mt-8 size-6 text-iris-vif" />
    </div>
  );
}
