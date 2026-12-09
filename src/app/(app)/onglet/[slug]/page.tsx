import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { chargerContexte } from "@/lib/contexte";
import { CalendrierDiffere } from "@/components/calendrier/CalendrierDiffere";
import { Legende } from "@/components/taches/Marqueurs";
import { ongletParent, sousOnglets, teinteOnglet } from "@/lib/domaine/onglets";
import type { Contexte, Onglet } from "@/lib/domaine/types";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sous?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const ctx = await chargerContexte();
  return { title: ctx.onglets.find((o) => o.slug === slug)?.nom ?? "Onglet" };
}

/** « Vous êtes responsable de cet onglet », « Responsable : Poids lourd · Employé : Poids léger »… */
function sousTitre(ctx: Contexte, finaux: Onglet[]) {
  if (ctx.moi.est_admin) return "Vue complète · administration";
  const roles = finaux.map((o) => ctx.mesRoles[o.id]);
  if (roles.every((r) => r === "responsable")) return "Vous êtes responsable de cet onglet";
  if (roles.every((r) => r === "employe")) return "Vos tâches dans cet onglet";
  const noms = (role: string) => finaux.filter((o) => ctx.mesRoles[o.id] === role).map((o) => o.nom).join(", ");
  return `Responsable : ${noms("responsable")} · Employé : ${noms("employe")}`;
}

export default async function PageOnglet({ params, searchParams }: Props) {
  const { slug } = await params;
  const { sous } = await searchParams;
  const ctx = await chargerContexte();
  // Les règles RLS ne renvoient que les onglets auxquels j'ai accès :
  // un onglet absent de la liste n'existe pas pour moi.
  const onglet = ctx.onglets.find((o) => o.slug === slug);
  if (!onglet) notFound();

  // Un sous-onglet s'affiche dans la vue de son onglet parent, déjà filtrée.
  const parent = ongletParent(ctx.onglets, onglet);
  if (parent) redirect(`/onglet/${parent.slug}?sous=${onglet.slug}`);

  // « Transport » : vue combinée de ses sous-onglets (ceux que je peux voir).
  const enfants = sousOnglets(ctx.onglets, onglet.id);
  const finaux = enfants.length > 0 ? enfants : [onglet];
  const sousInitial = typeof sous === "string" && enfants.some((e) => e.slug === sous) ? sous : null;

  return (
    <div className="animate-apparition">
      <div className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-cendre">
            <span className="size-2 rounded-full" style={{ background: teinteOnglet(ctx.onglets, onglet) }} />
            {sousTitre(ctx, finaux)}
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">{onglet.nom}</h1>
        </div>
        <Legende className="md:justify-end md:pb-2" />
      </div>
      <CalendrierDiffere key={onglet.id} onglets={finaux} categories={enfants.length > 0} sousInitial={sousInitial} />
    </div>
  );
}
