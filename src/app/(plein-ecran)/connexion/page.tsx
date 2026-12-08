import type { Metadata } from "next";
import { Alerte } from "@/components/ui/Alerte";
import { FormulaireConnexion } from "./FormulaireConnexion";

export const metadata: Metadata = { title: "Connexion" };

const RAISONS: Record<string, { ton: "erreur" | "info" | "succes"; texte: string }> = {
  desactive: { ton: "erreur", texte: "Votre compte a été désactivé. Contactez l'administrateur si c'est une erreur." },
  "lien-invalide": { ton: "erreur", texte: "Ce lien n'est plus valable. Demandez-en un nouveau." },
  "mot-de-passe-change": { ton: "succes", texte: "Mot de passe enregistré. Vous pouvez vous connecter." },
};

export default async function PageConnexion({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raison = typeof params.raison === "string" ? RAISONS[params.raison] : undefined;
  const suite = typeof params.suite === "string" && /^\/(?!\/)/.test(params.suite) ? params.suite : "/";

  return (
    <div>
      <p className="etiquette text-safran animate-apparition">Espace équipe</p>
      <h1 className="mt-5 text-[clamp(2.75rem,6.6vw,5.6rem)] leading-[0.94] tracking-[-0.045em] titre-lumineux animate-apparition [animation-delay:80ms]">
        Votre semaine,
        <br />
        en un regard.
      </h1>
      <p className="mt-6 max-w-[440px] text-lg leading-relaxed text-brume animate-apparition [animation-delay:160ms]">
        Tournées, chantiers, livraisons : chacun voit ce qu&apos;il a à faire, l&apos;encadrement voit tout.
      </p>

      <div className="mt-10 animate-apparition [animation-delay:240ms]">
        {raison && (
          <Alerte ton={raison.ton} className="mb-6">
            {raison.texte}
          </Alerte>
        )}
        <FormulaireConnexion suite={suite} />
      </div>
    </div>
  );
}
