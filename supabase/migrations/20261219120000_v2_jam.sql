-- Rotllo · v2 · Jam: grupos privados por enlace con votaciones (docs/jam.md)
--
-- Se adelanta a las entradas y va SIN chat: no se crea la tabla `mensajes`.
--
--   · jams            el grupo: título, plan opcional y el código del enlace rotllo.app/j/<codigo>
--   · miembros_jam    quién está (máximo 30). Un expulsado se queda como 'expulsado' y no vuelve
--   · votaciones      «¿A dónde vamos el viernes?», abierta hasta que se cierra o llega su fecha
--   · opciones_voto   de 2 a 6 por votación: texto o un plan de Rotllo
--   · votos           uno por persona y votación; se puede cambiar mientras esté abierta
--
-- Nadie escribe directamente en estas tablas: todo pasa por funciones que comprueban quién
-- eres, si eres miembro y si la jam o la votación siguen abiertas. RLS solo deja leer.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Tablas
-- ─────────────────────────────────────────────────────────────────────────────

create type public.rol_jam as enum ('creador', 'miembro');
create type public.estado_miembro_jam as enum ('activo', 'expulsado');
create type public.estado_jam as enum ('activa', 'archivada');
create type public.estado_votacion as enum ('abierta', 'cerrada');

create table public.jams (
  id uuid primary key default gen_random_uuid(),
  creada_por uuid references public.perfiles (id) on delete set null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 80),
  plan_id uuid references public.planes (id) on delete set null,
  codigo_invitacion text not null unique check (codigo_invitacion ~ '^[A-Za-z0-9]{12}$'),
  invitacion_activa boolean not null default true,
  max_miembros smallint not null default 30 check (max_miembros between 2 and 30),
  estado public.estado_jam not null default 'activa',
  ultima_actividad timestamptz not null default now(), -- para archivarla tras 30 días sin votos
  creado_en timestamptz not null default now()
);
create index jams_plan_idx on public.jams (plan_id);
create index jams_creada_por_idx on public.jams (creada_por);

create table public.miembros_jam (
  jam_id uuid not null references public.jams (id) on delete cascade,
  user_id uuid not null references public.perfiles (id) on delete cascade,
  rol public.rol_jam not null default 'miembro',
  estado public.estado_miembro_jam not null default 'activo',
  unido_en timestamptz not null default now(),
  primary key (jam_id, user_id)
);
create index miembros_jam_user_idx on public.miembros_jam (user_id);

create table public.votaciones (
  id uuid primary key default gen_random_uuid(),
  jam_id uuid not null references public.jams (id) on delete cascade,
  creada_por uuid references public.perfiles (id) on delete set null,
  pregunta text not null check (char_length(btrim(pregunta)) between 1 and 140),
  cierra_en timestamptz, -- opcional: se cierra sola a esa hora
  estado public.estado_votacion not null default 'abierta',
  cerrada_en timestamptz,
  creado_en timestamptz not null default now()
);
create index votaciones_jam_idx on public.votaciones (jam_id);

create table public.opciones_voto (
  id uuid primary key default gen_random_uuid(),
  votacion_id uuid not null references public.votaciones (id) on delete cascade,
  -- Siempre hay texto: en las opciones que son un plan, es su título al crear la votación
  -- (así la opción se sigue leyendo aunque el plan se borre).
  texto text not null check (char_length(btrim(texto)) between 1 and 80),
  plan_id uuid references public.planes (id) on delete set null,
  orden smallint not null check (orden between 0 and 5),
  unique (votacion_id, orden)
);

create table public.votos (
  votacion_id uuid not null references public.votaciones (id) on delete cascade,
  user_id uuid not null references public.perfiles (id) on delete cascade,
  opcion_id uuid not null references public.opciones_voto (id) on delete cascade,
  jam_id uuid not null references public.jams (id) on delete cascade, -- para escuchar en directo una jam entera
  votado_en timestamptz not null default now(),
  primary key (votacion_id, user_id) -- un voto por persona y votación
);
create index votos_jam_idx on public.votos (jam_id);
create index votos_opcion_idx on public.votos (opcion_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Funciones de ayuda y reglas RLS (solo leer)
-- ─────────────────────────────────────────────────────────────────────────────

-- ¿Quien llama es miembro activo de la jam? security definer: si no, la regla de miembros_jam
-- se llamaría a sí misma.
create function privado.es_miembro_jam(p_jam uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros_jam
    where jam_id = p_jam and user_id = (select auth.uid()) and estado = 'activo'
  )
$$;

create function privado.es_creador_jam(p_jam uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros_jam
    where jam_id = p_jam and user_id = (select auth.uid()) and estado = 'activo' and rol = 'creador'
  )
$$;

-- Una votación está abierta si nadie la ha cerrado y no ha llegado su hora de cierre (aunque la
-- tarea de cada día todavía no la haya marcado como cerrada).
create function privado.votacion_abierta(p_estado public.estado_votacion, p_cierra_en timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select p_estado = 'abierta' and (p_cierra_en is null or p_cierra_en > now())
$$;

-- 12 letras y números al azar, sin 0/O ni 1/l/I para que se pueda dictar: 57^12 ≈ 10^21
-- combinaciones, imposible de adivinar. El azar sale de gen_random_uuid(), quitando los bytes
-- 6 y 8, que no son del todo aleatorios.
create function privado.codigo_jam() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  azar bytea := uuid_send(gen_random_uuid());
  posiciones constant int[] := array[0, 1, 2, 3, 4, 5, 7, 9, 10, 11, 12, 13];
  codigo text := '';
  i int;
begin
  foreach i in array posiciones loop
    codigo := codigo || substr(letras, get_byte(azar, i) % 57 + 1, 1);
  end loop;
  return codigo;
end
$$;

-- El nombre que ven los demás en una jam. Sin nombre no se entra (la app lo pide antes).
create function privado.exigir_nombre_y_cuenta() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null or not privado.usuario_activo() then
    raise exception 'Hace falta una cuenta activa' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.perfiles where id = yo and nullif(btrim(nombre_visible), '') is not null) then
    raise exception 'Falta tu nombre' using errcode = 'RT002';
  end if;
  return yo;
end
$$;

alter table public.jams enable row level security;
alter table public.miembros_jam enable row level security;
alter table public.votaciones enable row level security;
alter table public.opciones_voto enable row level security;
alter table public.votos enable row level security;

-- Una jam es privada: solo la ven sus miembros activos (un expulsado ya no ve nada).
create policy "jams: ver (miembros)" on public.jams for select to authenticated
  using (privado.es_miembro_jam(id) or (select privado.es_admin()));
create policy "miembros_jam: ver (miembros)" on public.miembros_jam for select to authenticated
  using (privado.es_miembro_jam(jam_id) or (select privado.es_admin()));
create policy "votaciones: ver (miembros)" on public.votaciones for select to authenticated
  using (privado.es_miembro_jam(jam_id) or (select privado.es_admin()));
create policy "opciones_voto: ver (miembros)" on public.opciones_voto for select to authenticated
  using (
    exists (select 1 from public.votaciones v where v.id = votacion_id and privado.es_miembro_jam(v.jam_id))
    or (select privado.es_admin())
  );
create policy "votos: ver (miembros)" on public.votos for select to authenticated
  using (privado.es_miembro_jam(jam_id) or (select privado.es_admin()));

-- Solo leer: crear, unirse, votar y cerrar van por las funciones de abajo.
grant select on public.jams, public.miembros_jam, public.votaciones, public.opciones_voto, public.votos to authenticated;
revoke all on public.jams, public.miembros_jam, public.votaciones, public.opciones_voto, public.votos from anon;

-- Si sale o se borra quien creó la jam, el rol pasa a quien lleva más tiempo dentro. Si ya no
-- queda nadie dentro, la jam se borra (con sus votaciones y votos).
create function privado.miembros_jam_al_salir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  siguiente uuid;
begin
  if not exists (select 1 from public.miembros_jam where jam_id = old.jam_id and estado = 'activo') then
    delete from public.jams where id = old.jam_id;
    return null;
  end if;
  if old.rol = 'creador' and not exists (
    select 1 from public.miembros_jam where jam_id = old.jam_id and rol = 'creador' and estado = 'activo'
  ) then
    select user_id into siguiente from public.miembros_jam
    where jam_id = old.jam_id and estado = 'activo' order by unido_en, user_id limit 1;
    update public.miembros_jam set rol = 'creador' where jam_id = old.jam_id and user_id = siguiente;
  end if;
  return null;
end
$$;

create trigger miembros_jam_al_salir
after delete on public.miembros_jam
for each row execute function privado.miembros_jam_al_salir();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Lo que usa la app
-- ─────────────────────────────────────────────────────────────────────────────

-- Crea la jam (con o sin plan) y te pone de creador. Máximo 20 jams nuevas al día por persona.
create function public.crear_jam(p_titulo text, p_plan uuid default null) returns public.jams
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  nueva public.jams;
begin
  if (select count(*) from public.jams where creada_por = yo and creado_en > now() - interval '1 day') >= 20 then
    raise exception 'Has creado demasiadas jams hoy' using errcode = 'RT006';
  end if;
  if p_plan is not null and not exists (
    select 1 from public.planes p where p.id = p_plan and p.estado = 'publicado' and privado.local_verificado(p.local_id)
  ) then
    raise exception 'Ese plan no está publicado' using errcode = 'check_violation';
  end if;

  insert into public.jams (creada_por, titulo, plan_id, codigo_invitacion)
  values (yo, btrim(p_titulo), p_plan, privado.codigo_jam())
  returning * into nueva;
  insert into public.miembros_jam (jam_id, user_id, rol) values (nueva.id, yo, 'creador');
  return nueva;
end
$$;

-- Te une con el código del enlace y devuelve el id de la jam. Si ya estás dentro, no hace nada.
create function public.unirse_a_jam(p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  j public.jams;
  mio public.miembros_jam;
begin
  -- «for update»: si dos personas entran a la vez con la jam casi llena, una espera a la otra.
  select * into j from public.jams where codigo_invitacion = p_codigo for update;
  if not found or not j.invitacion_activa or j.estado <> 'activa' then
    raise exception 'Este enlace ya no funciona' using errcode = 'RT003';
  end if;

  select * into mio from public.miembros_jam where jam_id = j.id and user_id = yo;
  if found and mio.estado = 'expulsado' then
    raise exception 'No puedes volver a esta jam' using errcode = 'RT004';
  elsif found then
    return j.id;
  end if;

  if (select count(*) from public.miembros_jam where jam_id = j.id and estado = 'activo') >= j.max_miembros then
    raise exception 'La jam está llena' using errcode = 'RT005';
  end if;

  insert into public.miembros_jam (jam_id, user_id) values (j.id, yo);
  return j.id;
end
$$;

-- Cambia el código: el enlace viejo deja de funcionar. Solo quien creó la jam.
create function public.nuevo_enlace_jam(p_jam uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  codigo text := privado.codigo_jam();
begin
  if not privado.es_creador_jam(p_jam) or not privado.usuario_activo() then
    raise exception 'Solo quien creó la jam puede cambiar el enlace' using errcode = 'insufficient_privilege';
  end if;
  update public.jams set codigo_invitacion = codigo, invitacion_activa = true where id = p_jam and estado = 'activa';
  if not found then
    raise exception 'Esta jam está archivada' using errcode = 'check_violation';
  end if;
  return codigo;
end
$$;

-- Lo que se ve de una jam con el enlace y sin ser miembro (también sin sesión): el título,
-- el plan y cuánta gente hay. Nada de quién está ni de las votaciones.
create function public.ver_jam_publica(p_codigo text)
returns table (titulo text, plan_id uuid, plan_titulo text, miembros integer, max_miembros smallint, soy_miembro boolean)
language sql stable security definer set search_path = '' as $$
  select j.titulo, p.id, p.titulo,
    (select count(*)::int from public.miembros_jam m where m.jam_id = j.id and m.estado = 'activo'),
    j.max_miembros,
    privado.es_miembro_jam(j.id)
  from public.jams j
  left join public.planes p on p.id = j.plan_id and p.estado <> 'borrador'
  where j.codigo_invitacion = p_codigo and j.invitacion_activa and j.estado = 'activa'
$$;

-- Saca a alguien de la jam. No puede volver ni con el enlace. Sus votos dejan de contar.
create function public.expulsar_de_jam(p_jam uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.es_creador_jam(p_jam) or not privado.usuario_activo() then
    raise exception 'Solo quien creó la jam puede expulsar' using errcode = 'insufficient_privilege';
  end if;
  if p_user = (select auth.uid()) then
    raise exception 'No puedes expulsarte: sal de la jam' using errcode = 'check_violation';
  end if;
  update public.miembros_jam set estado = 'expulsado', rol = 'miembro' where jam_id = p_jam and user_id = p_user;
  delete from public.votos where jam_id = p_jam and user_id = p_user;
end
$$;

-- Sales de la jam y tus votos dejan de contar. Puedes volver con el enlace.
create function public.salir_de_jam(p_jam uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
begin
  if not privado.es_miembro_jam(p_jam) then
    raise exception 'No estás en esta jam' using errcode = 'insufficient_privilege';
  end if;
  delete from public.votos where jam_id = p_jam and user_id = yo;
  delete from public.miembros_jam where jam_id = p_jam and user_id = yo; -- el aviso de arriba pasa el rol
end
$$;

-- Crea una votación con sus opciones: [{"texto": "Bar Ricardo"}, {"plan_id": "…"}, …].
-- De 2 a 6 opciones. Una opción con plan_id lleva el título del plan como texto.
create function public.crear_votacion(p_jam uuid, p_pregunta text, p_opciones jsonb, p_cierra_en timestamptz default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := privado.exigir_nombre_y_cuenta();
  nueva uuid;
  o jsonb;
  n integer := 0;
  plan uuid;
  texto text;
begin
  if not privado.es_miembro_jam(p_jam) then
    raise exception 'No estás en esta jam' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.jams where id = p_jam and estado = 'activa') then
    raise exception 'Esta jam está archivada' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_opciones) <> 'array' or jsonb_array_length(p_opciones) not between 2 and 6 then
    raise exception 'Una votación tiene de 2 a 6 opciones' using errcode = 'check_violation';
  end if;
  if p_cierra_en is not null and (p_cierra_en <= now() or p_cierra_en > now() + interval '30 days') then
    raise exception 'La hora de cierre tiene que ser en los próximos 30 días' using errcode = 'check_violation';
  end if;

  insert into public.votaciones (jam_id, creada_por, pregunta, cierra_en)
  values (p_jam, yo, btrim(p_pregunta), p_cierra_en)
  returning id into nueva;

  for o in select value from jsonb_array_elements(p_opciones) loop
    plan := nullif(o ->> 'plan_id', '')::uuid;
    if plan is not null then
      select p.titulo into texto from public.planes p
      where p.id = plan and p.estado = 'publicado' and privado.local_verificado(p.local_id);
      if not found then
        raise exception 'Ese plan no está publicado' using errcode = 'check_violation';
      end if;
    else
      texto := btrim(o ->> 'texto');
    end if;
    insert into public.opciones_voto (votacion_id, texto, plan_id, orden) values (nueva, texto, plan, n);
    n := n + 1;
  end loop;

  update public.jams set ultima_actividad = now() where id = p_jam;
  return nueva;
end
$$;

-- Tu voto: si ya habías votado en esa votación, lo cambia. Solo mientras esté abierta.
create function public.votar(p_opcion uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := (select auth.uid());
  v public.votaciones;
  j public.jams;
begin
  if yo is null or not privado.usuario_activo() then
    raise exception 'Hace falta una cuenta activa' using errcode = 'insufficient_privilege';
  end if;
  select vo.* into v from public.votaciones vo join public.opciones_voto o on o.votacion_id = vo.id where o.id = p_opcion;
  if not found or not privado.es_miembro_jam(v.jam_id) then
    raise exception 'No estás en esta jam' using errcode = 'insufficient_privilege';
  end if;
  select * into j from public.jams where id = v.jam_id;
  if j.estado <> 'activa' or not privado.votacion_abierta(v.estado, v.cierra_en) then
    raise exception 'Esta votación está cerrada' using errcode = 'RT007';
  end if;

  insert into public.votos (votacion_id, user_id, opcion_id, jam_id)
  values (v.id, yo, p_opcion, v.jam_id)
  on conflict (votacion_id, user_id) do update set opcion_id = excluded.opcion_id, votado_en = now();
  update public.jams set ultima_actividad = now() where id = v.jam_id;
end
$$;

-- La cierra quien la creó o quien creó la jam.
create function public.cerrar_votacion(p_votacion uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.votaciones;
begin
  select * into v from public.votaciones where id = p_votacion;
  if not found or not privado.es_miembro_jam(v.jam_id)
     or not (v.creada_por = (select auth.uid()) or privado.es_creador_jam(v.jam_id)) then
    raise exception 'Solo quien la creó puede cerrarla' using errcode = 'insufficient_privilege';
  end if;
  update public.votaciones set estado = 'cerrada', cerrada_en = coalesce(cerrada_en, now()) where id = p_votacion;
end
$$;

revoke execute on function public.crear_jam(text, uuid), public.unirse_a_jam(text), public.nuevo_enlace_jam(uuid),
  public.expulsar_de_jam(uuid, uuid), public.salir_de_jam(uuid), public.crear_votacion(uuid, text, jsonb, timestamptz),
  public.votar(uuid), public.cerrar_votacion(uuid) from public, anon;
grant execute on function public.crear_jam(text, uuid), public.unirse_a_jam(text), public.nuevo_enlace_jam(uuid),
  public.expulsar_de_jam(uuid, uuid), public.salir_de_jam(uuid), public.crear_votacion(uuid, text, jsonb, timestamptz),
  public.votar(uuid), public.cerrar_votacion(uuid) to authenticated;
revoke execute on function public.ver_jam_publica(text) from public;
grant execute on function public.ver_jam_publica(text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Cada día: cerrar votaciones caducadas y archivar jams
-- ─────────────────────────────────────────────────────────────────────────────

-- Una jam se archiva (solo lectura) 7 días después de su plan, o tras 30 días sin votos.
create function privado.archivar_jams() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  archivadas integer;
begin
  update public.votaciones set estado = 'cerrada', cerrada_en = cierra_en
  where estado = 'abierta' and cierra_en <= now();

  update public.jams j set estado = 'archivada', invitacion_activa = false
  where j.estado = 'activa' and (
    j.ultima_actividad < now() - interval '30 days'
    or exists (select 1 from public.planes p where p.id = j.plan_id
               and coalesce(p.termina_en, p.empieza_en) < now() - interval '7 days')
  );
  get diagnostics archivadas = row_count;

  update public.votaciones v set estado = 'cerrada', cerrada_en = now()
  from public.jams j where j.id = v.jam_id and j.estado = 'archivada' and v.estado = 'abierta';
  return archivadas;
end
$$;

revoke execute on function privado.archivar_jams() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- 03:30 UTC, después de crear las fechas de las series.
    perform cron.schedule('rotllo-archivar-jams', '30 3 * * *', 'select privado.archivar_jams()');
  else
    raise notice 'pg_cron no está instalado: las jams no se archivarán solas';
  end if;
end
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Resultados en directo (Realtime). Respeta las reglas RLS de quien escucha.
-- ─────────────────────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.votos, public.votaciones;
  else
    raise notice 'No hay publicación supabase_realtime: sin resultados en directo';
  end if;
end
$$;
