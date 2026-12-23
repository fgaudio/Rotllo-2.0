-- Check-in con QR (docs/checkin.md).
--
-- Cada local tiene un código secreto que va en un QR en la barra. Quien lo escanea estando en el
-- local (a menos de radio_m metros) hace check-in: se apunta "esta persona estuvo en este local esta
-- noche". Sirve para los sellos (cada 5 visitas, un canje en la barra) y para que el local vea
-- cuánta gente viene (solo el número por noche, nunca quién).
--
-- Estas tablas y funciones ya estaban en el Supabase real, creadas por la app anterior. Esta
-- migración las recoge en el repo tal y como están (create ... if not exists / create or replace),
-- para que el repo y la base coincidan. Lo único que cambia en la base real: los visitantes sin
-- cuenta (anon) dejan de tener permisos sobre estas tablas, que no usaban (como en la jam).

create extension if not exists pgcrypto with schema extensions;

-- ── Tablas ──────────────────────────────────────────────────────────────────

-- El código del QR de cada local. Solo lo ven su propietario, sus editores y los admins.
create table if not exists public.locales_checkin (
  local_id uuid primary key references public.locales (id) on delete cascade,
  codigo text not null unique default encode(extensions.gen_random_bytes(8), 'hex') check (codigo ~ '^[a-z0-9]{8,32}$'),
  radio_m integer not null default 150 check (radio_m between 30 and 50000), -- a cuántos metros del local vale el check-in
  creado_en timestamptz not null default now()
);

-- Un check-in por persona, local y noche (la noche va de 06:00 a 06:00, privado.dia_nocturno).
create table if not exists public.checkins (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.perfiles (id) on delete cascade,
  local_id uuid not null references public.locales (id) on delete cascade,
  plan_id uuid references public.planes (id) on delete set null, -- el plan que había en ese momento, si había
  noche date not null,
  creado_en timestamptz not null default now(),
  unique (user_id, local_id, noche)
);
create index if not exists checkins_local_noche on public.checkins (local_id, noche);
create index if not exists checkins_plan on public.checkins (plan_id);

-- Los sellos que ya se han canjeado (cada canje gasta 5 check-ins).
create table if not exists public.canjes_sellos (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.perfiles (id) on delete cascade,
  codigo text not null unique,
  sellos smallint not null default 5 check (sellos > 0),
  creado_en timestamptz not null default now(),
  usado_en timestamptz
);

-- ── Seguridad (RLS) ─────────────────────────────────────────────────────────

alter table public.locales_checkin enable row level security;
alter table public.checkins enable row level security;
alter table public.canjes_sellos enable row level security;

drop policy if exists "checkin local: ver" on public.locales_checkin;
create policy "checkin local: ver" on public.locales_checkin for select to authenticated
  using (privado.es_miembro_local(local_id, array['propietario', 'editor']::public.rol_local[]) or (select privado.es_admin()));

drop policy if exists "checkins: ver los míos" on public.checkins;
create policy "checkins: ver los míos" on public.checkins for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "canjes: ver los míos" on public.canjes_sellos;
create policy "canjes: ver los míos" on public.canjes_sellos for select to authenticated
  using (user_id = (select auth.uid()));

-- Nadie escribe directamente: los check-ins solo entran por hacer_checkin().
revoke all on public.locales_checkin, public.checkins, public.canjes_sellos from anon, authenticated;
grant select on public.locales_checkin, public.checkins, public.canjes_sellos to authenticated;

-- ── Código para cada local ──────────────────────────────────────────────────

create or replace function privado.crear_codigo_checkin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.locales_checkin (local_id) values (new.id) on conflict (local_id) do nothing;
  return new;
end $$;

drop trigger if exists locales_crear_codigo_checkin on public.locales;
create trigger locales_crear_codigo_checkin after insert on public.locales
  for each row execute function privado.crear_codigo_checkin();

-- Los locales que ya existían también tienen su código.
insert into public.locales_checkin (local_id) select id from public.locales on conflict (local_id) do nothing;

-- ── Funciones ───────────────────────────────────────────────────────────────

-- Los sellos de quien llama: cuántos check-ins lleva, cuántos ha canjeado y los canjes sin usar.
create or replace function public.mis_sellos() returns jsonb
language sql stable set search_path = '' as $$
  with t as (select count(*)::int n from public.checkins where user_id = (select auth.uid())),
       u as (select coalesce(sum(sellos), 0)::int n from public.canjes_sellos where user_id = (select auth.uid()))
  select jsonb_build_object(
    'total', t.n,
    'canjeados', u.n,
    'disponibles', t.n - u.n,
    'canjes', coalesce((select jsonb_agg(jsonb_build_object('codigo', c.codigo, 'creado_en', c.creado_en) order by c.creado_en desc)
                        from public.canjes_sellos c where c.user_id = (select auth.uid()) and c.usado_en is null), '[]'::jsonb))
  from t, u
$$;

-- Hacer check-in con el código del QR y la posición de ahora.
-- Errores: RT010 el código no es de ningún local verificado · RT011 no estás en el local ·
-- RT012 más de 6 locales esta noche · RT013 falta la fecha de nacimiento · 42501 sin sesión.
-- Si ya habías hecho check-in esta noche en este local, no falla: devuelve ya_hecho = true.
create or replace function public.hacer_checkin(p_codigo text, p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
  v_local uuid;
  v_radio integer;
  v_noche date := privado.dia_nocturno(now());
  v_plan uuid;
  v_nuevo boolean := false;
begin
  if yo is null then
    raise exception 'Hace falta iniciar sesión' using errcode = 'insufficient_privilege';
  end if;
  if not privado.usuario_activo() then
    raise exception 'Completa tu perfil con tu fecha de nacimiento para hacer check-in' using errcode = 'RT013';
  end if;

  select c.local_id, c.radio_m into v_local, v_radio
  from public.locales_checkin c where c.codigo = lower(btrim(coalesce(p_codigo, '')));
  if v_local is null or not privado.local_verificado(v_local) then
    raise exception 'Este código no es de ningún local de Rotllo' using errcode = 'RT010';
  end if;

  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or not exists (
       select 1 from public.locales l
       where l.id = v_local
         and extensions.st_dwithin(
           l.ubicacion,
           extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography,
           v_radio)
     ) then
    raise exception 'Parece que no estás en el local. Haz el check-in cuando llegues' using errcode = 'RT011';
  end if;

  if not exists (select 1 from public.checkins where user_id = yo and local_id = v_local and noche = v_noche) then
    if (select count(*) from public.checkins where user_id = yo and noche = v_noche) >= 6 then
      raise exception 'Ya has hecho muchos check-ins esta noche' using errcode = 'RT012';
    end if;

    select p.id into v_plan from public.planes p
    where p.local_id = v_local and p.estado = 'publicado'
      and now() between p.empieza_en - interval '1 hour' and coalesce(p.termina_en, p.empieza_en + interval '6 hours')
    order by p.empieza_en desc limit 1;

    insert into public.checkins (user_id, local_id, plan_id, noche)
    values (yo, v_local, v_plan, v_noche)
    on conflict (user_id, local_id, noche) do nothing;
    v_nuevo := found;
  end if;

  return jsonb_build_object(
    'nuevo', v_nuevo,
    'ya_hecho', not v_nuevo,
    'local', (select jsonb_build_object('id', l.id, 'nombre', l.nombre, 'barrio', l.barrio) from public.locales l where l.id = v_local),
    'plan_id', v_plan,
    'sellos', public.mis_sellos());
end $$;

-- Cambiar el código (si el QR se ha filtrado). Solo el propietario del local o un admin.
create or replace function public.regenerar_codigo_checkin(p_local uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_codigo text;
begin
  if not (privado.es_miembro_local(p_local, array['propietario']::public.rol_local[]) or privado.es_admin()) then
    raise exception 'Solo el propietario del local puede cambiar el código' using errcode = 'insufficient_privilege';
  end if;
  update public.locales_checkin set codigo = encode(extensions.gen_random_bytes(8), 'hex')
  where local_id = p_local returning codigo into v_codigo;
  return v_codigo;
end $$;

revoke execute on function public.hacer_checkin(text, double precision, double precision), public.regenerar_codigo_checkin(uuid), public.mis_sellos() from public, anon;
grant execute on function public.hacer_checkin(text, double precision, double precision), public.regenerar_codigo_checkin(uuid), public.mis_sellos() to authenticated;
revoke execute on function privado.crear_codigo_checkin() from public, anon, authenticated;

comment on table public.checkins is 'Un check-in por persona, local y noche. Solo entra por hacer_checkin(). La persona ve los suyos; el local, solo el número por noche.';
