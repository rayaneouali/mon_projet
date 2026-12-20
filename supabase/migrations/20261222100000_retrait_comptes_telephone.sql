-- =============================================================================
-- 11. RETRAIT DES COMPTES INVITÉS PAR SMS ET DE LA CONNEXION PAR NUMÉRO
-- =============================================================================
-- Décision du 22/12/2026 : on invite et on se connecte uniquement par email
-- (le coût des SMS d'invitation ne vaut pas la peine). Le numéro de portable
-- ne sert plus qu'aux rappels SMS des tâches urgentes.
--
-- On annule donc la migration 20261221120000_comptes_telephone :
--  - la fonction de connexion par numéro disparaît ;
--  - deux personnes peuvent de nouveau avoir le même numéro (téléphone partagé).
-- =============================================================================

drop function if exists public.email_du_telephone(text);
drop index if exists public.coordonnees_telephone_unique;
