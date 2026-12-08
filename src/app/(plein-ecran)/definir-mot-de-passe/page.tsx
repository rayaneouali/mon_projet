import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { supabaseServeur } from "@/lib/supabase/serveur";
import { FormulaireMotDePasse } from "./FormulaireMotDePasse";

export const metadata: Metadata = { title: "Choisir un mot de passe" };

export default async function PageDefinirMotDePasse({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const supabase = await supabaseServeur();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) redirect("/connexion?raison=lien-invalide");

  const { data: profil } = await supabase.from("profils").select("nom, email").eq("id", uid).maybeSingle();
  if (!profil) redirect("/auth/deconnexion?raison=desactive");

  const bienvenue = params.bienvenue === "1";
  const prenom = profil.nom?.split(" ")[0];

  return (
    <div>
      <p className="etiquette text-safran animate-apparition">{bienvenue ? "Bienvenue" : "Nouveau mot de passe"}</p>
      <h1 className="mt-5 text-titre-xl titre-lumineux animate-apparition [animation-delay:80ms]">
        {bienvenue ? (prenom ? `Bienvenue, ${prenom}.` : "Bienvenue dans l'équipe.") : "Un nouveau départ."}
      </h1>
      <p className="mt-6 max-w-[440px] text-lg leading-relaxed text-brume animate-apparition [animation-delay:160ms]">
        {bienvenue
          ? "Dernière étape : choisissez votre mot de passe. Vous l'utiliserez avec votre email "
          : "Choisissez un nouveau mot de passe pour le compte "}
        <span className="text-white">{profil.email}</span>.
      </p>
      <div className="mt-10 animate-apparition [animation-delay:240ms]">
        <FormulaireMotDePasse nomInitial={profil.nom ?? ""} demanderNom={bienvenue || !profil.nom} uid={uid} />
      </div>
    </div>
  );
}
