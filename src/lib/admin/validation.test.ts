import { describe, expect, it } from "vitest";
import { developperAcces } from "./validation";

const onglets = [
  { id: "rack", parent_id: null },
  { id: "transport", parent_id: null },
  { id: "poids-lourd", parent_id: "transport" },
  { id: "poids-leger", parent_id: "transport" },
];

describe("developperAcces", () => {
  it("un accès Transport devient le même rôle sur chaque sous-onglet", () => {
    expect(developperAcces([{ ongletId: "transport", role: "responsable" }], onglets)).toEqual([
      { ongletId: "poids-lourd", role: "responsable" },
      { ongletId: "poids-leger", role: "responsable" },
    ]);
  });

  it("un choix fait sur un sous-onglet l'emporte sur celui du parent, dans n'importe quel ordre", () => {
    const attendu = [
      { ongletId: "poids-leger", role: "employe" },
      { ongletId: "poids-lourd", role: "responsable" },
    ];
    const tri = (l: { ongletId: string }[] | null) => [...(l ?? [])].sort((a, b) => a.ongletId.localeCompare(b.ongletId));
    expect(tri(developperAcces([{ ongletId: "transport", role: "responsable" }, { ongletId: "poids-leger", role: "employe" }], onglets))).toEqual(attendu);
    expect(tri(developperAcces([{ ongletId: "poids-leger", role: "employe" }, { ongletId: "transport", role: "responsable" }], onglets))).toEqual(attendu);
  });

  it("un onglet sans sous-onglet reste tel quel", () => {
    expect(developperAcces([{ ongletId: "rack", role: "employe" }], onglets)).toEqual([{ ongletId: "rack", role: "employe" }]);
  });

  it("refuse un onglet qui n'existe pas", () => {
    expect(developperAcces([{ ongletId: "inconnu", role: "employe" }], onglets)).toBeNull();
  });
});
