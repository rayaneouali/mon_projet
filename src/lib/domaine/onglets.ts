/**
 * Couleur d'identité de chaque onglet (selon son ordre), pour les repères visuels.
 * Volontairement différente du violet (encadrement), de l'ambre (employé) et du
 * corail (urgent), pour ne jamais se confondre avec le code couleur des tâches.
 */
const TEINTES_ONGLETS = ["#3ddcab", "#5aa9ff", "#ff5fd2", "#ff8a4c", "#c4b1ff", "#e8e26a"];

/**
 * La couleur dépend de l'ordre FIXE de l'onglet (colonne « ordre » en base), pas
 * de sa position dans la liste de la personne : Transport a donc la même couleur
 * pour l'admin (qui voit tous les onglets) et pour un employé (qui n'en voit qu'un).
 */
export function teinteOnglet(onglet: { ordre: number } | null | undefined) {
  if (!onglet) return undefined;
  const n = TEINTES_ONGLETS.length;
  return TEINTES_ONGLETS[(((onglet.ordre - 1) % n) + n) % n];
}
