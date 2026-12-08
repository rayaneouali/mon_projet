"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { Alerte } from "@/components/ui/Alerte";
import { ChampMotDePasse, JaugeMotDePasse } from "@/components/ui/ChampMotDePasse";
import { Rotor } from "@/components/ui/Chargement";

export function FormulaireMotDePasse({ nomInitial, demanderNom, uid }: { nomInitial: string; demanderNom: boolean; uid: string }) {
  const router = useRouter();
  const [mdp, setMdp] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    const confirmation = String(donnees.get("confirmation"));
    const nom = String(donnees.get("nom") ?? "").trim();
    setErreur(null);

    if (mdp.length < 8) return setErreur("Le mot de passe doit contenir au moins 8 caractères.");
    if (mdp !== confirmation) return setErreur("Les deux mots de passe ne sont pas identiques.");
    if (demanderNom && !nom) return setErreur("Indiquez votre nom : il apparaîtra sur les tâches.");

    setEnvoi(true);
    const supabase = supabaseNavigateur();
    const { error } = await supabase.auth.updateUser({ password: mdp });
    if (error) {
      setEnvoi(false);
      return setErreur(messageErreur(error));
    }
    if (demanderNom && nom !== nomInitial) {
      await supabase.from("profils").update({ nom }).eq("id", uid);
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={soumettre} className="space-y-5" noValidate>
      {erreur && <Alerte ton="erreur">{erreur}</Alerte>}
      {demanderNom && (
        <div>
          <label htmlFor="nom" className="mb-2 block text-sm text-brume">
            Votre nom
          </label>
          <input id="nom" name="nom" defaultValue={nomInitial} autoComplete="name" className="champ" placeholder="Prénom Nom" maxLength={80} />
        </div>
      )}
      <div>
        <ChampMotDePasse
          libelle="Mot de passe (8 caractères minimum)"
          name="mot_de_passe"
          autoComplete="new-password"
          value={mdp}
          onChange={(e) => setMdp(e.target.value)}
        />
        <JaugeMotDePasse mdp={mdp} />
      </div>
      <ChampMotDePasse libelle="Confirmation" name="confirmation" autoComplete="new-password" />
      <div className="pt-2">
        <button type="submit" className="bouton-principal" disabled={envoi}>
          {envoi ? <Rotor /> : null}
          Valider et entrer
          {!envoi && <ArrowRight className="size-4" />}
        </button>
      </div>
    </form>
  );
}
