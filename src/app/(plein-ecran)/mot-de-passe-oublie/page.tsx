import type { Metadata } from "next";
import { FormulaireOubli } from "./FormulaireOubli";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function PageMotDePasseOublie() {
  return (
    <div>
      <p className="etiquette text-safran animate-apparition">Mot de passe oublié</p>
      <h1 className="mt-5 text-titre-xl titre-lumineux animate-apparition [animation-delay:80ms]">Pas de panique.</h1>
      <p className="mt-6 max-w-[440px] text-lg leading-relaxed text-brume animate-apparition [animation-delay:160ms]">
        Indiquez votre adresse email : vous recevrez un lien pour choisir un nouveau mot de passe.
      </p>
      <div className="mt-10 animate-apparition [animation-delay:240ms]">
        <FormulaireOubli />
      </div>
    </div>
  );
}
