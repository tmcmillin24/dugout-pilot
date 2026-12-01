begin;

-- Store only changed player records in each recoverable import backup.
create function public.import_roster_delta(p_before jsonb,p_after jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',coalesce(b->>'id',a->>'id'),'before',b,'after',a)),'[]'::jsonb)
 from jsonb_array_elements(coalesce(p_before,'[]'::jsonb)) b
 full join jsonb_array_elements(coalesce(p_after,'[]'::jsonb)) a on a->>'id'=b->>'id'
 where b is distinct from a;
$$;

create function public.undo_import_roster_delta(p_players jsonb,p_delta jsonb)
returns jsonb language sql immutable set search_path='' as $$
 with changes as (select d->>'id' id,nullif(d->'before','null') prior,nullif(d->'after','null') imported from jsonb_array_elements(p_delta) d),
 retained as (
   select n,case when changes.id is null or prior is null or imported is null then p else (
     select coalesce(jsonb_object_agg(k,v),'{}'::jsonb)
     from (
       select k,case when p->k is not distinct from imported->k then prior->k else p->k end v
       from jsonb_object_keys(p||prior||imported) k
     ) fields where v is not null
   ) end player
   from jsonb_array_elements(p_players) with ordinality as current(p,n)
   left join changes on changes.id=p->>'id'
   where not (changes.id is not null and prior is null and p is not distinct from imported)
   union all
   select null,prior from changes where imported is null and prior is not null
     and not exists(select 1 from jsonb_array_elements(p_players) p where p->>'id'=changes.id)
 )
 select coalesce(jsonb_agg(player order by n nulls last,player->>'id'),'[]'::jsonb) from retained;
$$;

create function public.remove_import_roster_ids(p_value jsonb,p_ids text[])
returns jsonb language sql immutable set search_path='' as $$
 select case jsonb_typeof(p_value)
   when 'object' then (select coalesce(jsonb_object_agg(k,v),'{}'::jsonb)
     from jsonb_each(p_value) f(k,v) where not (v#>>'{}'=any(p_ids)))
   when 'array' then (select coalesce(jsonb_agg(v order by n),'[]'::jsonb)
     from jsonb_array_elements(p_value) with ordinality f(v,n) where not (v#>>'{}'=any(p_ids)))
   else p_value end;
$$;

-- Remove live references only for players removed by this restore.
create function public.clean_reverted_import_players(p_board jsonb,p_ids text[])
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb; keys text[]; key text; result jsonb; section text; rows jsonb;
begin
 if cardinality(p_ids)=0 then return p_board; end if;
 foreach section in array array['games','defensiveLineups','practicePlans'] loop
   rows:='[]'::jsonb;
   for item in select value from jsonb_array_elements(coalesce(p_board->section,'[]'::jsonb)) loop
     keys:=case section when 'games' then array['lineup','positions','pitchingPlan']
       when 'defensiveLineups' then array['positions'] else array['attendeeIds'] end;
     foreach key in array keys loop
       if item?key then item:=jsonb_set(item,array[key],public.remove_import_roster_ids(item->key,p_ids)); end if;
     end loop;
     if section='games' then
       if item->>'lastBatterId'=any(p_ids) then item:=item-'lastBatterId'; end if;
       if item?'pitchers' then item:=jsonb_set(item,'{pitchers}',(item->'pitchers')-p_ids); end if;
       if jsonb_typeof(item->'defenseInnings')='object' then
         select coalesce(jsonb_object_agg(k,public.remove_import_roster_ids(v,p_ids)),'{}'::jsonb) into result
         from jsonb_each(item->'defenseInnings') f(k,v);
         item:=jsonb_set(item,'{defenseInnings}',result);
       end if;
     end if;
     rows:=rows||jsonb_build_array(item);
   end loop;
   p_board:=jsonb_set(p_board,array[section],rows);
 end loop;
 return p_board;
end;
$$;

revoke all on function public.import_roster_delta(jsonb,jsonb),public.undo_import_roster_delta(jsonb,jsonb),
 public.remove_import_roster_ids(jsonb,text[]),public.clean_reverted_import_players(jsonb,text[]) from public,anon,authenticated;

create or replace function public.capture_team_import()
returns trigger language plpgsql security definer set search_path='' as $$
declare previous jsonb; next_stats jsonb; filename text; count_players integer; changed_season jsonb; changed_game jsonb; change_summary text;
begin
 previous:=public.team_stats_snapshot(case when tg_op='UPDATE' then old.board else '{}'::jsonb end);
 next_stats:=public.team_stats_snapshot(new.board);
 if previous=next_stats and (current_setting('app.dugout_import_restore',true) is distinct from 'on'
    or old.board->'players' is not distinct from new.board->'players') then return new; end if;
 -- CSV imports can add a player or fill roster fields. Ordinary roster edits
 -- (including deletions that also remove stats) must survive an import restore.
 if current_setting('app.dugout_import_restore',true)='on'
    or exists (
      select 1 from jsonb_array_elements((next_stats->'seasonImports')||(next_stats->'games')) item
      where nullif(item->>'importedAt','') is not null
        and not exists (
          select 1 from jsonb_array_elements((previous->'seasonImports')||(previous->'games')) prior
          where prior->>'id'=item->>'id' and prior->>'importedAt'=item->>'importedAt'
            and coalesce(prior->>'fingerprint',prior->>'importFingerprint') is not distinct from
                coalesce(item->>'fingerprint',item->>'importFingerprint')
        )
    ) then
   previous:=previous||jsonb_build_object('rosterUndo',public.import_roster_delta(
     case when tg_op='UPDATE' then old.board->'players' else '[]'::jsonb end,new.board->'players'));
 end if;
 select s into changed_season from jsonb_array_elements(coalesce(new.board->'seasonImports','[]'::jsonb)) new_s(s) where not exists(select 1 from jsonb_array_elements(previous->'seasonImports') old_s where old_s=s) limit 1;
 if changed_season is not null then
  filename:=changed_season->>'label';change_summary:='Season '||coalesce(changed_season->>'season','')||' totals updated';
 else
  select g into changed_game from jsonb_array_elements(next_stats->'games') g where not exists(select 1 from jsonb_array_elements(previous->'games') old_g where old_g=g) limit 1;
  filename:=changed_game->>'importLabel';
  select coalesce(g->>'label','Game')||' · vs '||coalesce(g->>'opponent','opponent') into change_summary from jsonb_array_elements(new.board->'games') g where g->>'id'=changed_game->>'id';
  change_summary:=coalesce(change_summary,'Stats updated or removed')||case changed_game->>'statsContribution' when 'add' then ' · Adds to season totals' when 'included' then ' · Included in season baseline' else '' end;
 end if;
 select count(distinct player_id) into count_players from (
  select jsonb_object_keys(coalesce(s->'stats','{}'::jsonb)) player_id from jsonb_array_elements(next_stats->'seasonImports') s
  union select jsonb_object_keys(coalesce(g->'stats','{}'::jsonb)) from jsonb_array_elements(next_stats->'games') g
 ) ids;
 insert into public.team_import_history(team_id,actor_id,label,summary,player_count,previous_stats,revision) values(new.team_id,auth.uid(),coalesce(nullif(filename,''),'Stats updated'),change_summary,count_players,previous,new.revision);
 -- Retain metadata for 30 changes and recoverable snapshots for the latest 5.
 update public.team_import_history set previous_stats=null where team_id=new.team_id and id in (select id from public.team_import_history where team_id=new.team_id order by revision desc,id desc offset 5);
 delete from public.team_import_history where team_id=new.team_id and id in (select id from public.team_import_history where team_id=new.team_id order by revision desc,id desc offset 30);
 return new;
end;
$$;
create or replace function public.restore_team_import(p_team_id uuid,p_history_id uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; backup_revision integer; change jsonb; restored_players jsonb; current_board jsonb; next_board jsonb; next_revision integer; restored_games jsonb; restored_seasons jsonb; keys text[]:=array['stats','statsSeason','statsContribution','eraInnings','statColumns','importedAt','importLabel','importFingerprint'];
begin
 perform pg_advisory_xact_lock(hashtextextended(p_team_id::text,0));
 perform 1 from public.teams where id=p_team_id for update;
 if not exists(select 1 from public.team_memberships where team_id=p_team_id and user_id=auth.uid()) then raise exception 'Team membership required.' using errcode='42501'; end if;
 if not exists(select 1 from public.teams where id=p_team_id and activation_status<>'suspended' and (test_access or activation_status='active' and subscription_tier='elite')) then raise exception 'Elite access required to restore imported stats.' using errcode='42501'; end if;
 select previous_stats,revision into snapshot,backup_revision from public.team_import_history where id=p_history_id and team_id=p_team_id;
 if snapshot is null then raise exception 'That stats backup is no longer available.' using errcode='22023'; end if;
 select board into current_board from public.team_boards where team_id=p_team_id and revision=p_revision;
 if current_board is null then raise exception 'Team data changed. Reload before restoring stats.' using errcode='40001'; end if;
 restored_players:=current_board->'players';
 -- Reverse import changes from newest to oldest. Keep separate manual changes.
 for change in select previous_stats->'rosterUndo' from public.team_import_history
   where team_id=p_team_id and revision>=backup_revision and previous_stats?'rosterUndo'
   order by revision desc,id desc
 loop
   restored_players:=public.undo_import_roster_delta(restored_players,change);
 end loop;
 -- Never recreate a game deleted since the backup.
 select coalesce(jsonb_agg((g-keys)||coalesce((select s-'id' from jsonb_array_elements(snapshot->'games') s where s->>'id'=g->>'id'),'{}'::jsonb)||case when exists(select 1 from jsonb_array_elements(snapshot->'games') s where s->>'id'=g->>'id') then '{}'::jsonb else '{"stats":{},"importLabel":""}'::jsonb end order by n),'[]'::jsonb) into restored_games from jsonb_array_elements(current_board->'games') with ordinality as games(g,n);
 select coalesce(jsonb_agg(jsonb_set(g,'{stats}',public.stats_for_current_roster(g->'stats',restored_players)) order by n),'[]'::jsonb) into restored_games from jsonb_array_elements(restored_games) with ordinality games(g,n);
 select coalesce(jsonb_agg(jsonb_set(s,'{stats}',public.stats_for_current_roster(s->'stats',restored_players)) order by n),'[]'::jsonb) into restored_seasons from jsonb_array_elements(snapshot->'seasonImports') with ordinality seasons(s,n);
 next_board:=current_board||jsonb_build_object('seasonImports',restored_seasons,'games',restored_games,'players',restored_players);
 if restored_players is distinct from current_board->'players' then
   next_board:=public.clean_reverted_import_players(next_board,array(
     select p->>'id' from jsonb_array_elements(current_board->'players') p
     where not exists(select 1 from jsonb_array_elements(restored_players) restored where restored->>'id'=p->>'id')
   ));
 end if;
 if snapshot->>'statsSeason' is not null then next_board:=next_board||jsonb_build_object('statsSeason',snapshot->'statsSeason'); else next_board:=next_board-'statsSeason'; end if;
 perform set_config('app.dugout_import_restore','on',true);
 next_revision:=public.save_team_board(p_team_id,p_revision,next_board);
 perform set_config('app.dugout_import_restore','off',true);
 return jsonb_build_object('board',next_board,'revision',next_revision,'roster_restored',restored_players is distinct from (current_board->'players'));
end;
$$;
notify pgrst, 'reload schema';
commit;
