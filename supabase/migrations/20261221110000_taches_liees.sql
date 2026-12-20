-- =============================================================================
-- 9. UNE TÂCHE SUR PLUSIEURS JOURS ET PLUSIEURS SECTEURS
-- =============================================================================
-- À la création, une tâche peut être posée sur plusieurs jours et dans
-- plusieurs onglets : la base reçoit alors une « occurrence » par jour et par
-- onglet, reliées par le même groupe_id. Chaque occurrence garde son statut
-- et sa personne assignée (l'équipe du lundi n'est pas forcément celle du
-- mercredi, ni le chauffeur celui de l'équipe Rack), et suit exactement les
-- règles d'accès de son onglet.
-- =============================================================================

alter table public.taches add column groupe_id uuid;

comment on column public.taches.groupe_id is 'Occurrences d''une même tâche posée sur plusieurs jours ou plusieurs onglets (même valeur). Fixé à la création.';

create index taches_groupe_idx on public.taches (groupe_id) where groupe_id is not null;

-- Choisi à la création seulement : pas de droit de modification
-- (une occurrence ne peut pas être rattachée après coup à un autre groupe).
grant insert (groupe_id) on public.taches to authenticated;
