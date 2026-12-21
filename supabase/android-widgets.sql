-- ── Android home-screen widgets ─────────────────────────────────────────────
-- The widgets authenticate with a device token (device_tokens table above, created
-- from Settings → Android widgets). These functions are called by /api/widget with the
-- anon key: each one resolves the token to a user itself, so no service-role key is
-- needed and a caller can only ever reach the token owner's own rows.

-- Resolve a plaintext device token to its user (null if unknown or revoked)
create or replace function widget_user(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_user uuid;
begin
  if p_token is null or length(p_token) < 20 then
    return null;
  end if;
  select id, user_id into v_id, v_user
  from public.device_tokens
  where token_hash = encode(digest(p_token, 'sha256'), 'hex') and revoked_at is null;
  if v_id is not null then
    update public.device_tokens set last_seen_at = now() where id = v_id;
  end if;
  return v_user;
end;
$$;

-- Everything the widgets show: the workout idea's log (also holds the cycle data)
-- and the To-do tab's tasks
create or replace function widget_snapshot(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := widget_user(p_token);
begin
  if v_user is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;
  return jsonb_build_object(
    'workout', (select template_data from public.ideas where user_id = v_user and lower(topic) = 'workout' limit 1),
    'tasks',   (select tasks from public.ideas where user_id = v_user and lower(topic) = 'todo' limit 1)
  );
end;
$$;

-- Tick or untick one task on the To-do tab
create or replace function widget_set_task(p_token text, p_task_id text, p_done boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := widget_user(p_token);
  v_idea uuid;
  v_tasks jsonb;
begin
  if v_user is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;

  select id, coalesce(tasks, '[]'::jsonb) into v_idea, v_tasks
  from public.ideas
  where user_id = v_user and lower(topic) = 'todo'
  limit 1
  for update;

  if v_idea is null then
    raise exception 'no to-do list';
  end if;

  update public.ideas
  set tasks = (
        select coalesce(jsonb_agg(
          case when t ->> 'id' = p_task_id
            then t || jsonb_build_object(
              'done', p_done,
              'doneAt', case when p_done then (extract(epoch from now()) * 1000)::bigint else null end)
            else t end
          order by ord), '[]'::jsonb)
        from jsonb_array_elements(v_tasks) with ordinality as x(t, ord)
      ),
      updated_at = now()
  where id = v_idea;

  return jsonb_build_object('ok', true);
end;
$$;

-- widget_user is only a helper for the two functions above
revoke execute on function widget_user(text) from public, anon, authenticated;
grant execute on function widget_snapshot(text) to anon, authenticated;
grant execute on function widget_set_task(text, text, boolean) to anon, authenticated;
