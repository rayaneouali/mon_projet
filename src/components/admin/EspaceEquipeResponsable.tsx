"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { Send, UserPlus, UsersRound } from "lucide-react";
import { useNotifications } from "@/components/fournisseurs/Notifications";
import { Avatar } from "@/components/ui/Avatar";
import { Rotor } from "@/components/ui/Chargement";
import { renvoyerInvitation } from "@/lib/admin/actions";
import type { EquipeResponsable } from "@/lib/admin/equipe";
import { nomAffiche, ROLES } from "@/lib/domaine/libelles";
import { nomComplet, teinteOnglet } from "@/lib/domaine/onglets";
import { PanneauInvitation } from "./PanneauInvitation";

/** L'espace Équipe d'un responsable : les personnes de ses onglets, et l'ajout d'un employé. */
export function EspaceEquipeResponsable({ equipe }: { equipe: EquipeResponsable }) {
  const { membres, onglets, sections, moiId } = equipe;
  const { notifier } = useNotifications();
  const [invitation, setInvitation] = useState(false);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [, demarrer] = useTransition();

  const renvoyer = (id: string) => {
    setEnCours(id);
    demarrer(async () => {
      const r = await renvoyerInvitation(id);
      setEnCours(null);
      notifier(r.ok ? r.message : r.erreur, r.ok ? "succes" : "erreur");
    });
  };

  return (
    <div className="animate-apparition">
      <div className="mb-8 flex flex-col gap-6 md:mb-12 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="etiquette flex items-center gap-2 text-iris-vif">
            <UsersRound className="size-3.5" />
            Responsable
          </p>
          <h1 className="titre-lumineux mt-3 text-titre-xl font-light">Équipe</h1>
          <p className="mt-3 text-brume">Les personnes de {sections.length > 1 ? "vos secteurs" : "votre secteur"}.</p>
        </div>
        <button type="button" onClick={() => setInvitation(true)} className="bouton-principal self-start md:self-auto">
          <UserPlus className="size-4" />
          Ajouter une personne
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map((s) => {
          const ici = membres.filter((m) => m.acces[s.id]);
          return (
            <section key={s.id} className="rounded-[24px] border border-white/[0.07] bg-nuit-1/80">
              <h2 className="flex items-center gap-2.5 border-b border-white/[0.06] px-5 py-4 text-[0.95rem]">
                <span className="size-2 rounded-full" style={{ background: teinteOnglet(onglets, s) }} />
                {nomComplet(onglets, s)}
                <span className="ml-auto text-sm tabular-nums text-cendre">{ici.length}</span>
              </h2>
              <ul className="divide-y divide-white/[0.04]">
                {ici.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
                    <Avatar personne={m} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.95rem]">
                        {nomAffiche(m)}
                        {m.id === moiId && <span className="text-cendre"> (vous)</span>}
                      </p>
                      <p className="truncate text-xs text-cendre">{m.email}</p>
                    </div>
                    <span className={clsx("etiquette text-[0.62rem]", m.en_attente ? "text-safran" : "text-brume")}>
                      {m.en_attente ? "Invitation en attente" : ROLES[m.acces[s.id]]}
                    </span>
                    {m.en_attente && (
                      <button
                        type="button"
                        disabled={enCours === m.id}
                        onClick={() => renvoyer(m.id)}
                        className="bouton-fantome min-h-9 px-3 text-xs"
                        title="Renvoyer l'email d'invitation"
                      >
                        {enCours === m.id ? <Rotor className="size-3.5" /> : <Send className="size-3.5" />}
                        Renvoyer
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <p className="mt-6 text-xs leading-relaxed text-cendre">
        Vous ajoutez des employés dans vos secteurs. Changer un rôle, retirer un accès ou désactiver un compte reste réservé à l&apos;administrateur.
      </p>

      {invitation && <PanneauInvitation onglets={onglets} sections={sections} fermer={() => setInvitation(false)} />}
    </div>
  );
}
