import { clsx } from "clsx";
import { initiales, nomAffiche } from "@/lib/domaine/libelles";

const TEINTES = ["#8052ff", "#15846e", "#c2410c", "#2563eb", "#be185d", "#7c3aed", "#0e7490", "#a16207"];

function teinte(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return TEINTES[h % TEINTES.length];
}

export function Avatar({
  personne,
  taille = "md",
  className,
}: {
  personne: { id: string; nom: string | null; email: string } | null | undefined;
  taille?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { xs: "size-5 text-[9px]", sm: "size-7 text-[11px]", md: "size-9 text-xs", lg: "size-12 text-sm" }[taille];
  if (!personne) {
    return (
      <span
        title="Non assignée"
        className={clsx("inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-white/20 text-cendre", dims, className)}
      >
        ?
      </span>
    );
  }
  const c = teinte(personne.id);
  return (
    <span
      title={nomAffiche(personne)}
      className={clsx("inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-wide text-white", dims, className)}
      style={{ background: `linear-gradient(140deg, ${c}, color-mix(in oklab, ${c} 55%, #000))` }}
    >
      {initiales(personne)}
    </span>
  );
}
