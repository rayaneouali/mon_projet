/** Couleur d'identité de chaque onglet (selon son ordre), pour les repères visuels. */
const TEINTES_ONGLETS = ["#8052ff", "#ffb829", "#3ddcab", "#5aa9ff", "#ff5fd2", "#ff8a4c"];

export function teinteOnglet(index: number) {
  return TEINTES_ONGLETS[index % TEINTES_ONGLETS.length];
}
