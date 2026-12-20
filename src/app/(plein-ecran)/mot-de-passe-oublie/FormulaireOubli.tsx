"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Send } from "lucide-react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { Alerte } from "@/components/ui/Alerte";
import { Rotor } from "@/components/ui/Chargement";

export function FormulaireOubli() {
  const [envoi, setEnvoi] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email")).trim();
    if (!email) return;
    setEnvoi(true);
    setErreur(null);
    const { error } = await supabaseNavigateur().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/confirmer?type=recovery`,
    });
    setEnvoi(false);
    // Par sécurité, on n'indique pas si l'adresse existe ou non.
    if (error && /rate limit|seconds/i.test(error.message)) {
      setErreur(messageErreur(error));
      return;
    }
    setEnvoye(true);
  }

  if (envoye) {
    return (
      <div className="space-y-6">
        <Alerte ton="succes">
          Si un compte existe pour cette adresse, un email vient de partir. Pensez à regarder dans les indésirables.
        </Alerte>
        <Link href="/connexion" className="bouton-contour">
          <ArrowLeft className="size-4" /> Retour à la connexion
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={soumettre} className="space-y-5">
      {erreur && <Alerte ton="erreur">{erreur}</Alerte>}
      <div>
        <label htmlFor="email" className="mb-2 block text-sm text-brume">
          Adresse email
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className="champ" placeholder="prenom@entreprise.fr" />
        <p className="mt-2 text-xs leading-relaxed text-cendre">
          Vous vous connectez avec votre numéro de portable ? Demandez à votre administrateur de vous renvoyer un lien par SMS.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <button type="submit" className="bouton-principal" disabled={envoi}>
          {envoi ? <Rotor /> : <Send className="size-4" />}
          Envoyer le lien
        </button>
        <Link href="/connexion" className="inline-flex items-center gap-2 text-sm text-cendre transition hover:text-white">
          <ArrowLeft className="size-4" /> Retour
        </Link>
      </div>
    </form>
  );
}
