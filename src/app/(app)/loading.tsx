/** Affiché pendant le chargement d'une page : une fine barre lumineuse en haut de l'écran. */
export default function Chargement() {
  return (
    <div role="status" aria-label="Chargement" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden">
      <div className="barre-chargement h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-iris to-safran" />
    </div>
  );
}
