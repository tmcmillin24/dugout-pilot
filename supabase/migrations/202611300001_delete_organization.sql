begin;

create or replace function public.delete_organization(p_organization_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The foreign key removes only the organization links. The teams remain.
  delete from public.organizations
  where id = p_organization_id and owner_id = (select auth.uid());
  if not found then
    raise exception 'Organization unavailable or director access required.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.delete_organization(uuid) from public, anon, authenticated;
grant execute on function public.delete_organization(uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
