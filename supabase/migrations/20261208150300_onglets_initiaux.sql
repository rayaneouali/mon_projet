-- =============================================================================
-- 4. DONNÉES DE DÉPART : les onglets de la V1 + temps réel
-- =============================================================================
-- Pour ajouter un onglet plus tard, créer une NOUVELLE migration avec une seule
-- ligne (voir le README), par exemple :
--   insert into public.onglets (slug, nom, ordre) values ('location', 'Location', 3);
-- =============================================================================

insert into public.onglets (slug, nom, ordre) values
  ('rayonnage', 'Rayonnage', 1),
  ('transport', 'Transport', 2)
on conflict (slug) do nothing;

-- Temps réel : le calendrier se met à jour tout seul quand une tâche change.
-- (Les règles RLS s'appliquent aussi au temps réel.)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.taches;
  end if;
end;
$$;
