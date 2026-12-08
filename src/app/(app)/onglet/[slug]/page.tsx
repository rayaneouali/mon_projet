import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { chargerContexte } from "@/lib/contexte";
import { CalendrierDiffere } from "@/components/calendrier/CalendrierDiffere";
import { Legende } from "@/components/taches/Marqueurs";
import { teinteOnglet } from "@/lib/domaine/onglets";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const ctx = await chargerContexte();
  return { title: ctx.onglets.find((o) => o.slug === slug)?.nom ?? "Onglet" };
}

export default async function PageOnglet({ params }: Props) {
  const { slug } = await params;
  const ctx = await chargerContexte();
  // Les règles RLS ne renvoient que les onglets auxquels j'ai accès :
  // un onglet absent de la liste n'existe pas pour moi.
  const index = ctx.onglets.findIndex((o) => o.slug === slug);
  if (index < 0) notFound();
  const onglet = ctx.onglets[index];

  const role = ctx.moi.est_admin ? "admin" : ctx.mesRoles[onglet.id];
  const sousTitre =
    role === "admin"
      ? "Vue complète · administration"
      : role === "responsable"
        ? "Vous êtes responsable de cet onglet"
        : "Vos tâches dans cet onglet";

  return (
    <div className="animate-apparition">
      <div className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-cendre">
            <span className="size-2 rounded-full" style={{ background: teinteOnglet(onglet) }} />
            {sousTitre}
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">{onglet.nom}</h1>
        </div>
        <Legende className="md:justify-end md:pb-2" />
      </div>
      <CalendrierDiffere key={onglet.id} ongletId={onglet.id} />
    </div>
  );
}
