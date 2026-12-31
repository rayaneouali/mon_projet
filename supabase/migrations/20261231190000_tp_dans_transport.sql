-- =============================================================================
-- TP DEVIENT UN SOUS-ONGLET DE TRANSPORT
-- =============================================================================
-- Avant : Rack · Transport (Poids lourd, Poids léger) · TP · Commercial
-- Après : Rack · Transport (Poids lourd, Poids léger, TP) · Commercial
--
-- La ligne « TP » est déplacée, pas recréée : ses tâches, ses rôles, ses cases et
-- son adresse (/onglet/tp) la suivent.
--
-- Personne ne gagne ni ne perd un accès : avoir un rôle dans Poids lourd ou Poids
-- léger ne donne PAS accès à TP. L'admin le donne dans Équipe.
--
-- Commercial garde son ordre (4), donc sa couleur.
-- =============================================================================

update public.onglets tp
set parent_id = transport.id,
    -- À la suite des sous-onglets déjà présents.
    ordre = (select max(e.ordre) + 1 from public.onglets e where e.parent_id = transport.id)
from public.onglets transport
where tp.slug = 'tp'
  and tp.parent_id is null
  and transport.slug = 'transport'
  and transport.parent_id is null
  and transport.entreprise_id = tp.entreprise_id
  -- Seulement si Transport est déjà découpé : le PREMIER sous-onglet d'un onglet
  -- reprend toutes ses tâches et tous ses accès, et ce ne doit jamais être TP.
  and exists (select 1 from public.onglets e where e.parent_id = transport.id);
