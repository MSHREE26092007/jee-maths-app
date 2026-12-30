-- The ensure_rls event trigger runs on table creation without client EXECUTE
-- privileges. Some projects (including local installs) omit this optional helper.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_proc
    where oid = pg_catalog.to_regprocedure('public.rls_auto_enable()')
      and prorettype = 'pg_catalog.event_trigger'::regtype
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

    if has_function_privilege('anon', 'public.rls_auto_enable()', 'execute')
       or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute') then
      raise exception 'Public API roles still have access to rls_auto_enable()';
    end if;
  end if;
end;
$$;
