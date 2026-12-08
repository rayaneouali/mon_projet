/**
 * Couleur d'identité de chaque onglet (selon son ordre), pour les repères visuels.
 * Volontairement différente du violet (encadrement), de l'ambre (employé) et du
 * corail (urgent), pour ne jamais se confondre avec le code couleur des tâches.
 */
const TEINTES_ONGLETS = ["#3ddcab", "#5aa9ff", "#ff5fd2", "#ff8a4c", "#c4b1ff", "#e8e26a"];

export function teinteOnglet(index: number) {
  return TEINTES_ONGLETS[index % TEINTES_ONGLETS.length];
}
