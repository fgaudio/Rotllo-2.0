-- Tests de la jam con votaciones (migración v2_jam).

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('7a000001-0000-4000-8000-000000000001', 'ana@example.com',  '{"nombre": "Ana",  "fecha_nacimiento": "1995-01-01"}'),
  ('7a000002-0000-4000-8000-000000000002', 'bea@example.com',  '{"nombre": "Bea",  "fecha_nacimiento": "1996-02-02"}'),
  ('7a000003-0000-4000-8000-000000000003', 'ciro@example.com', '{"nombre": "Ciro", "fecha_nacimiento": "1997-03-03"}'),
  ('7a000004-0000-4000-8000-000000000004', 'dani@example.com', '{"fecha_nacimiento": "1998-04-04"}'),
  ('7a000005-0000-4000-8000-000000000005', 'eva@example.com',  '{"nombre": "Eva",  "fecha_nacimiento": "1999-05-05"}'),
  ('7a000006-0000-4000-8000-000000000006', 'fede@example.com', '{"nombre": "Fede", "fecha_nacimiento": "1994-06-06"}'),
  ('7a000007-0000-4000-8000-000000000007', 'gus@example.com',  '{"nombre": "Gus",  "fecha_nacimiento": "1993-07-07"}');

insert into public.planes (id, local_id, categoria_id, titulo, empieza_en, estado) values
  ('7a0000a1-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', (select id from public.categorias where slug = 'fiesta'),
   'Noche de salsa', now() + interval '3 days', 'publicado'),
  ('7a0000a2-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', (select id from public.categorias where slug = 'fiesta'),
   'Borrador secreto', now() + interval '3 days', 'borrador');

-- Lo que se va guardando entre pasos (ids y códigos)
create temporary table t (k text primary key, v text) on commit drop;
grant select, insert, update on t to authenticated, anon;

-- ── Crear ──────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "7a000004-0000-4000-8000-000000000004", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.crear_jam('Sin nombre') $$, 'RT002', null, 'Sin nombre no se puede crear una jam');

select set_config('request.jwt.claims', '{"sub": "7a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select throws_ok($$ select public.crear_jam('Secreto', '7a0000a2-0000-4000-8000-000000000002') $$, '23514', null,
  'No se monta una jam con un plan sin publicar');
insert into t select 'jam', (j).id::text from (select public.crear_jam('  Salsa el sábado ', '7a0000a1-0000-4000-8000-000000000001') j) x;
insert into t select 'codigo', codigo_invitacion from public.jams where id = (select v::uuid from t where k = 'jam');
select matches((select v from t where k = 'codigo'), '^[A-Za-z0-9]{12}$', 'El código tiene 12 letras y números');
select is((select titulo from public.jams where id = (select v::uuid from t where k = 'jam')), 'Salsa el sábado', 'Con el título limpio');
select is((select rol::text from public.miembros_jam where jam_id = (select v::uuid from t where k = 'jam')), 'creador', 'Quien la crea es el creador');
select is((select max_miembros::int from public.jams where id = (select v::uuid from t where k = 'jam')), 30, 'Caben 30 personas');
select throws_ok($$ insert into public.jams (titulo, codigo_invitacion) values ('Directa', 'AAAAAAAAAAAA') $$, '42501', null,
  'No se puede crear una jam sin pasar por crear_jam');

-- ── Quien no es miembro no ve nada ─────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "7a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.jams), 0, 'Quien no es miembro no ve la jam');
select is((select count(*)::int from public.miembros_jam), 0, 'Ni quién está');
select is((select count(*)::int from public.votaciones), 0, 'Ni las votaciones');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.jams $$, '42501', null, 'Sin sesión no se lee la tabla de jams');
select throws_ok($$ select public.unirse_a_jam('AAAAAAAAAAAA') $$, '42501', null, 'Sin sesión no se entra');
select is((select titulo from public.ver_jam_publica((select v from t where k = 'codigo'))), 'Salsa el sábado',
  'Con el enlace y sin sesión se ve el título');
select is((select miembros from public.ver_jam_publica((select v from t where k = 'codigo'))), 1, 'Y cuánta gente hay');
select is((select plan_titulo from public.ver_jam_publica((select v from t where k = 'codigo'))), 'Noche de salsa', 'Y el plan');
select is((select count(*)::int from public.ver_jam_publica('NoExiste1234')), 0, 'Un código que no existe no devuelve nada');

-- ── Unirse ─────────────────────────────────────────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "7a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.unirse_a_jam((select v from t where k = 'codigo')), (select v::uuid from t where k = 'jam'), 'Bea entra con el enlace');
select is(public.unirse_a_jam((select v from t where k = 'codigo')), (select v::uuid from t where k = 'jam'), 'Entrar dos veces no hace nada');
select is((select count(*)::int from public.miembros_jam), 2, 'Ya dentro, ve quién está');
select is((select soy_miembro from public.ver_jam_publica((select v from t where k = 'codigo'))), true, 'Y la jam sabe que es suya');
select throws_ok(format($$ select public.expulsar_de_jam(%L, '7a000001-0000-4000-8000-000000000001') $$, (select v from t where k = 'jam')),
  '42501', null, 'Solo quien creó la jam puede expulsar');
select throws_ok(format($$ select public.nuevo_enlace_jam(%L) $$, (select v from t where k = 'jam')),
  '42501', null, 'Solo quien creó la jam puede cambiar el enlace');

select set_config('request.jwt.claims', '{"sub": "7a000004-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select throws_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo')), 'RT002', null, 'Sin nombre no se entra');

-- Eva entra y la expulsan
select set_config('request.jwt.claims', '{"sub": "7a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select lives_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo')), 'Eva entra');
select set_config('request.jwt.claims', '{"sub": "7a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok(format($$ select public.expulsar_de_jam(%L, '7a000005-0000-4000-8000-000000000005') $$, (select v from t where k = 'jam')),
  'Ana expulsa a Eva');
select set_config('request.jwt.claims', '{"sub": "7a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select is((select count(*)::int from public.jams), 0, 'Quien fue expulsada ya no ve la jam');
select throws_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo')), 'RT004', null,
  'Ni puede volver con el enlace');

-- Enlace nuevo: el viejo deja de funcionar y la expulsada tampoco entra con el nuevo
select set_config('request.jwt.claims', '{"sub": "7a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into t select 'codigo2', public.nuevo_enlace_jam((select v::uuid from t where k = 'jam'));
select isnt((select v from t where k = 'codigo2'), (select v from t where k = 'codigo'), 'El enlace nuevo es distinto');
select set_config('request.jwt.claims', '{"sub": "7a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select throws_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo')), 'RT003', null,
  'El enlace viejo ya no funciona');
select set_config('request.jwt.claims', '{"sub": "7a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select throws_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo2')), 'RT004', null,
  'Ni con el enlace nuevo vuelve quien fue expulsada');

-- Llena: con un máximo de 3 (Ana, Bea y Ciro), Fede ya no cabe. La expulsada no cuenta.
reset role;
update public.jams set max_miembros = 3 where id = (select v::uuid from t where k = 'jam');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "7a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo2')), 'Ciro entra con el enlace nuevo');
select set_config('request.jwt.claims', '{"sub": "7a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select throws_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigo2')), 'RT005', null,
  'Con la jam llena no entra nadie más');

-- ── Votaciones ─────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "7a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok(format($$ select public.crear_votacion(%L, '¿Dónde?', '[{"texto": "Solo una"}]') $$, (select v from t where k = 'jam')),
  '23514', null, 'Una votación necesita al menos 2 opciones');
select throws_ok(format($$ select public.crear_votacion(%L, '¿Dónde?', '[{"texto":"1"},{"texto":"2"},{"texto":"3"},{"texto":"4"},{"texto":"5"},{"texto":"6"},{"texto":"7"}]') $$,
  (select v from t where k = 'jam')), '23514', null, 'Y como mucho 6');
select throws_ok(format($$ select public.crear_votacion(%L, '¿Dónde?', '[{"texto": "Bar"}, {"plan_id": "7a0000a2-0000-4000-8000-000000000002"}]') $$,
  (select v from t where k = 'jam')), '23514', null, 'Un plan sin publicar no puede ser una opción');
select throws_ok(format($$ select public.crear_votacion(%L, '¿Dónde?', '[{"texto": "Bar"}, {"texto": "Otro"}]', now() - interval '1 hour') $$,
  (select v from t where k = 'jam')), '23514', null, 'La hora de cierre no puede haber pasado');
insert into t select 'vot', public.crear_votacion((select v::uuid from t where k = 'jam'), '¿Dónde cenamos?',
  '[{"texto": "Bar Ricardo"}, {"plan_id": "7a0000a1-0000-4000-8000-000000000001"}]');
select is((select array_agg(texto order by orden) from public.opciones_voto where votacion_id = (select v::uuid from t where k = 'vot')),
  array['Bar Ricardo', 'Noche de salsa'], 'Las opciones: un texto y un plan (con su título)');
insert into t select 'opA', id::text from public.opciones_voto where votacion_id = (select v::uuid from t where k = 'vot') and orden = 0;
insert into t select 'opB', id::text from public.opciones_voto where votacion_id = (select v::uuid from t where k = 'vot') and orden = 1;

select set_config('request.jwt.claims', '{"sub": "7a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok(format($$ select public.votar(%L) $$, (select v from t where k = 'opA')), 'Ana vota');
select lives_ok(format($$ select public.votar(%L) $$, (select v from t where k = 'opB')), 'Y cambia su voto');
select is((select count(*)::int from public.votos where user_id = '7a000001-0000-4000-8000-000000000001'), 1, 'Sigue siendo un solo voto');
select is((select opcion_id::text from public.votos where user_id = '7a000001-0000-4000-8000-000000000001'), (select v from t where k = 'opB'),
  'Con la opción nueva');
select throws_ok(format($$ insert into public.votos (votacion_id, user_id, opcion_id, jam_id) values (%L, '7a000001-0000-4000-8000-000000000001', %L, %L) $$,
  (select v from t where k = 'vot'), (select v from t where k = 'opA'), (select v from t where k = 'jam')), '42501', null,
  'No se puede meter un voto sin pasar por votar()');

select set_config('request.jwt.claims', '{"sub": "7a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok(format($$ select public.votar(%L) $$, (select v from t where k = 'opA')), 'Ciro vota');
select is((select count(*)::int from public.votos), 2, 'Los miembros ven todos los votos');
select throws_ok(format($$ select public.cerrar_votacion(%L) $$, (select v from t where k = 'vot')), '42501', null,
  'Solo quien la creó (o quien creó la jam) la cierra');

select set_config('request.jwt.claims', '{"sub": "7a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select throws_ok(format($$ select public.votar(%L) $$, (select v from t where k = 'opA')), '42501', null, 'Quien no es miembro no vota');
select is((select count(*)::int from public.opciones_voto), 0, 'Ni ve las opciones');
select is((select count(*)::int from public.votos), 0, 'Ni los votos');

select set_config('request.jwt.claims', '{"sub": "7a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok(format($$ select public.cerrar_votacion(%L) $$, (select v from t where k = 'vot')), 'Bea, que la creó, la cierra');
select throws_ok(format($$ select public.votar(%L) $$, (select v from t where k = 'opA')), 'RT007', null, 'En una votación cerrada no se vota');

-- Una votación que se cierra sola a su hora (sin esperar a la tarea de cada día)
reset role;
insert into public.votaciones (id, jam_id, pregunta, cierra_en, creado_en)
values ('7a0000c1-0000-4000-8000-000000000001', (select v::uuid from t where k = 'jam'), '¿Caducada?', now() - interval '1 minute', now() - interval '1 hour');
insert into public.opciones_voto (id, votacion_id, texto, orden) values
  ('7a0000d1-0000-4000-8000-000000000001', '7a0000c1-0000-4000-8000-000000000001', 'Sí', 0),
  ('7a0000d2-0000-4000-8000-000000000002', '7a0000c1-0000-4000-8000-000000000001', 'No', 1);
set local role authenticated;
select throws_ok($$ select public.votar('7a0000d1-0000-4000-8000-000000000001') $$, 'RT007', null,
  'Pasada su hora de cierre ya no se vota, aunque siga marcada como abierta');
reset role;
select ok(privado.archivar_jams() >= 0, 'La tarea de cada día se ejecuta');
select is((select estado::text from public.votaciones where id = '7a0000c1-0000-4000-8000-000000000001'), 'cerrada', 'Y la marca como cerrada');
select is((select estado::text from public.jams where id = (select v::uuid from t where k = 'jam')), 'activa', 'La jam con actividad sigue activa');

-- ── Archivar ───────────────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "7a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
insert into t select 'vieja', (public.crear_jam('Jam vieja')).id::text;
insert into t select 'codigoVieja', codigo_invitacion from public.jams where id = (select v::uuid from t where k = 'vieja');
reset role;
update public.jams set ultima_actividad = now() - interval '31 days' where id = (select v::uuid from t where k = 'vieja');
select ok(privado.archivar_jams() >= 1, 'Una jam sin votos en 30 días se archiva');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "7a000007-0000-4000-8000-000000000007", "role": "authenticated"}', true);
select throws_ok(format($$ select public.unirse_a_jam(%L) $$, (select v from t where k = 'codigoVieja')), 'RT003', null,
  'A una jam archivada no se entra');
select set_config('request.jwt.claims', '{"sub": "7a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select throws_ok(format($$ select public.crear_votacion(%L, '¿Algo?', '[{"texto": "a"}, {"texto": "b"}]') $$, (select v from t where k = 'vieja')),
  '23514', null, 'Ni se crean votaciones: queda en solo lectura');
select is((select count(*)::int from public.jams where id = (select v::uuid from t where k = 'vieja')), 1, 'Pero quien estaba la sigue viendo');

-- ── Salir ──────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "7a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok(format($$ select public.salir_de_jam(%L) $$, (select v from t where k = 'jam')), 'Ana, la creadora, sale');
reset role;
select is((select user_id::text from public.miembros_jam where jam_id = (select v::uuid from t where k = 'jam') and rol = 'creador'),
  '7a000002-0000-4000-8000-000000000002', 'El rol de creador pasa a quien lleva más tiempo dentro (Bea)');
select is((select count(*)::int from public.votos where user_id = '7a000001-0000-4000-8000-000000000001'), 0, 'Los votos de Ana dejan de contar');

-- ── Borrar la cuenta ───────────────────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "7a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok($$ select public.borrar_mi_cuenta() $$, 'Bea borra su cuenta');
reset role;
select is((select count(*)::int from public.miembros_jam where user_id = '7a000002-0000-4000-8000-000000000002'), 0, 'Ya no es miembro de nada');
select is((select count(*)::int from public.votos where user_id = '7a000002-0000-4000-8000-000000000002'), 0, 'Ni quedan sus votos');
select is((select count(*)::int from public.votaciones where creada_por = '7a000002-0000-4000-8000-000000000002'), 0,
  'Sus votaciones siguen, pero sin su nombre');
select is((select count(*)::int from public.votaciones where id = (select v::uuid from t where k = 'vot')), 1, 'La votación sigue ahí para los demás');
select is((select user_id::text from public.miembros_jam where jam_id = (select v::uuid from t where k = 'jam') and rol = 'creador'),
  '7a000003-0000-4000-8000-000000000003', 'Y la jam pasa a Ciro');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "7a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select lives_ok($$ select public.borrar_mi_cuenta() $$, 'Fede, solo en su jam vieja, borra su cuenta');
reset role;
select is((select count(*)::int from public.jams where id = (select v::uuid from t where k = 'vieja')), 0,
  'Una jam en la que ya no queda nadie se borra');
select is((select count(*)::int from public.jams where creada_por in ('7a000002-0000-4000-8000-000000000002', '7a000006-0000-4000-8000-000000000006')), 0,
  'No queda ninguna jam a nombre de quien borró su cuenta');

select * from finish();
rollback;
