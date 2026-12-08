"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseNavigateur } from "@/lib/supabase/navigateur";
import { messageErreur } from "@/lib/domaine/erreurs";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Alerte } from "@/components/ui/Alerte";
import { ChampMotDePasse, JaugeMotDePasse } from "@/components/ui/ChampMotDePasse";
import { Rotor } from "@/components/ui/Chargement";

export function FormulairesProfil({ nomInitial, email, uid }: { nomInitial: string; email: string; uid: string }) {
  const router = useRouter();
  const { notifier } = useNotifications();
  const [nom, setNom] = useState(nomInitial);
  const [envoiNom, setEnvoiNom] = useState(false);
  const [mdp, setMdp] = useState("");
  const [envoiMdp, setEnvoiMdp] = useState(false);
  const [erreurMdp, setErreurMdp] = useState<string | null>(null);

  async function enregistrerNom(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim()) return;
    setEnvoiNom(true);
    const { error } = await supabaseNavigateur().from("profils").update({ nom: nom.trim() }).eq("id", uid);
    setEnvoiNom(false);
    if (error) return notifier(messageErreur(error), "erreur");
    notifier("Nom enregistré");
    router.refresh();
  }

  async function changerMdp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulaire = e.currentTarget;
    const confirmation = String(new FormData(formulaire).get("confirmation"));
    setErreurMdp(null);
    if (mdp.length < 8) return setErreurMdp("Le mot de passe doit contenir au moins 8 caractères.");
    if (mdp !== confirmation) return setErreurMdp("Les deux mots de passe ne sont pas identiques.");
    setEnvoiMdp(true);
    const { error } = await supabaseNavigateur().auth.updateUser({ password: mdp });
    setEnvoiMdp(false);
    if (error) return setErreurMdp(messageErreur(error));
    setMdp("");
    formulaire.reset();
    notifier("Mot de passe modifié");
  }

  return (
    <div className="space-y-6 animate-apparition [animation-delay:200ms]">
      <form onSubmit={enregistrerNom} className="surface space-y-5 p-6 md:p-8">
        <h2 className="text-titre-s">Identité</h2>
        <div>
          <label htmlFor="nom" className="mb-2 block text-sm text-brume">
            Nom affiché
          </label>
          <input id="nom" value={nom} onChange={(e) => setNom(e.target.value)} className="champ" maxLength={80} autoComplete="name" />
        </div>
        <div>
          <p className="mb-2 text-sm text-brume">Email</p>
          <p className="champ flex items-center text-cendre">{email}</p>
        </div>
        <button type="submit" className="bouton-contour" disabled={envoiNom || nom.trim() === nomInitial}>
          {envoiNom && <Rotor />} Enregistrer le nom
        </button>
      </form>

      <form onSubmit={changerMdp} className="surface space-y-5 p-6 md:p-8" noValidate>
        <h2 className="text-titre-s">Mot de passe</h2>
        {erreurMdp && <Alerte ton="erreur">{erreurMdp}</Alerte>}
        <div>
          <ChampMotDePasse libelle="Nouveau mot de passe" autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} />
          <JaugeMotDePasse mdp={mdp} />
        </div>
        <ChampMotDePasse libelle="Confirmation" name="confirmation" autoComplete="new-password" />
        <button type="submit" className="bouton-contour" disabled={envoiMdp || !mdp}>
          {envoiMdp && <Rotor />} Changer le mot de passe
        </button>
      </form>
    </div>
  );
}
