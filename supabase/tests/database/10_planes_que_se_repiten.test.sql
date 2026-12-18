-- Tests de los planes que se repiten (migración v1_planes_que_se_repiten).
-- Las fechas se calculan desde hoy, así que valen el día que se ejecuten.

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('5e000001-0000-4000-8000-000000000001', 'serie-duena@example.com', '{"fecha_nacimiento": "1990-01-01"}'),
  ('5e000002-0000-4000-8000-000000000002', 'serie-otra@example.com', '{"fecha_nacimiento": "1992-02-02"}');
insert into public.miembros_local (local_id, user_id, rol) values
  ('a0000000-0000-4000-8000-000000000001', '5e000001-0000-4000-8000-000000000001', 'editor'),
  ('a0000000-0000-4000-8000-000000000002', '5e000002-0000-4000-8000-000000000002', 'editor');

-- Hoy en Valencia y los días de las pruebas (pasado mañana, para que nunca sea "ya pasado").
create temporary table d on commit drop as
  select (now() at time zone 'Europe/Madrid')::date as hoy, (now() at time zone 'Europe/Madrid')::date + 2 as d0;
grant select on d to authenticated, anon;

-- Planes base del local 1 (con la dueña) y uno del local 2
insert into public.planes (id, local_id, categoria_id, titulo, empieza_en, termina_en, estado) values
  ('5e0000a1-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', (select id from public.categorias where slug = 'fiesta'),
   'Karaoke de los jueves', privado.instante_valencia((select d0 from d), '22:00'), privado.instante_valencia((select d0 from d) + 1, '02:00'), 'publicado'),
  ('5e0000a2-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', (select id from public.categorias where slug = 'fiesta'),
   'Salsa cada dos semanas', privado.instante_valencia((select d0 from d), '21:00'), null, 'publicado'),
  ('5e0000a3-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', (select id from public.categorias where slug = 'fiesta'),
   'Jam con fin', privado.instante_valencia((select d0 from d), '20:00'), null, 'publicado'),
  ('5e0000a4-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', (select id from public.categorias where slug = 'fiesta'),
   'Borrador que se repite', privado.instante_valencia((select d0 from d), '19:00'), null, 'borrador'),
  ('5e0000b1-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', (select id from public.categorias where slug = 'fiesta'),
   'Plan del otro local', privado.instante_valencia((select d0 from d), '22:00'), null, 'publicado');

-- La foto del karaoke, subida a la carpeta del plan base
insert into storage.objects (bucket_id, name) values ('planes', '5e0000a1-0000-4000-8000-000000000001/flyer.jpg');
insert into public.fotos_plan (plan_id, storage_path, orden) values ('5e0000a1-0000-4000-8000-000000000001', '5e0000a1-0000-4000-8000-000000000001/flyer.jpg', 0);

select ok(not exists (select 1 from pg_extension where extname = 'pg_cron'), 'La migración se aplica sin pg_cron (aquí no está instalado)');

-- ── La dueña crea las series ───────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "5e000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;

select lives_ok($$ select public.crear_serie('5e0000a1-0000-4000-8000-000000000001', 1::smallint) $$, 'Convierte el karaoke en «cada semana»');
reset role;
create temporary table k on commit drop as select serie_id as id from public.planes where id = '5e0000a1-0000-4000-8000-000000000001';
grant select on k to authenticated, anon;
set local role authenticated;
select isnt((select id from k), null, 'El plan base queda en la serie');
select is((select count(*)::int from public.planes where serie_id = (select id from k)), 4,
  'Crea las fechas de las próximas 4 semanas: la base y 3 más');
select is((select count(*)::int from public.planes where serie_id = (select id from k) and estado = 'publicado'), 4, 'Todas publicadas');
select is(
  (select array_agg(serie_fecha - (select d0 from d) order by serie_fecha) from public.planes where serie_id = (select id from k)),
  array[0, 7, 14, 21], 'Una por semana, el mismo día');
select ok(
  (select bool_and((empieza_en at time zone 'Europe/Madrid')::time = '22:00' and (termina_en at time zone 'Europe/Madrid')::time = '02:00'
     and termina_en > empieza_en) from public.planes where serie_id = (select id from k)),
  'Todas a las 22:00 de Valencia y terminan a las 02:00 del día siguiente (también si cambia la hora)');
select is((select count(*)::int from public.planes where serie_id = (select id from k) and titulo = 'Karaoke de los jueves'), 4, 'Con los datos del plan');
select is((select count(*)::int from public.fotos_plan f join public.planes p on p.id = f.plan_id
  where p.serie_id = (select id from k) and f.storage_path = '5e0000a1-0000-4000-8000-000000000001/flyer.jpg'), 4,
  'Y todas comparten la misma foto');

select is(privado.generar_fechas_serie((select id from k)), 0, 'Volver a ejecutarlo no crea nada');
select is((select count(*)::int from public.planes where serie_id = (select id from k)), 4, 'Siguen siendo 4: nunca se duplica');
select is(privado.generar_fechas_serie((select id from k), now() + interval '7 days'), 1, 'Una semana después, crea la fecha nueva');
select is(privado.generar_fechas_serie((select id from k), now() + interval '7 days'), 0, 'Y solo una vez');

select throws_ok($$ select public.crear_serie('5e0000a1-0000-4000-8000-000000000001', 1::smallint) $$, '23514', null,
  'Un plan que ya se repite no se puede convertir otra vez');

-- Cada dos semanas y con fecha de fin
select lives_ok($$ select public.crear_serie('5e0000a2-0000-4000-8000-000000000002', 2::smallint) $$, 'La salsa, cada dos semanas');
select is(
  (select array_agg(serie_fecha - (select d0 from d) order by serie_fecha) from public.planes
   where serie_id = (select serie_id from public.planes where id = '5e0000a2-0000-4000-8000-000000000002')),
  array[0, 14], 'Cada dos semanas: hoy y dentro de 14 días');
select lives_ok(format($$ select public.crear_serie('5e0000a3-0000-4000-8000-000000000003', 1::smallint, %L::date) $$, (select d0 + 7 from d)),
  'La jam, cada semana hasta dentro de 7 días');
select is((select count(*)::int from public.planes where serie_id = (select serie_id from public.planes where id = '5e0000a3-0000-4000-8000-000000000003')), 2,
  'Con fecha de fin no pasa de ella');
select is(privado.generar_fechas_serie((select serie_id from public.planes where id = '5e0000a3-0000-4000-8000-000000000003'), now() + interval '21 days'), 0,
  'Ni más adelante');

-- Una serie guardada como borrador no crea fechas hasta que se publica
select lives_ok($$ select public.crear_serie('5e0000a4-0000-4000-8000-000000000004', 1::smallint) $$, 'Un borrador también puede repetirse');
select is((select count(*)::int from public.planes where serie_id = (select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004')), 1,
  'Pero en borrador no crea fechas');
update public.planes set estado = 'publicado' where id = '5e0000a4-0000-4000-8000-000000000004';
select is((select count(*)::int from public.planes where serie_id = (select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004')), 4,
  'Al publicarlo, crea las siguientes');

-- ── Una fecha cancelada no vuelve ──────────────────────────────────────────
update public.planes set estado = 'cancelado' where serie_id = (select id from k) and serie_fecha = (select d0 + 7 from d);
select is(privado.generar_fechas_serie((select id from k), now() + interval '7 days'), 0, 'Tras cancelar una fecha, no se vuelve a crear');
select is((select estado::text from public.planes where serie_id = (select id from k) and serie_fecha = (select d0 + 7 from d)), 'cancelado',
  'Sigue cancelada, para avisar a quien la guardó');

-- ── «Esta y las siguientes» ────────────────────────────────────────────────
-- La dueña cambia la fecha de dentro de 14 días: título y hora, y le pone otra foto
insert into storage.objects (bucket_id, name) values ('planes', '5e0000a1-0000-4000-8000-000000000001/flyer-nuevo.jpg');
update public.planes set titulo = 'Karaoke XL', empieza_en = privado.instante_valencia(serie_fecha, '23:00'), termina_en = null
where serie_id = (select id from k) and serie_fecha = (select d0 + 14 from d);
update public.fotos_plan set storage_path = '5e0000a1-0000-4000-8000-000000000001/flyer-nuevo.jpg'
where plan_id = (select id from public.planes where serie_id = (select id from k) and serie_fecha = (select d0 + 14 from d));
select is(
  (select array_agg(r) from public.actualizar_serie_desde((select id from public.planes where serie_id = (select id from k) and serie_fecha = (select d0 + 14 from d))) r),
  null, 'La foto vieja aún la usan las fechas anteriores: no se devuelve para borrar');
select is(
  (select array_agg(titulo || ' ' || to_char(empieza_en at time zone 'Europe/Madrid', 'HH24:MI') order by serie_fecha) from public.planes where serie_id = (select id from k)),
  array['Karaoke de los jueves 22:00', 'Karaoke de los jueves 22:00', 'Karaoke XL 23:00', 'Karaoke XL 23:00', 'Karaoke XL 23:00'],
  'Cambian esa fecha y las siguientes; las anteriores no (la cancelada tampoco)');
select is((select titulo || ' ' || hora::text from public.series_plan where id = (select id from k)), 'Karaoke XL 23:00:00', 'Y la plantilla de la serie');
select is(
  (select count(*)::int from public.fotos_plan f join public.planes p on p.id = f.plan_id
   where p.serie_id = (select id from k) and f.storage_path like '%flyer-nuevo.jpg'), 3, 'La foto nueva pasa a las siguientes');
select is(privado.generar_fechas_serie((select id from k), now() + interval '14 days'), 1, 'Las fechas nuevas salen con los datos nuevos');
select is((select titulo from public.planes where serie_id = (select id from k) order by serie_fecha desc limit 1), 'Karaoke XL', '…como esta');

-- ── Fotos compartidas: no se borra un archivo que otra fecha usa ───────────
delete from public.fotos_plan where plan_id = '5e0000a1-0000-4000-8000-000000000001';
delete from storage.objects where name = '5e0000a1-0000-4000-8000-000000000001/flyer.jpg';
select is((select count(*)::int from storage.objects where name = '5e0000a1-0000-4000-8000-000000000001/flyer.jpg'), 1,
  'Quitar la foto de una fecha no borra el archivo: otra fecha lo sigue usando');
delete from public.fotos_plan where storage_path = '5e0000a1-0000-4000-8000-000000000001/flyer.jpg';
delete from storage.objects where name = '5e0000a1-0000-4000-8000-000000000001/flyer.jpg';
select is((select count(*)::int from storage.objects where name = '5e0000a1-0000-4000-8000-000000000001/flyer.jpg'), 0,
  'Cuando ya no lo usa nadie, sí se borra');
delete from storage.objects where name = '5e0000a1-0000-4000-8000-000000000001/flyer-nuevo.jpg';
select is((select count(*)::int from storage.objects where name like '%flyer-nuevo.jpg'), 1, 'Y la foto nueva sigue, porque la usan la serie y sus fechas');

-- ── «Cancelar esta y las siguientes» ───────────────────────────────────────
select is(public.cancelar_serie_desde((select id from public.planes where serie_id = (select id from k) and serie_fecha = (select d0 + 21 from d)), 'Cerramos por obras'), 3,
  'Cancela esa fecha y las siguientes');
select is((select count(*)::int from public.planes where serie_id = (select id from k) and estado = 'publicado'), 2, 'Las anteriores siguen publicadas');
select is((select activa from public.series_plan where id = (select id from k)), false, 'Y la serie para');
select is(privado.generar_fechas_serie((select id from k), now() + interval '30 days'), 0, 'Ya no crea más fechas');

-- «Dejar de repetir»: la serie para, las fechas ya creadas se quedan
update public.series_plan set activa = false where id = (select serie_id from public.planes where id = '5e0000a2-0000-4000-8000-000000000002');
select is(privado.generar_fechas_serie((select serie_id from public.planes where id = '5e0000a2-0000-4000-8000-000000000002'), now() + interval '30 days'), 0,
  '«Dejar de repetir»: no crea más fechas');
select is((select count(*)::int from public.planes where serie_id = (select serie_id from public.planes where id = '5e0000a2-0000-4000-8000-000000000002') and estado = 'publicado'), 2,
  'Y las ya publicadas se quedan');

-- ── Lo que no puede hacer otro local ───────────────────────────────────────
reset role;
select set_config('request.jwt.claims', '{"sub": "5e000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.series_plan where local_id = 'a0000000-0000-4000-8000-000000000001'), 0, 'Otro local no ve las series ajenas');
update public.series_plan set titulo = 'Pintada' where local_id = 'a0000000-0000-4000-8000-000000000001';
select is(privado.generar_fechas_serie((select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004'), now() + interval '14 days'), 0,
  'Ni crear fechas en ellas');
select throws_ok($$ select public.crear_serie('5e0000a1-0000-4000-8000-000000000001', 1::smallint) $$, '42501', null, 'Ni convertir sus planes');
select throws_ok($$ select public.cancelar_serie_desde('5e0000a1-0000-4000-8000-000000000001') $$, '42501', null, 'Ni cancelarlas');
select throws_ok(
  format($$ update public.planes set serie_id = %L, serie_fecha = current_date where id = '5e0000b1-0000-4000-8000-000000000001' $$,
    (select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004')),
  '23514', null, 'Ni meter un plan suyo en una serie de otro local');

select throws_ok(
  $$ insert into public.fotos_plan (plan_id, storage_path, orden) values ('5e0000b1-0000-4000-8000-000000000001', '5e0000a1-0000-4000-8000-000000000001/flyer-nuevo.jpg', 0) $$,
  '23514', null, 'Ni usar en su plan una foto de este local (S8 sigue valiendo entre locales)');

-- Sin cuenta
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;
select is((select count(*)::int from public.series_plan), 0, 'Sin cuenta no se ve ninguna serie');
select throws_ok($$ select public.crear_serie('5e0000a1-0000-4000-8000-000000000001', 1::smallint) $$, '42501', null, 'Ni se crean');

-- ── Si el local deja de estar verificado, no se crean fechas nuevas ────────
reset role;
select set_config('request.jwt.claims', '', true);
select is((select titulo from public.series_plan where id = (select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004')),
  'Borrador que se repite', 'La serie no la cambió el otro local');
update public.locales set estado_verificacion = 'suspendido' where id = 'a0000000-0000-4000-8000-000000000001';
select is(privado.generar_fechas_serie((select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004'), now() + interval '14 days'), 0,
  'Con el local suspendido no se crean fechas');
select is((select count(*)::int from public.planes where serie_id = (select serie_id from public.planes where id = '5e0000a4-0000-4000-8000-000000000004')), 4,
  'Otro local no ha podido crear fechas en la serie');
select is(privado.generar_todas_las_series(), 0, 'Ni con la tarea de cada día');

select * from finish();
rollback;
