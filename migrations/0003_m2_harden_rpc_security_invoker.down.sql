-- Rollback Migration 0003
DROP POLICY IF EXISTS "user_roles_update_manage" ON public.user_roles;
DROP POLICY IF EXISTS "user_permissions_update_manage" ON public.user_permissions;
DROP INDEX IF EXISTS public.idx_agents_asset_id;
DROP INDEX IF EXISTS public.idx_agent_credentials_agent_id;
DROP INDEX IF EXISTS public.idx_asset_identifiers_asset_id;
DROP INDEX IF EXISTS public.idx_user_roles_role_id;
DROP INDEX IF EXISTS public.idx_role_permissions_perm_id;
