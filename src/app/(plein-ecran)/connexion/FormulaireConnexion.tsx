"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { Alerte } from "@/components/ui/Alerte";
import { ChampMotDePasse } from "@/components/ui/ChampMotDePasse";
import { Rotor } from "@/components/ui/Chargement";

export function FormulaireConnexion({ suite }: { suite: string }) {
  const router = useRouter();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    setEnvoi(true);
    setErreur(null);
    const { error } = await supabaseNavigateur().auth.signInWithPassword({
      email: String(donnees.get("email")).trim(),
      password: String(donnees.get("mot_de_passe")),
    });
    if (error) {
      setErreur(messageErreur(error));
      setEnvoi(false);
      return;
    }
    router.replace(suite);
    router.refresh();
  }

  return (
    <form onSubmit={soumettre} className="space-y-5" noValidate>
      {erreur && <Alerte ton="erreur">{erreur}</Alerte>}

      <div>
        <label htmlFor="email" className="mb-2 block text-sm text-brume">
          Adresse email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="prenom@entreprise.fr"
          className="champ"
        />
      </div>

      <ChampMotDePasse libelle="Mot de passe" name="mot_de_passe" required autoComplete="current-password" />

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <button type="submit" className="bouton-principal" disabled={envoi}>
          {envoi ? <Rotor /> : null}
          {envoi ? "Connexion…" : "Se connecter"}
          {!envoi && <ArrowRight className="size-4" />}
        </button>
        <Link href="/mot-de-passe-oublie" className="text-sm text-cendre underline-offset-4 transition hover:text-white hover:underline">
          Mot de passe oublié ?
        </Link>
      </div>
    </form>
  );
}
