begin;

-- New links are claimed by the first verified account. Existing invitations retain their email restriction.
alter table public.team_invitations alter column email drop not null;

create or replace function public.create_coach_invite_link(p_team_id uuid, p_invite_id uuid, p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  code text := lower(btrim(p_code));
  hashed text;
  previous public.team_invitations%rowtype;
begin
  perform 1 from public.teams where id = p_team_id for update;
  if not exists (
    select 1 from public.team_memberships where team_id = p_team_id and user_id = caller and role = 'owner'
  ) then
    raise exception 'Only the team owner can invite coaches.' using errcode = '42501';
  end if;
  if p_invite_id is null or code is null or code !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid invitation request.' using errcode = '22023';
  end if;

  hashed := encode(sha256(convert_to(code, 'UTF8')), 'hex');
  select * into previous from public.team_invitations where id = p_invite_id;
  if found then
    if previous.team_id <> p_team_id or previous.email is not null or previous.token_hash <> hashed then
      raise exception 'Invitation request conflicts with an existing request.' using errcode = '22023';
    end if;
    if previous.revoked_at is not null or previous.accepted_at is not null or previous.expires_at <= now() then
      raise exception 'This invitation is no longer pending. Create a new invitation.' using errcode = '22023';
    end if;
    return previous.id;
  end if;

  if (select count(*) from public.team_invitations
      where team_id = p_team_id and accepted_at is null and revoked_at is null and expires_at > now()) >= 25 then
    raise exception 'This team already has 25 pending invitations. Revoke an invitation first.' using errcode = '22023';
  end if;
  insert into public.team_invitations(id, team_id, token_hash, invited_by)
    values (p_invite_id, p_team_id, hashed, caller);
  return p_invite_id;
end;
$$;

create or replace function public.accept_coach_invite(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  code text := lower(btrim(p_code));
  invitation public.team_invitations%rowtype;
  address text;
  confirmed timestamptz;
  caller uuid := auth.uid();
begin
  if caller is null then raise exception 'Sign in to accept an invitation.' using errcode = '42501'; end if;
  select lower(email), email_confirmed_at into address, confirmed from auth.users where id = caller;
  if confirmed is null then raise exception 'Confirm your account email before accepting an invitation.' using errcode = '42501'; end if;
  if code is null or code !~ '^[a-f0-9]{64}$' then raise exception 'This invitation is invalid or unavailable.' using errcode = '22023'; end if;
  select * into invitation from public.team_invitations where token_hash = encode(sha256(convert_to(code,'UTF8')),'hex');
  if not found then raise exception 'This invitation is invalid or unavailable.' using errcode = '22023'; end if;
  -- All membership/invitation mutations lock the team first, so revoke/remove races are serialized.
  perform 1 from public.teams where id = invitation.team_id for update;
  select * into invitation from public.team_invitations where id = invitation.id for update;
  if not found or invitation.revoked_at is not null
    or (invitation.email is not null and invitation.email is distinct from address) then
    raise exception 'This invitation is invalid or unavailable for this account.' using errcode = '42501';
  end if;
  if invitation.accepted_at is not null then
    if invitation.accepted_by = caller and exists(select 1 from public.team_memberships where team_id = invitation.team_id and user_id = caller) then return invitation.team_id; end if;
    raise exception 'This invitation has already been used.' using errcode = '22023';
  end if;
  if invitation.expires_at <= now() then raise exception 'This invitation has expired. Ask the owner for a new one.' using errcode = '22023'; end if;
  -- Opening an unclaimed link as an existing team member leaves it available for the recipient.
  if invitation.email is null and exists (
    select 1 from public.team_memberships where team_id = invitation.team_id and user_id = caller
  ) then return invitation.team_id; end if;
  insert into public.team_memberships(team_id,user_id,role) values(invitation.team_id,caller,'coach') on conflict (team_id,user_id) do nothing;
  update public.team_invitations set accepted_at = now(), accepted_by = caller where id = invitation.id;
  return invitation.team_id;
end;
$$;

revoke all on function public.create_coach_invite_link(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.create_coach_invite_link(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
