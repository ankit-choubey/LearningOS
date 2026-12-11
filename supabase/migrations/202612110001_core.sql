-- LearningOS 0.1: transactional operations, optimistic concurrency, per-user isolation.
begin;

create table public.profiles (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  name text not null check (length(name) between 1 and 500), timezone text not null,
 daily_minutes integer[] not null check (array_length(daily_minutes,1)=7 and 0 <= all(daily_minutes) and 720 >= all(daily_minutes)),
 reserve_percent numeric not null check (reserve_percent between 0 and 80), day_start text not null check(day_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'), day_end text not null check(day_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and day_end>day_start),
 revision_offsets integer[] not null check(cardinality(revision_offsets) between 1 and 20 and 0 < all(revision_offsets)), active_difficulties text[] not null check(cardinality(active_difficulties)>0 and active_difficulties <@ array['easy','medium','hard']), check(id=user_id)
);
alter table public.profiles enable row level security;
create policy own_read on public.profiles for select to authenticated using (auth.uid()=user_id);
grant select on public.profiles to authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;
create index profiles_owner_idx on public.profiles(user_id);

create table public.goals (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  title text not null check(length(title) between 1 and 500), description text not null default '', domain text not null check(domain in ('dsa','development','core_cs','additional')),
 status text not null check(status in ('proposed','active','paused','completed','archived')), priority integer not null check(priority between 1 and 5), deadline date,
 estimated_minutes integer not null check(estimated_minutes>=0), success_criteria text not null default '', parent_id uuid,
 foreign key(user_id,parent_id) references public.goals(user_id,id) deferrable initially deferred, check(parent_id is distinct from id)
);
alter table public.goals enable row level security;
create policy own_read on public.goals for select to authenticated using (auth.uid()=user_id);
grant select on public.goals to authenticated;
revoke insert, update, delete on public.goals from anon, authenticated;
create index goals_owner_idx on public.goals(user_id);

create table public.problems (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  canonical_key text not null, title text not null check(length(title) between 1 and 500), url text not null check(url ~ '^https?://'),
 difficulty text not null check(difficulty in ('easy','medium','hard')), topic text not null, patterns text[] not null default '{}', sources text[] not null default '{}', representative boolean not null default false,
 unique(user_id,canonical_key)
);
alter table public.problems enable row level security;
create policy own_read on public.problems for select to authenticated using (auth.uid()=user_id);
grant select on public.problems to authenticated;
revoke insert, update, delete on public.problems from anon, authenticated;
create index problems_owner_idx on public.problems(user_id);

create table public.tasks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  title text not null check(length(title) between 1 and 500), domain text not null check(domain in ('dsa','development','core_cs','additional')), goal_id uuid, problem_id uuid,
 status text not null check(status in ('ready','in_progress','completed','blocked','deferred','cancelled')),
 estimated_minutes integer not null check(estimated_minutes between 1 and 1440), minimum_minutes integer not null check(minimum_minutes between 1 and estimated_minutes), interruptible boolean not null,
 priority integer not null check(priority between 1 and 5), deadline date, dependency_ids uuid[] not null default '{}', completion_criteria text not null default '', review_key text, unique(user_id,review_key),
 foreign key(user_id,goal_id) references public.goals(user_id,id) deferrable initially deferred,
 foreign key(user_id,problem_id) references public.problems(user_id,id) deferrable initially deferred, check(not(id=any(dependency_ids)))
);
alter table public.tasks enable row level security;
create policy own_read on public.tasks for select to authenticated using (auth.uid()=user_id);
grant select on public.tasks to authenticated;
revoke insert, update, delete on public.tasks from anon, authenticated;
create index tasks_owner_idx on public.tasks(user_id);

create table public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  task_id uuid not null, status text not null check(status in ('running','paused','completed','abandoned')), started_at timestamptz not null, resumed_at timestamptz,
 active_seconds integer not null check(active_seconds between 0 and 86400), completed_at timestamptz,
 foreign key(user_id,task_id) references public.tasks(user_id,id) deferrable initially deferred,
 check((status='running')=(resumed_at is not null)), check((status in ('completed','abandoned'))=(completed_at is not null)), check(completed_at is null or completed_at>=started_at)
);
alter table public.sessions enable row level security;
create policy own_read on public.sessions for select to authenticated using (auth.uid()=user_id);
grant select on public.sessions to authenticated;
revoke insert, update, delete on public.sessions from anon, authenticated;
create index sessions_owner_idx on public.sessions(user_id);

create table public.attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  problem_id uuid not null, session_id uuid, attempt_type text not null check(attempt_type in ('initial','practice','revision','variation','assessment')),
 assistance integer not null check(assistance between 0 and 5), outcome text not null check(outcome in ('correct','partial','incorrect','abandoned')),
 duration_seconds integer not null check(duration_seconds between 0 and 86400), mistake text not null default '', insight text not null default '', time_complexity text not null default '', space_complexity text not null default '',
 verification text not null check(verification in ('self_reported','judge_verified','reviewer_verified')), attempted_at timestamptz not null, scheduled_review_date date,
 foreign key(user_id,problem_id) references public.problems(user_id,id) deferrable initially deferred,
 foreign key(user_id,session_id) references public.sessions(user_id,id) deferrable initially deferred
);
alter table public.attempts enable row level security;
create policy own_read on public.attempts for select to authenticated using (auth.uid()=user_id);
grant select on public.attempts to authenticated;
revoke insert, update, delete on public.attempts from anon, authenticated;
create index attempts_owner_idx on public.attempts(user_id);

create table public.review_schedules (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  problem_id uuid not null, anchor_date date not null, due_date date not null, stage integer not null check(stage between 0 and 20), status text not null check(status in ('pending','completed')), last_attempt_id uuid not null, reason text not null,
 unique(user_id,problem_id), foreign key(user_id,problem_id) references public.problems(user_id,id) deferrable initially deferred,
 foreign key(user_id,last_attempt_id) references public.attempts(user_id,id) deferrable initially deferred, check(due_date>=anchor_date)
);
alter table public.review_schedules enable row level security;
create policy own_read on public.review_schedules for select to authenticated using (auth.uid()=user_id);
grant select on public.review_schedules to authenticated;
revoke insert, update, delete on public.review_schedules from anon, authenticated;
create index review_schedules_owner_idx on public.review_schedules(user_id);

create table public.inbox_items (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  content text not null check(length(content) between 1 and 50000), status text not null check(status in ('captured','needs_review','processed','archived')), kind text not null check(kind in ('text','link','idea')), source text not null default ''
);
alter table public.inbox_items enable row level security;
create policy own_read on public.inbox_items for select to authenticated using (auth.uid()=user_id);
grant select on public.inbox_items to authenticated;
revoke insert, update, delete on public.inbox_items from anon, authenticated;
create index inbox_items_owner_idx on public.inbox_items(user_id);

create table public.notes (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  title text not null check(length(title) between 1 and 500), content text not null check(length(content)<=100000), domain text not null check(domain in ('dsa','development','core_cs','additional')), kind text not null check(kind in ('note','concept','mistake','project','idea')), source_url text not null default '', private boolean not null default true,
 search_document tsvector generated always as (to_tsvector('english',title || ' ' || content)) stored
);
alter table public.notes enable row level security;
create policy own_read on public.notes for select to authenticated using (auth.uid()=user_id);
grant select on public.notes to authenticated;
revoke insert, update, delete on public.notes from anon, authenticated;
create index notes_owner_idx on public.notes(user_id);

create table public.calendar_events (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  title text not null check(length(title) between 1 and 500), starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at), locked boolean not null default true, kind text not null check(kind in ('fixed','protected','flexible')), external_id text,
 unique(user_id,external_id)
);
alter table public.calendar_events enable row level security;
create policy own_read on public.calendar_events for select to authenticated using (auth.uid()=user_id);
grant select on public.calendar_events to authenticated;
revoke insert, update, delete on public.calendar_events from anon, authenticated;
create index calendar_events_owner_idx on public.calendar_events(user_id);

create table public.plans (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version > 0),
  unique (user_id, id),
  date date not null, blocks jsonb not null check(jsonb_typeof(blocks)='array'), unscheduled jsonb not null check(jsonb_typeof(unscheduled)='array'), available_minutes numeric not null check(available_minutes>=0), status text not null check(status in ('approved','superseded'))
);
alter table public.plans enable row level security;
create policy own_read on public.plans for select to authenticated using (auth.uid()=user_id);
grant select on public.plans to authenticated;
revoke insert, update, delete on public.plans from anon, authenticated;
create index plans_owner_idx on public.plans(user_id);


create index notes_search_idx on public.notes using gin(search_document);
create index reviews_due_idx on public.review_schedules(user_id,due_date) where status='pending';
create index attempts_problem_idx on public.attempts(user_id,problem_id,attempted_at);
create unique index one_active_session on public.sessions(user_id) where status in ('running','paused');
create unique index one_approved_daily_plan on public.plans(user_id,date) where status='approved';
create table public.sync_operations(user_id uuid not null references auth.users(id) on delete cascade, operation_id uuid not null, payload jsonb not null, committed_at timestamptz not null default now(), primary key(user_id,operation_id));
alter table public.sync_operations enable row level security;
create table public.outbox_events(id bigint generated always as identity primary key,user_id uuid not null references auth.users(id) on delete cascade,operation_id uuid not null,kind text not null,entity_id uuid not null,created_at timestamptz not null default now(),status text not null default 'pending' check(status in ('pending','completed','failed')),attempt_count integer not null default 0,next_retry_at timestamptz,unique(user_id,operation_id,kind,entity_id));
alter table public.outbox_events enable row level security;
create policy own_outbox_read on public.outbox_events for select to authenticated using(auth.uid()=user_id);
grant select on public.outbox_events to authenticated;
create table public.audit_logs(id bigint generated always as identity primary key,user_id uuid not null references auth.users(id) on delete cascade,operation_id uuid not null,action text not null,created_at timestamptz not null default now());
alter table public.audit_logs enable row level security;
create policy own_audit_read on public.audit_logs for select to authenticated using(auth.uid()=user_id);
grant select on public.audit_logs to authenticated;

create function public.validate_workspace(p_user uuid) returns void language plpgsql set search_path='' as $$
#variable_conflict use_column
declare p public.profiles; b jsonb; pl public.plans; st timestamptz; en timestamptz; t public.tasks; total numeric; free_minutes numeric; window_start timestamptz; window_end timestamptz;
begin
 select * into p from public.profiles where user_id=p_user;
 if found then
  if not exists(select 1 from pg_timezone_names where name=p.timezone) then raise exception 'Invalid timezone'; end if;
  if exists(select 1 from unnest(p.revision_offsets) with ordinality a(n,i) join unnest(p.revision_offsets) with ordinality b(n,i) on b.i=a.i+1 where b.n<=a.n) then raise exception 'Revision offsets must increase'; end if;
 end if;
 if exists(select 1 from public.attempts a join public.sessions s on s.id=a.session_id and s.user_id=a.user_id join public.tasks t on t.id=s.task_id and t.user_id=s.user_id where a.user_id=p_user and t.problem_id is distinct from a.problem_id) then raise exception 'Attempt does not match session problem'; end if;
 if exists(select 1 from public.review_schedules r join public.attempts a on a.id=r.last_attempt_id and a.user_id=r.user_id where r.user_id=p_user and a.problem_id<>r.problem_id) then raise exception 'Review does not match attempt'; end if;
 if exists(select 1 from public.tasks t cross join lateral unnest(t.dependency_ids) d where t.user_id=p_user and not exists(select 1 from public.tasks x where x.id=d and x.user_id=p_user)) then raise exception 'Missing task prerequisite'; end if;
 if exists(with recursive edges as (select id, unnest(dependency_ids) dep from public.tasks where user_id=p_user), walk(root,dep,path,cycle) as (select id,dep,array[id,dep],id=dep from edges union all select w.root,e.dep,w.path||e.dep,e.dep=any(w.path) from walk w join edges e on e.id=w.dep where not w.cycle) select 1 from walk where cycle) then raise exception 'Task dependency cycle'; end if;
 if exists(with recursive walk(root,parent,path,cycle) as (select id,parent_id,array[id],false from public.goals where user_id=p_user union all select w.root,g.parent_id,w.path||g.id,g.id=any(w.path) from walk w join public.goals g on g.id=w.parent and g.user_id=p_user where not w.cycle) select 1 from walk where cycle) then raise exception 'Goal hierarchy cycle'; end if;
 for pl in select * from public.plans where user_id=p_user and status='approved' loop
  if p.id is null then raise exception 'Configure availability first'; end if;
  window_start=(pl.date+p.day_start::time) at time zone p.timezone; window_end=(pl.date+p.day_end::time) at time zone p.timezone;
  select coalesce(sum(extract(epoch from upper(r)-lower(r)))/60,0) into free_minutes
  from unnest(tstzmultirange(tstzrange(window_start,window_end,'[)')) - coalesce((select range_agg(tstzrange(e.starts_at,e.ends_at,'[)')) from public.calendar_events e where e.user_id=p_user),'{}'::tstzmultirange)) r;
  total=0;
  for b in select value from jsonb_array_elements(pl.blocks) loop
   st=(b->>'starts_at')::timestamptz; en=(b->>'ends_at')::timestamptz;
   if st is null or en is null or en<=st or st<window_start or en>window_end then raise exception 'Invalid plan interval'; end if;
   select * into t from public.tasks where id=(b->>'task_id')::uuid and user_id=p_user;
   if not found then raise exception 'Unknown plan task'; end if;
   if t.deadline is not null and pl.date>t.deadline then raise exception 'Task scheduled after deadline'; end if;
   if exists(select 1 from public.problems pr where pr.id=t.problem_id and pr.user_id=p_user and not(pr.difficulty=any(p.active_difficulties))) then raise exception 'Difficulty excluded'; end if;
   if exists(select 1 from public.calendar_events e where e.user_id=p_user and e.starts_at<en and e.ends_at>st) then raise exception 'Plan overlaps protected commitment'; end if;
   if exists(select 1 from unnest(t.dependency_ids) d join public.tasks dt on dt.id=d and dt.user_id=p_user where dt.status<>'completed' and (not exists(select 1 from jsonb_array_elements(pl.blocks) x where (x->>'task_id')::uuid=d) or (select max((x->>'ends_at')::timestamptz) from jsonb_array_elements(pl.blocks) x where (x->>'task_id')::uuid=d)>st)) then raise exception 'Plan violates prerequisite'; end if;
   total=total+extract(epoch from en-st)/60;
  end loop;
  if exists(select 1 from jsonb_array_elements(pl.blocks) with ordinality a(value,n) join jsonb_array_elements(pl.blocks) with ordinality b(value,n) on a.n<b.n where (a.value->>'starts_at')::timestamptz<(b.value->>'ends_at')::timestamptz and (a.value->>'ends_at')::timestamptz>(b.value->>'starts_at')::timestamptz) then raise exception 'Plan overlap'; end if;
  if total>pl.available_minutes or total>floor(least(free_minutes,p.daily_minutes[extract(isodow from pl.date)::integer])*(1-p.reserve_percent/100)) then raise exception 'Plan exceeds capacity'; end if;
  if exists(select 1 from jsonb_array_elements(pl.blocks) x join public.tasks t on t.id=(x->>'task_id')::uuid and t.user_id=p_user group by t.id,t.estimated_minutes,t.minimum_minutes,t.interruptible having abs(sum(extract(epoch from (x->>'ends_at')::timestamptz-(x->>'starts_at')::timestamptz)/60)-t.estimated_minutes)>0.01 or (not t.interruptible and count(*)>1) or min(extract(epoch from (x->>'ends_at')::timestamptz-(x->>'starts_at')::timestamptz)/60)<t.minimum_minutes) then raise exception 'Plan violates task duration'; end if;
 end loop;
end $$;

create function public.apply_changes(p_operation_id uuid,p_changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid=auth.uid(); c jsonb; body jsonb; entity text; entity_id uuid; old_version integer; base_version integer; columns text; assignments text; existing_payload jsonb;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_operation_id is null or jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes)<1 or jsonb_array_length(p_changes)>10000 or octet_length(p_changes::text)>20000000 then raise exception 'Invalid operation batch'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select payload into existing_payload from public.sync_operations where user_id=uid and operation_id=p_operation_id;
 if found then if existing_payload<>p_changes then raise exception 'Idempotency key reused with different content' using errcode='22023'; end if; return jsonb_build_object('status','already_committed'); end if;
 for c in select value from jsonb_array_elements(p_changes) loop
  entity=c->>'kind'; body=c->'record'; entity_id=(body->>'id')::uuid; base_version=(c->>'base_version')::integer;
  if entity is null or entity<>all(array['profiles','goals','problems','tasks','sessions','attempts','review_schedules','inbox_items','notes','calendar_events','plans']) then raise exception 'Unsupported entity' using errcode='42501'; end if;
  if entity_id is null or (body->>'user_id')::uuid is distinct from uid or base_version is null or base_version<0 or (body->>'version')::integer is distinct from base_version+1 then raise exception 'Invalid ownership or version' using errcode='42501'; end if;
  execute format('select version from public.%I where id=$1 and user_id=$2 for update',entity) into old_version using entity_id,uid;
  if coalesce(old_version,0)<>base_version then raise exception 'Version conflict' using errcode='40001'; end if;
  if entity='attempts' and old_version is not null then raise exception 'Attempt history is immutable' using errcode='42501'; end if;
  if entity='attempts' and body->>'verification'<>'self_reported' then raise exception 'External verification requires a trusted integration' using errcode='42501'; end if;
  select string_agg(quote_ident(column_name),', ' order by ordinal_position),string_agg(format('%I=x.%I',column_name,column_name),', ' order by ordinal_position) into columns,assignments from information_schema.columns where table_schema='public' and table_name=entity and is_generated='NEVER';
  if old_version is null then
   execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1)',entity,columns,columns,entity) using body;
  else
   execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I,$1) x where t.id=$2 and t.user_id=$3',entity,assignments,entity) using body,entity_id,uid;
  end if;
  insert into public.outbox_events(user_id,operation_id,kind,entity_id) values(uid,p_operation_id,entity,entity_id) on conflict do nothing;
 end loop;
 perform public.validate_workspace(uid);
 insert into public.sync_operations(user_id,operation_id,payload) values(uid,p_operation_id,p_changes);
 insert into public.audit_logs(user_id,operation_id,action) values(uid,p_operation_id,'workspace_operation');
 return jsonb_build_object('status','committed');
end $$;

create function public.read_workspace() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid=auth.uid(); result jsonb='{}'; entity text; rows jsonb;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 foreach entity in array array['profiles','goals','problems','tasks','sessions','attempts','review_schedules','inbox_items','notes','calendar_events','plans'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t)-''search_document'' order by created_at,id),''[]''::jsonb) from public.%I t where user_id=$1',entity) into rows using uid;
  result=result||jsonb_build_object(entity,rows);
 end loop;
 return result;
end $$;
revoke all on function public.validate_workspace(uuid) from public,anon,authenticated;
revoke all on function public.apply_changes(uuid,jsonb) from public,anon;
revoke all on function public.read_workspace() from public,anon;
grant execute on function public.apply_changes(uuid,jsonb) to authenticated;
grant execute on function public.read_workspace() to authenticated;
commit;
