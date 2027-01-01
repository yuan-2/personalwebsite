create table if not exists public.weekly_sudoku_scores (
  id bigint generated always as identity primary key,
  week_id text not null,
  player_name text not null,
  player_name_key text generated always as (lower(btrim(player_name))) stored,
  elapsed_seconds integer not null,
  errors integer not null,
  puzzle_date date not null,
  created_at timestamptz not null default now(),
  constraint weekly_sudoku_scores_week_format
    check (week_id ~ '^[0-9]{4}-W[0-9]{2}$'),
  constraint weekly_sudoku_scores_name_length
    check (char_length(btrim(player_name)) between 2 and 20),
  constraint weekly_sudoku_scores_name_chars
    check (player_name !~ '[[:cntrl:]]'),
  constraint weekly_sudoku_scores_time_range
    check (elapsed_seconds between 1 and 86400),
  constraint weekly_sudoku_scores_error_range
    check (errors between 0 and 10000),
  constraint weekly_sudoku_scores_player_week
    unique (week_id, player_name_key)
);

alter table public.weekly_sudoku_scores enable row level security;

create or replace function public.get_weekly_sudoku_leaderboard(p_week_id text)
returns table (
  player_rank bigint,
  player_name text,
  elapsed_seconds integer,
  errors integer,
  puzzle_date date
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_week_id <> to_char(now() at time zone 'UTC', 'IYYY-"W"IW') then
    raise exception 'Requested leaderboard week is not current';
  end if;

  return query
    select
      row_number() over (order by scores.elapsed_seconds, scores.errors)::bigint,
      scores.player_name,
      scores.elapsed_seconds,
      scores.errors,
      scores.puzzle_date
    from public.weekly_sudoku_scores as scores
    where scores.week_id = p_week_id
    order by scores.elapsed_seconds, scores.errors
    limit 20;
end;
$$;

create or replace function public.submit_weekly_sudoku_score(
  p_player_name text,
  p_elapsed_seconds integer,
  p_errors integer,
  p_puzzle_date date
)
returns table (
  player_name text,
  elapsed_seconds integer,
  errors integer,
  puzzle_date date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_week text := to_char(now() at time zone 'UTC', 'IYYY-"W"IW');
  submitted_week text;
begin
  if p_player_name is null
     or char_length(btrim(p_player_name)) not between 2 and 20
     or p_player_name ~ '[[:cntrl:]]' then
    raise exception 'Name must be 2 to 20 characters';
  end if;

  if p_elapsed_seconds is null or p_elapsed_seconds not between 1 and 86400 then
    raise exception 'Elapsed time is outside the allowed range';
  end if;

  if p_errors is null or p_errors not between 0 and 10000 then
    raise exception 'Error count is outside the allowed range';
  end if;

  if p_puzzle_date is null
     or p_puzzle_date > (now() at time zone 'UTC')::date then
    raise exception 'Puzzle date is invalid';
  end if;

  submitted_week := to_char(p_puzzle_date, 'IYYY-"W"IW');
  if submitted_week <> current_week then
    raise exception 'Puzzle is not from the current week';
  end if;

  return query
    insert into public.weekly_sudoku_scores as current_score (
      week_id,
      player_name,
      elapsed_seconds,
      errors,
      puzzle_date
    )
    values (
      current_week,
      btrim(p_player_name),
      p_elapsed_seconds,
      p_errors,
      p_puzzle_date
    )
    on conflict (week_id, player_name_key) do update
      set player_name = excluded.player_name,
          elapsed_seconds = excluded.elapsed_seconds,
          errors = excluded.errors,
          puzzle_date = excluded.puzzle_date,
          created_at = now()
      where (excluded.elapsed_seconds, excluded.errors)
        < (current_score.elapsed_seconds, current_score.errors)
    returning
      weekly_sudoku_scores.player_name,
      weekly_sudoku_scores.elapsed_seconds,
      weekly_sudoku_scores.errors,
      weekly_sudoku_scores.puzzle_date;
end;
$$;

revoke all on public.weekly_sudoku_scores from public, anon, authenticated;
revoke all on function public.get_weekly_sudoku_leaderboard(text) from public;
revoke all on function public.submit_weekly_sudoku_score(text, integer, integer, date) from public;
grant execute on function public.get_weekly_sudoku_leaderboard(text) to anon, authenticated;
grant execute on function public.submit_weekly_sudoku_score(text, integer, integer, date) to anon, authenticated;
