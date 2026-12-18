-- Rotllo · v1 · Planes que se repiten solos (docs/panel-local.md, ronda 5)
--
-- Un local publica «Karaoke, cada jueves» una vez y la app mantiene creadas y publicadas
-- las fechas de las próximas 4 semanas. Cada fecha es un plan normal (una fila de `planes`)
-- con `serie_id`, así que el feed, la ficha, guardar y los clics no cambian.
--
--   · series_plan          la plantilla: cada cuánto, a qué hora, hasta cuándo y los datos del plan
--   · planes.serie_id      a qué serie pertenece una fecha
--   · planes.serie_fecha   el día que le toca dentro de la serie (no cambia aunque se mueva la
--                          hora de esa fecha), con una regla única: nunca hay dos fechas iguales
--   · privado.generar_fechas_serie   crea las fechas que falten; se ejecuta al publicar y cada día
--   · una foto puede ser de varias fechas: no se borra el archivo mientras alguna lo use

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. La serie
-- ─────────────────────────────────────────────────────────────────────────────

create table public.series_plan (
  id uuid primary key default gen_random_uuid(),
  local_id uuid not null references public.locales (id) on delete cascade,
  cada_semanas smallint not null check (cada_semanas in (1, 2)),
  primer_dia date not null,
  hora time not null,
  hora_fin time,
  hasta date, -- último día en que puede haber fecha (incluido); null = sin fin
  activa boolean not null default true, -- false = «Dejar de repetir»: no se crean más fechas
  -- La plantilla: lo que llevará cada fecha nueva.
  categoria_id uuid not null references public.categorias (id),
  titulo text not null check (char_length(titulo) between 3 and 80),
  descripcion text not null default '',
  es_gratis boolean not null default false,
  precio_desde_centimos integer check (precio_desde_centimos >= 0),
  edad_minima smallint not null check (edad_minima >= 18),
  modo_entradas public.modo_entradas not null default 'ninguna',
  url_ticketera text,
  cartel jsonb,
  foto_path text, -- la foto de cartel que comparten las fechas (carpeta del plan que la subió)
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint hasta_despues check (hasta is null or hasta >= primer_dia),
  -- En la v1 las series no venden con Rotllo: solo sin entrada o con su ticketera.
  constraint serie_sin_venta_propia check (modo_entradas in ('ninguna', 'enlace_externo')),
  constraint serie_ticketera_https check (modo_entradas <> 'enlace_externo' or url_ticketera ~ '^https://')
);
create index series_plan_local_idx on public.series_plan (local_id);

alter table public.planes add column serie_id uuid references public.series_plan (id) on delete set null;
alter table public.planes add column serie_fecha date;
alter table public.planes add constraint planes_una_fecha_por_dia unique (serie_id, serie_fecha);

alter table public.series_plan enable row level security;

-- Solo la ve y la cambia el local (o el equipo de Rotllo). La gente ve las fechas, no la serie.
create policy "series: ver" on public.series_plan for select
  using (privado.es_miembro_local(local_id) or privado.es_admin());
create policy "series: crear" on public.series_plan for insert
  with check (
    (privado.es_miembro_local(local_id, array['propietario', 'editor']::public.rol_local[]) and privado.usuario_activo())
    or privado.es_admin()
  );
create policy "series: editar" on public.series_plan for update
  using (
    (privado.es_miembro_local(local_id, array['propietario', 'editor']::public.rol_local[]) and privado.usuario_activo())
    or privado.es_admin()
  )
  with check (
    (privado.es_miembro_local(local_id, array['propietario', 'editor']::public.rol_local[]) and privado.usuario_activo())
    or privado.es_admin()
  );
-- No hay regla de borrar: una serie se para («Dejar de repetir»), no se borra.

grant select, insert, update on public.series_plan to authenticated;

-- Quien crea la serie la firma, y el local no cambia nunca.
create function privado.series_antes_de_guardar() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not privado.es_privilegiado() then
      new.creado_por := (select auth.uid());
    end if;
  else
    new.local_id := old.local_id;
    new.creado_por := old.creado_por;
    new.creado_en := old.creado_en;
  end if;
  new.actualizado_en := now();
  return new;
end
$$;

create trigger series_antes_de_guardar
before insert or update on public.series_plan
for each row execute function privado.series_antes_de_guardar();

-- Una fecha solo puede ser de una serie de su mismo local.
create function privado.planes_serie_del_local() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.serie_id is null then
    new.serie_fecha := null;
  elsif not exists (select 1 from public.series_plan s where s.id = new.serie_id and s.local_id = new.local_id) then
    raise exception 'La serie es de otro local' using errcode = 'check_violation';
  elsif new.serie_fecha is null then
    raise exception 'A una fecha de una serie le falta su día' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

-- «planes_serie…» va después de «planes_antes_de_guardar» y «planes_fijar_autor» (orden alfabético).
create trigger planes_serie_del_local
before insert or update of serie_id, serie_fecha, local_id on public.planes
for each row execute function privado.planes_serie_del_local();

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Crear las fechas que faltan
-- ─────────────────────────────────────────────────────────────────────────────

-- El instante de fin de una fecha: si la hora de fin es antes que la de inicio, es al día siguiente.
create function privado.fin_de_fecha(p_dia date, p_hora time, p_hora_fin time) returns timestamptz
language sql stable set search_path = '' as $$
  select case
    when p_hora_fin is null then null
    when p_hora_fin > p_hora then privado.instante_valencia(p_dia, p_hora_fin)
    else privado.instante_valencia(p_dia + 1, p_hora_fin)
  end
$$;

-- Crea y publica las fechas de la serie de aquí a 4 semanas que aún no existan. Devuelve cuántas.
-- · Nunca duplica: la regla única (serie_id, serie_fecha) y «on conflict do nothing».
-- · Una fecha cancelada sigue existiendo (cancelada), así que no se vuelve a crear.
-- · No crea nada si la serie está parada, se acabó, el local no está verificado o la serie aún
--   no tiene ninguna fecha publicada (se guardó como borrador).
-- Usa las reglas RLS de quien llama (no es security definer): un local solo ve y crea fechas
-- de sus series; pg_cron la llama como administrador de la base de datos.
-- p_ahora solo se cambia en los tests.
create function privado.generar_fechas_serie(p_serie uuid, p_ahora timestamptz default now()) returns integer
language plpgsql set search_path = '' as $$
declare
  s public.series_plan;
  paso integer;
  hoy date := (p_ahora at time zone 'Europe/Madrid')::date;
  limite date := hoy + 28;
  dia date;
  nuevo uuid;
  creadas integer := 0;
begin
  select * into s from public.series_plan where id = p_serie;
  if not found then
    return 0; -- no existe o no es de tu local
  end if;
  if not s.activa
     or not privado.local_verificado(s.local_id)
     or not exists (select 1 from public.planes p where p.serie_id = s.id and p.estado in ('publicado', 'finalizado')) then
    return 0;
  end if;

  paso := 7 * s.cada_semanas;
  dia := s.primer_dia;
  if dia < hoy then
    dia := dia + ((hoy - dia + paso - 1) / paso) * paso; -- el primer día de la serie desde hoy
  end if;

  while dia <= limite and (s.hasta is null or dia <= s.hasta) loop
    if privado.instante_valencia(dia, s.hora) > p_ahora then
      nuevo := null;
      insert into public.planes (
        local_id, categoria_id, titulo, descripcion, empieza_en, termina_en, es_gratis,
        precio_desde_centimos, edad_minima, modo_entradas, url_ticketera, cartel, estado,
        serie_id, serie_fecha, creado_por
      ) values (
        s.local_id, s.categoria_id, s.titulo, s.descripcion, privado.instante_valencia(dia, s.hora),
        privado.fin_de_fecha(dia, s.hora, s.hora_fin), s.es_gratis, s.precio_desde_centimos, s.edad_minima,
        s.modo_entradas, s.url_ticketera, s.cartel, 'publicado', s.id, dia, s.creado_por
      )
      on conflict (serie_id, serie_fecha) do nothing
      returning id into nuevo;
      if nuevo is not null then
        creadas := creadas + 1;
        if s.foto_path is not null then
          insert into public.fotos_plan (plan_id, storage_path, orden) values (nuevo, s.foto_path, 0);
        end if;
      end if;
    end if;
    dia := dia + paso;
  end loop;
  return creadas;
end
$$;

-- Para pg_cron: todas las series activas de locales verificados. Una serie que falle no para a las demás.
create function privado.generar_todas_las_series() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  total integer := 0;
begin
  for s in
    select se.id from public.series_plan se
    join public.locales l on l.id = se.local_id
    where se.activa and l.estado_verificacion = 'verificado'
      and (se.hasta is null or se.hasta >= (now() at time zone 'Europe/Madrid')::date)
  loop
    begin
      total := total + privado.generar_fechas_serie(s.id);
    exception when others then
      raise warning 'No se pudieron crear las fechas de la serie %: %', s.id, sqlerrm;
    end;
  end loop;
  return total;
end
$$;

revoke execute on function privado.generar_todas_las_series() from public, anon, authenticated;

-- Al publicar una fecha de una serie que estaba en borrador, se crean las siguientes.
create function privado.planes_al_publicar_serie() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform privado.generar_fechas_serie(new.serie_id);
  return null;
end
$$;

create trigger planes_al_publicar_serie
after update of estado on public.planes
for each row
when (new.serie_id is not null and new.estado = 'publicado' and old.estado = 'borrador')
execute function privado.planes_al_publicar_serie();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Lo que usa la app (con las reglas RLS de quien llama)
-- ─────────────────────────────────────────────────────────────────────────────

-- Convierte un plan ya guardado en la primera fecha de una serie. Si está publicado, crea ya
-- las fechas de las próximas 4 semanas. Devuelve el id de la serie.
create function public.crear_serie(p_plan uuid, p_cada_semanas smallint, p_hasta date default null) returns uuid
language plpgsql set search_path = '' as $$
declare
  p public.planes;
  foto text;
  serie uuid;
begin
  select * into p from public.planes where id = p_plan;
  if not found or not privado.puede_editar_plan(p_plan) then
    raise exception 'No puedes cambiar este plan' using errcode = 'insufficient_privilege';
  end if;
  if p.serie_id is not null then
    raise exception 'Este plan ya se repite' using errcode = 'check_violation';
  end if;
  if p.estado not in ('borrador', 'publicado') then
    raise exception 'Este plan ya no se puede editar' using errcode = 'check_violation';
  end if;
  select storage_path into foto from public.fotos_plan where plan_id = p_plan and orden = 0;

  insert into public.series_plan (
    local_id, cada_semanas, primer_dia, hora, hora_fin, hasta, categoria_id, titulo, descripcion,
    es_gratis, precio_desde_centimos, edad_minima, modo_entradas, url_ticketera, cartel, foto_path
  ) values (
    p.local_id, p_cada_semanas, (p.empieza_en at time zone 'Europe/Madrid')::date,
    (p.empieza_en at time zone 'Europe/Madrid')::time, (p.termina_en at time zone 'Europe/Madrid')::time,
    p_hasta, p.categoria_id, p.titulo, p.descripcion, p.es_gratis, p.precio_desde_centimos, p.edad_minima,
    p.modo_entradas, p.url_ticketera, p.cartel, foto
  )
  returning id into serie;

  update public.planes set serie_id = serie, serie_fecha = (p.empieza_en at time zone 'Europe/Madrid')::date where id = p_plan;
  if p.estado = 'publicado' then
    perform privado.generar_fechas_serie(serie);
  end if;
  return serie;
end
$$;

-- «Esta y las siguientes»: después de guardar una fecha, copia sus datos a la plantilla y a las
-- fechas siguientes que no estén canceladas. La hora nueva vale para todas; el día no se mueve
-- (cada fecha conserva el suyo). Devuelve las fotos que ya no usa nadie, para borrar el archivo.
create function public.actualizar_serie_desde(p_plan uuid) returns setof text
language plpgsql set search_path = '' as $$
declare
  p public.planes;
  foto text;
  v_hora time;
  v_hora_fin time;
  antes text[];
begin
  select * into p from public.planes where id = p_plan;
  if not found or not privado.puede_editar_plan(p_plan) then
    raise exception 'No puedes cambiar este plan' using errcode = 'insufficient_privilege';
  end if;
  if p.serie_id is null then
    raise exception 'Este plan no se repite' using errcode = 'check_violation';
  end if;
  select storage_path into foto from public.fotos_plan where plan_id = p_plan and orden = 0;
  v_hora := (p.empieza_en at time zone 'Europe/Madrid')::time;
  v_hora_fin := (p.termina_en at time zone 'Europe/Madrid')::time;

  -- Las fotos que había antes en la plantilla y en las fechas que se van a cambiar.
  select array_agg(distinct ruta) into antes from (
    select s.foto_path as ruta from public.series_plan s where s.id = p.serie_id and s.foto_path is not null
    union
    select f.storage_path from public.fotos_plan f join public.planes o on o.id = f.plan_id
    where o.serie_id = p.serie_id and o.serie_fecha > p.serie_fecha and o.estado in ('borrador', 'publicado') and f.orden = 0
  ) r;

  update public.series_plan set
    hora = v_hora, hora_fin = v_hora_fin,
    categoria_id = p.categoria_id, titulo = p.titulo, descripcion = p.descripcion, es_gratis = p.es_gratis,
    precio_desde_centimos = p.precio_desde_centimos, edad_minima = p.edad_minima,
    modo_entradas = p.modo_entradas, url_ticketera = p.url_ticketera, cartel = p.cartel, foto_path = foto
  where id = p.serie_id;

  update public.planes o set
    categoria_id = p.categoria_id, titulo = p.titulo, descripcion = p.descripcion,
    empieza_en = privado.instante_valencia(o.serie_fecha, v_hora),
    termina_en = privado.fin_de_fecha(o.serie_fecha, v_hora, v_hora_fin),
    es_gratis = p.es_gratis, precio_desde_centimos = p.precio_desde_centimos, edad_minima = p.edad_minima,
    modo_entradas = p.modo_entradas, url_ticketera = p.url_ticketera, cartel = p.cartel
  where o.serie_id = p.serie_id and o.serie_fecha > p.serie_fecha and o.estado in ('borrador', 'publicado');

  delete from public.fotos_plan f using public.planes o
  where f.plan_id = o.id and f.orden = 0 and o.serie_id = p.serie_id and o.serie_fecha > p.serie_fecha
    and o.estado in ('borrador', 'publicado');
  if foto is not null then
    insert into public.fotos_plan (plan_id, storage_path, orden)
    select o.id, foto, 0 from public.planes o
    where o.serie_id = p.serie_id and o.serie_fecha > p.serie_fecha and o.estado in ('borrador', 'publicado');
  end if;

  return query select ruta from unnest(coalesce(antes, '{}')) ruta where not privado.foto_en_uso(ruta);
end
$$;

-- «Cancelar esta y las siguientes»: cancela esas fechas y la serie deja de crear más.
-- Devuelve cuántas fechas se cancelaron.
create function public.cancelar_serie_desde(p_plan uuid, p_motivo text default null) returns integer
language plpgsql set search_path = '' as $$
declare
  p public.planes;
  canceladas integer;
begin
  select * into p from public.planes where id = p_plan;
  if not found or not privado.puede_editar_plan(p_plan) then
    raise exception 'No puedes cambiar este plan' using errcode = 'insufficient_privilege';
  end if;
  if p.serie_id is null then
    raise exception 'Este plan no se repite' using errcode = 'check_violation';
  end if;
  -- Si se cancela desde la primera fecha, «hasta» quedaría antes del primer día: basta con parar la serie.
  update public.series_plan set
    activa = false,
    hasta = case when p.serie_fecha - 1 >= primer_dia then least(coalesce(hasta, p.serie_fecha - 1), p.serie_fecha - 1) else hasta end
  where id = p.serie_id;
  update public.planes set estado = 'cancelado', motivo_cancelacion = nullif(btrim(p_motivo), '')
  where serie_id = p.serie_id and serie_fecha >= p.serie_fecha and estado = 'publicado';
  get diagnostics canceladas = row_count;
  return canceladas;
end
$$;

revoke execute on function public.crear_serie(uuid, smallint, date) from public, anon;
revoke execute on function public.actualizar_serie_desde(uuid) from public, anon;
revoke execute on function public.cancelar_serie_desde(uuid, text) from public, anon;
grant execute on function public.crear_serie(uuid, smallint, date) to authenticated;
grant execute on function public.actualizar_serie_desde(uuid) to authenticated;
grant execute on function public.cancelar_serie_desde(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Fotos compartidas: el archivo no se borra mientras alguna fecha o serie lo use
-- ─────────────────────────────────────────────────────────────────────────────

-- security definer: tiene que ver también las fotos de planes que quien llama no puede ver.
create function privado.foto_en_uso(p_nombre text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fotos_plan where storage_path = p_nombre)
      or exists (select 1 from public.series_plan where foto_path = p_nombre)
$$;

-- La regla S8 decía que la foto de un plan tenía que estar en la carpeta de ese mismo plan. Ahora
-- las fechas de una serie (y un plan duplicado) comparten la foto del plan que la subió, así que
-- se cambia por esta: la forma sigue siendo «<plan>/<archivo>» sin «..» y la carpeta tiene que
-- ser de un plan del MISMO local. Sigue sin poder apuntarse a fotos de otro local ni a otra web.
alter table public.fotos_plan drop constraint foto_en_su_carpeta;
alter table public.fotos_plan add constraint foto_con_forma check (
  storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'
  and storage_path !~ '\.\.'
);
alter table public.series_plan add constraint foto_con_forma check (
  foto_path is null or (
    foto_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'
    and foto_path !~ '\.\.'
  )
);

-- ¿La carpeta de esta foto es de un plan de este local? security definer: ve también borradores.
create function privado.foto_del_local(p_ruta text, p_local uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.planes p
    where p.id = privado.primera_carpeta_uuid(p_ruta) and p.local_id = p_local
  )
$$;

create function privado.fotos_antes_de_guardar() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Si no puede editar el plan, que lo rechace la regla RLS (con su error de siempre).
  if privado.puede_editar_plan(new.plan_id)
     and not privado.foto_del_local(new.storage_path, (select p.local_id from public.planes p where p.id = new.plan_id)) then
    raise exception 'La foto tiene que ser de un plan de tu local' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger fotos_antes_de_guardar
before insert or update of storage_path, plan_id on public.fotos_plan
for each row execute function privado.fotos_antes_de_guardar();

create function privado.series_foto_del_local() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.foto_path is not null and not privado.foto_del_local(new.foto_path, new.local_id) then
    raise exception 'La foto tiene que ser de un plan de tu local' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger series_foto_del_local
before insert or update of foto_path on public.series_plan
for each row execute function privado.series_foto_del_local();

drop policy "fotos rotllo: borrar" on storage.objects;
create policy "fotos rotllo: borrar" on storage.objects for delete
  using (
    bucket_id in ('planes', 'locales', 'avatares')
    and privado.puede_subir_foto(bucket_id, name)
    and (bucket_id <> 'planes' or not privado.foto_en_uso(name))
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Cada día, con pg_cron (solo si existe: en el Postgres de pruebas no está)
-- ─────────────────────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    -- 03:15 UTC = 04:15 o 05:15 en Valencia, cuando casi nadie mira la app.
    perform cron.schedule('rotllo-fechas-de-series', '15 3 * * *', 'select privado.generar_todas_las_series()');
  else
    raise notice 'pg_cron no está instalado: las fechas de las series solo se crearán al publicar';
  end if;
end
$$;
