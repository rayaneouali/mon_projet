-- =============================================================================
-- 10. COMPTES INVITÉS PAR SMS ET CONNEXION PAR NUMÉRO
-- =============================================================================
-- L'admin peut inviter quelqu'un par son numéro de portable : le compte est
-- créé sans adresse email réelle (une adresse technique, du type
-- tel-xxxx@comptes.teamlink.invalid, qui ne contient pas le numéro), et le lien
-- de choix du mot de passe part par SMS. On se connecte ensuite avec son
-- numéro (ou son email) et son mot de passe.
-- =============================================================================

-- Un numéro = une seule personne (sinon on ne saurait pas qui se connecte).
create unique index coordonnees_telephone_unique on public.coordonnees (telephone) where telephone is not null;

-- Adresse de connexion d'un numéro (comptes actifs seulement). Utilisée par le
-- serveur au moment de la connexion ; jamais appelable depuis un navigateur.
create or replace function public.email_du_telephone(p_telephone text)
returns text
language sql stable set search_path = ''
as $$
  select p.email
  from public.coordonnees c
  join public.profils p on p.id = c.profil_id
  where c.telephone = p_telephone and p.actif;
$$;

revoke execute on function public.email_du_telephone(text) from public, anon, authenticated;
grant execute on function public.email_du_telephone(text) to service_role;
