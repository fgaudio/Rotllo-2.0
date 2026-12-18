-- Rotllo · v2 · Amigos: solicitudes, bloqueos, enlace personal e invitaciones a jams (docs/amigos.md)
--
--   · amistades         una fila por pareja: 'pendiente' (la pidió `de` a `para`) o 'aceptada'
--   · bloqueos          quién bloquea a quién. El bloqueado no se entera
--   · enlaces_amistad   tu código para el enlace rotllo.app/a/<codigo>
--   · invitaciones_jam  un amigo te invita a su jam; sale en la pestaña Jam (sin push)
--
-- Sin buscador abierto ni contactos: se añade por enlace o por @usuario exacto. Cada persona
-- solo lee sus propias filas. Todo lo que no es leer pasa por funciones.
--
-- Además, los perfiles dejan de verse entre todos: solo el tuyo, el de tus amigos y solicitudes
-- y el de la gente de tus jams. Antes cualquiera con cuenta podía listarlos todos.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Tablas
-- ─────────────────────────────────────────────────────────────────────────────

create type public.estado_amistad as enum ('pendiente', 'aceptada');

create table public.amistades (
  id uuid primary key default gen_random_uuid(),
  de uuid not null references public.perfiles (id) on delete cascade,   -- quien la pidió
  para uuid not null references public.perfiles (id) on delete cascade, -- a quien
  estado public.estado_amistad not null default 'pendiente',
  creado_en timestamptz not null default now(),
  aceptada_en timestamptz,
  check (de <> para)
);
-- Una sola fila por pareja, la pida quien la pida.
create unique index amistades_pareja_idx on public.amistades (least(de, para), greatest(de, para));
create index amistades_de_idx on public.amistades (de);
create index amistades_para_idx on public.amistades (para);

create table public.bloqueos (
  quien uuid not null references public.perfiles (id) on delete cascade,
  bloqueado uuid not null references public.perfiles (id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (quien, bloqueado),
  check (quien <> bloqueado)
);
create index bloqueos_bloqueado_idx on public.bloqueos (bloqueado);

create table public.enlaces_amistad (
  user_id uuid primary key references public.perfiles (id) on delete cascade,
  codigo text not null unique check (codigo ~ '^[A-Za-z0-9]{12}$'),
  creado_en timestamptz not null default now()
);

create table public.invitaciones_jam (
  jam_id uuid not null references public.jams (id) on delete cascade,
  para uuid not null references public.perfiles (id) on delete cascade,
  de uuid not null references public.perfiles (id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (jam_id, para)
);
create index invitaciones_jam_para_idx on public.invitaciones_jam (para);
create index invitaciones_jam_de_idx on public.invitaciones_jam (de);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Funciones de ayuda y reglas RLS (solo leer, y solo lo tuyo)
-- ─────────────────────────────────────────────────────────────────────────────

create function privado.hay_bloqueo(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.bloqueos
    where (quien = p_a and bloqueado = p_b) or (quien = p_b and bloqueado = p_a)
  )
$$;

create function privado.son_amigos(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.amistades
    where least(de, para) = least(p_a, p_b) and greatest(de, para) = greatest(p_a, p_b) and estado = 'aceptada'
  )
$$;

-- ¿Puedo ver el perfil de esta persona? Si es el mío, si hay amistad o solicitud entre los dos,
-- o si estamos a la vez en alguna jam.
create function privado.ve_perfil(p_otro uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_otro = (select auth.uid())
    or exists (
      select 1 from public.amistades
      where least(de, para) = least(p_otro, (select auth.uid()))
        and greatest(de, para) = greatest(p_otro, (select auth.uid()))
    )
    or exists (
      select 1 from public.miembros_jam yo
      join public.miembros_jam otro on otro.jam_id = yo.jam_id
      where yo.user_id = (select auth.uid()) and yo.estado = 'activo'
        and otro.user_id = p_otro and otro.estado = 'activo'
    )
$$;

alter table public.amistades enable row level security;
alter table public.bloqueos enable row level security;
alter table public.enlaces_amistad enable row level security;
alter table public.invitaciones_jam enable row level security;

create policy "amistades: ver las mías" on public.amistades for select to authenticated
  using (de = (select auth.uid()) or para = (select auth.uid()) or (select privado.es_admin()));
-- Solo quien bloquea ve el bloqueo.
create policy "bloqueos: ver los míos" on public.bloqueos for select to authenticated
  using (quien = (select auth.uid()) or (select privado.es_admin()));
create policy "enlaces_amistad: ver el mío" on public.enlaces_amistad for select to authenticated
  using (user_id = (select auth.uid()) or (select privado.es_admin()));
create policy "invitaciones_jam: ver las mías" on public.invitaciones_jam for select to authenticated
  using (para = (select auth.uid()) or de = (select auth.uid()) or (select privado.es_admin()));

grant select on public.amistades, public.bloqueos, public.enlaces_amistad, public.invitaciones_jam to authenticated;
revoke all on public.amistades, public.bloqueos, public.enlaces_amistad, public.invitaciones_jam from anon;

-- Perfiles: ya no los ve cualquiera con cuenta.
drop policy "perfiles: ver (con cuenta)" on public.perfiles;
create policy "perfiles: ver (los que te tocan)" on public.perfiles for select to authenticated
  using (privado.ve_perfil(id) or (select privado.es_admin()));

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Solicitudes de amistad
-- ─────────────────────────────────────────────────────────────────────────────

-- Lo común a pedir por @usuario y por enlace. Devuelve 'pendiente' o 'aceptada'.
-- Si la otra persona ya te la había pedido, quedáis como amigos.
create function privado.pedir_amistad_a(p_otro uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  fila public.amistades;
begin
  if p_otro = yo then
    raise exception 'Esa persona eres tú' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.bloqueos where quien = yo and bloqueado = p_otro) then
    raise exception 'Tienes a esta persona bloqueada' using errcode = 'RT011';
  end if;

  select * into fila from public.amistades
  where least(de, para) = least(yo, p_otro) and greatest(de, para) = greatest(yo, p_otro)
  for update;
  if found and fila.estado = 'aceptada' then
    return 'aceptada';
  elsif found and fila.de = yo then
    return 'pendiente';
  elsif found then
    update public.amistades set estado = 'aceptada', aceptada_en = now() where id = fila.id;
    return 'aceptada';
  end if;

  if (select count(*) from public.amistades where de = yo and creado_en > now() - interval '1 day') >= 30 then
    raise exception 'Has enviado demasiadas solicitudes hoy' using errcode = 'RT012';
  end if;
  insert into public.amistades (de, para) values (yo, p_otro);
  return 'pendiente';
end
$$;

-- Por @usuario exacto (sin @, sin mayúsculas). Si no existe, o esa persona te ha bloqueado,
-- el error es el mismo: así nadie sabe que le han bloqueado.
create function public.pedir_amistad(p_usuario text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  otro uuid;
begin
  perform privado.exigir_nombre_y_cuenta();
  select id into otro from public.perfiles where username = lower(ltrim(btrim(p_usuario), '@'));
  if not found or exists (select 1 from public.bloqueos where quien = otro and bloqueado = (select auth.uid()))
     or not exists (select 1 from public.perfiles_privados where id = otro and estado = 'activo') then
    raise exception 'No hay nadie con ese usuario' using errcode = 'RT010';
  end if;
  return privado.pedir_amistad_a(otro);
end
$$;

-- Lo que se ve al abrir el enlace de alguien: solo su nombre y su @usuario. Sin sesión, también.
-- Si esa persona te ha bloqueado, el enlace parece no existir.
create function public.ver_enlace_amistad(p_codigo text)
returns table (nombre text, username text, es_yo boolean, estado text)
language sql stable security definer set search_path = '' as $$
  select p.nombre_visible, p.username, coalesce(p.id = (select auth.uid()), false),
    (select case when a.estado = 'aceptada' then 'aceptada' when a.de = (select auth.uid()) then 'pendiente' else 'recibida' end
     from public.amistades a
     where least(a.de, a.para) = least(p.id, (select auth.uid())) and greatest(a.de, a.para) = greatest(p.id, (select auth.uid())))
  from public.enlaces_amistad e
  join public.perfiles p on p.id = e.user_id
  join public.perfiles_privados pp on pp.id = e.user_id and pp.estado = 'activo'
  where e.codigo = p_codigo
    and not exists (select 1 from public.bloqueos b where b.quien = e.user_id and b.bloqueado = (select auth.uid()))
$$;

-- Abrir el enlace de alguien y pedirle amistad. Esa persona tiene que aceptarla.
create function public.pedir_amistad_por_enlace(p_codigo text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  otro uuid;
begin
  perform privado.exigir_nombre_y_cuenta();
  select e.user_id into otro from public.enlaces_amistad e
  join public.perfiles_privados pp on pp.id = e.user_id and pp.estado = 'activo'
  where e.codigo = p_codigo;
  if not found or exists (select 1 from public.bloqueos where quien = otro and bloqueado = (select auth.uid())) then
    raise exception 'Este enlace ya no funciona' using errcode = 'RT003';
  end if;
  return privado.pedir_amistad_a(otro);
end
$$;

-- Aceptar o rechazar una solicitud que te han hecho. Rechazar la borra.
create function public.responder_amistad(p_de uuid, p_aceptar boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null or not privado.usuario_activo() then
    raise exception 'Hace falta una cuenta activa' using errcode = 'insufficient_privilege';
  end if;
  if p_aceptar then
    update public.amistades set estado = 'aceptada', aceptada_en = now()
    where de = p_de and para = yo and estado = 'pendiente';
  else
    delete from public.amistades where de = p_de and para = yo and estado = 'pendiente';
  end if;
  if not found then
    raise exception 'Esta solicitud ya no existe' using errcode = 'no_data_found';
  end if;
end
$$;

-- Quitar a un amigo o cancelar una solicitud que enviaste.
create function public.quitar_amistad(p_otro uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null then
    raise exception 'Hace falta iniciar sesión' using errcode = 'insufficient_privilege';
  end if;
  delete from public.amistades
  where least(de, para) = least(yo, p_otro) and greatest(de, para) = greatest(yo, p_otro)
    and (estado = 'aceptada' or de = yo);
  -- Las invitaciones a jams entre los dos dejan de valer.
  delete from public.invitaciones_jam where (de = yo and para = p_otro) or (de = p_otro and para = yo);
end
$$;

-- Bloquear: se borra la amistad, las solicitudes y las invitaciones entre los dos.
create function public.bloquear(p_otro uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null then
    raise exception 'Hace falta iniciar sesión' using errcode = 'insufficient_privilege';
  end if;
  if p_otro = yo then
    raise exception 'No puedes bloquearte' using errcode = 'check_violation';
  end if;
  insert into public.bloqueos (quien, bloqueado) values (yo, p_otro) on conflict do nothing;
  delete from public.amistades
  where least(de, para) = least(yo, p_otro) and greatest(de, para) = greatest(yo, p_otro);
  delete from public.invitaciones_jam where (de = yo and para = p_otro) or (de = p_otro and para = yo);
end
$$;

create function public.desbloquear(p_otro uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.bloqueos where quien = (select auth.uid()) and bloqueado = p_otro
$$;

-- Tu enlace personal: se crea la primera vez que lo pides.
create function public.mi_enlace_amistad() returns text
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  codigo text;
begin
  select e.codigo into codigo from public.enlaces_amistad e where e.user_id = yo;
  if not found then
    insert into public.enlaces_amistad (user_id, codigo) values (yo, privado.codigo_jam()) returning enlaces_amistad.codigo into codigo;
  end if;
  return codigo;
end
$$;

-- Cambiar el enlace: el viejo deja de funcionar.
create function public.nuevo_enlace_amistad() returns text
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  codigo text := privado.codigo_jam();
begin
  insert into public.enlaces_amistad (user_id, codigo) values (yo, codigo)
  on conflict (user_id) do update set codigo = excluded.codigo, creado_en = now();
  return codigo;
end
$$;

-- Las listas de la pantalla Amigos. `relacion`: 'amigo', 'recibida' (te la piden) o 'enviada'.
create function public.mis_amigos()
returns table (user_id uuid, nombre text, username text, relacion text, desde timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nombre_visible, p.username,
    case when a.estado = 'aceptada' then 'amigo' when a.para = (select auth.uid()) then 'recibida' else 'enviada' end,
    coalesce(a.aceptada_en, a.creado_en)
  from public.amistades a
  join public.perfiles p on p.id = case when a.de = (select auth.uid()) then a.para else a.de end
  where (select auth.uid()) in (a.de, a.para)
  order by p.nombre_visible nulls last, p.username
$$;

create function public.mis_bloqueados()
returns table (user_id uuid, nombre text, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nombre_visible, p.username
  from public.bloqueos b join public.perfiles p on p.id = b.bloqueado
  where b.quien = (select auth.uid())
  order by b.creado_en desc
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Invitar a amigos a una jam
-- ─────────────────────────────────────────────────────────────────────────────

-- Invita a tus amigos a una jam en la que estás. Devuelve a cuántos ha invitado (no cuenta a
-- quien ya está dentro, a quien fue expulsado ni a quien no es tu amigo).
create function public.invitar_a_jam(p_jam uuid, p_amigos uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  invitados integer;
begin
  if not privado.es_miembro_jam(p_jam) then
    raise exception 'No estás en esta jam' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.jams where id = p_jam and estado = 'activa') then
    raise exception 'Esta jam está archivada' using errcode = 'check_violation';
  end if;
  if coalesce(array_length(p_amigos, 1), 0) > 29 then
    raise exception 'Como mucho 29 amigos a la vez' using errcode = 'check_violation';
  end if;

  insert into public.invitaciones_jam (jam_id, para, de)
  select p_jam, a, yo from unnest(p_amigos) as a
  where privado.son_amigos(yo, a)
    and not exists (select 1 from public.miembros_jam m where m.jam_id = p_jam and m.user_id = a)
  on conflict do nothing;
  get diagnostics invitados = row_count;
  return invitados;
end
$$;

-- Las jams a las que te han invitado, para la pestaña Jam.
create function public.mis_invitaciones_jam()
returns table (jam_id uuid, titulo text, plan_titulo text, de_nombre text, miembros integer, max_miembros smallint, creado_en timestamptz)
language sql stable security definer set search_path = '' as $$
  select j.id, j.titulo, p.titulo, d.nombre_visible,
    (select count(*)::int from public.miembros_jam m where m.jam_id = j.id and m.estado = 'activo'),
    j.max_miembros, i.creado_en
  from public.invitaciones_jam i
  join public.jams j on j.id = i.jam_id and j.estado = 'activa'
  left join public.planes p on p.id = j.plan_id and p.estado <> 'borrador'
  left join public.perfiles d on d.id = i.de
  where i.para = (select auth.uid())
  order by i.creado_en desc
$$;

-- Aceptar (entras, con las mismas comprobaciones que con el enlace) o rechazar una invitación.
-- Devuelve el id de la jam si entras.
create function public.responder_invitacion_jam(p_jam uuid, p_aceptar boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
  j public.jams;
  mio public.miembros_jam;
begin
  if yo is null then
    raise exception 'Hace falta iniciar sesión' using errcode = 'insufficient_privilege';
  end if;
  if not p_aceptar then
    delete from public.invitaciones_jam where jam_id = p_jam and para = yo;
    return null;
  end if;

  perform privado.exigir_nombre_y_cuenta();
  if not exists (select 1 from public.invitaciones_jam where jam_id = p_jam and para = yo) then
    raise exception 'Esta invitación ya no existe' using errcode = 'RT003';
  end if;
  select * into j from public.jams where id = p_jam for update;
  if not found or j.estado <> 'activa' then
    delete from public.invitaciones_jam where jam_id = p_jam and para = yo;
    raise exception 'Esta invitación ya no existe' using errcode = 'RT003';
  end if;
  select * into mio from public.miembros_jam where jam_id = p_jam and user_id = yo;
  if found and mio.estado = 'expulsado' then
    delete from public.invitaciones_jam where jam_id = p_jam and para = yo;
    raise exception 'No puedes volver a esta jam' using errcode = 'RT004';
  end if;
  if not found then
    if (select count(*) from public.miembros_jam where jam_id = p_jam and estado = 'activo') >= j.max_miembros then
      raise exception 'La jam está llena' using errcode = 'RT005';
    end if;
    insert into public.miembros_jam (jam_id, user_id) values (p_jam, yo);
  end if;
  delete from public.invitaciones_jam where jam_id = p_jam and para = yo;
  return p_jam;
end
$$;

-- Si alguien sale o le expulsan, sus invitaciones pendientes a esa jam ya no tienen sentido.
create function privado.miembros_jam_quitar_invitaciones() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.estado = 'expulsado' then
    delete from public.invitaciones_jam where jam_id = old.jam_id and de = old.user_id;
  end if;
  return null;
end
$$;

create trigger miembros_jam_quitar_invitaciones
after delete or update of estado on public.miembros_jam
for each row execute function privado.miembros_jam_quitar_invitaciones();

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Permisos de las funciones
-- ─────────────────────────────────────────────────────────────────────────────

revoke execute on function
  public.pedir_amistad(text), public.pedir_amistad_por_enlace(text), public.responder_amistad(uuid, boolean),
  public.quitar_amistad(uuid), public.bloquear(uuid), public.desbloquear(uuid), public.mi_enlace_amistad(),
  public.nuevo_enlace_amistad(), public.mis_amigos(), public.mis_bloqueados(), public.invitar_a_jam(uuid, uuid[]),
  public.mis_invitaciones_jam(), public.responder_invitacion_jam(uuid, boolean)
from public, anon;
grant execute on function
  public.pedir_amistad(text), public.pedir_amistad_por_enlace(text), public.responder_amistad(uuid, boolean),
  public.quitar_amistad(uuid), public.bloquear(uuid), public.desbloquear(uuid), public.mi_enlace_amistad(),
  public.nuevo_enlace_amistad(), public.mis_amigos(), public.mis_bloqueados(), public.invitar_a_jam(uuid, uuid[]),
  public.mis_invitaciones_jam(), public.responder_invitacion_jam(uuid, boolean)
to authenticated;
revoke execute on function public.ver_enlace_amistad(text) from public;
grant execute on function public.ver_enlace_amistad(text) to anon, authenticated;
revoke execute on function privado.pedir_amistad_a(uuid) from public, anon, authenticated;
