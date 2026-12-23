-- Tests del check-in con QR (migración v2_checkin).

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Ana y Bea tienen la cuenta completa; Ciro no tiene fecha de nacimiento; Dani es propietaria del Café Mercedes Jazz.
insert into auth.users (id, email, raw_user_meta_data) values
  ('c4000001-0000-4000-8000-000000000001', 'ana@example.com',  '{"nombre": "Ana",  "fecha_nacimiento": "1995-01-01"}'),
  ('c4000002-0000-4000-8000-000000000002', 'bea@example.com',  '{"nombre": "Bea",  "fecha_nacimiento": "1996-02-02"}'),
  ('c4000003-0000-4000-8000-000000000003', 'ciro@example.com', '{"nombre": "Ciro"}'),
  ('c4000004-0000-4000-8000-000000000004', 'dani@example.com', '{"nombre": "Dani", "fecha_nacimiento": "1990-04-04"}');
insert into public.miembros_local (local_id, user_id, rol) values
  ('a0000000-0000-4000-8000-000000000001', 'c4000004-0000-4000-8000-000000000004', 'propietario');

-- Más locales: uno sin verificar y varios verificados para llegar al límite de la noche.
insert into public.locales (id, nombre, slug, tipo, direccion, barrio, ubicacion, edad_minima_defecto, estado_verificacion, verificado_en) values
  ('c40000f0-0000-4000-8000-000000000000', 'Sin verificar', 'c4-sin-verificar', 'bar', 'Calle 1, Valencia', 'Russafa',
   extensions.st_setsrid(extensions.st_makepoint(-0.3755, 39.4616), 4326)::extensions.geography, 18, 'pendiente', null),
  ('c40000f5-0000-4000-8000-000000000000', 'Local 5', 'c4-local-5', 'bar', 'Calle 5, Valencia', 'Russafa',
   extensions.st_setsrid(extensions.st_makepoint(-0.3700, 39.4600), 4326)::extensions.geography, 18, 'verificado', now()),
  ('c40000f6-0000-4000-8000-000000000000', 'Local 6', 'c4-local-6', 'bar', 'Calle 6, Valencia', 'Russafa',
   extensions.st_setsrid(extensions.st_makepoint(-0.3710, 39.4610), 4326)::extensions.geography, 18, 'verificado', now()),
  ('c40000f7-0000-4000-8000-000000000000', 'Local 7', 'c4-local-7', 'bar', 'Calle 7, Valencia', 'Russafa',
   extensions.st_setsrid(extensions.st_makepoint(-0.3720, 39.4620), 4326)::extensions.geography, 18, 'verificado', now());

create temporary table t (k text primary key, v text) on commit drop;
grant select, insert, update on t to authenticated, anon;
insert into t select 'jazz', codigo from public.locales_checkin where local_id = 'a0000000-0000-4000-8000-000000000001';
insert into t select 'placeta', codigo from public.locales_checkin where local_id = 'a0000000-0000-4000-8000-000000000002';
insert into t select 'sin', codigo from public.locales_checkin where local_id = 'c40000f0-0000-4000-8000-000000000000';
insert into t select 'l7', codigo from public.locales_checkin where local_id = 'c40000f7-0000-4000-8000-000000000000';

select is((select count(*)::int from public.locales l where not exists (select 1 from public.locales_checkin c where c.local_id = l.id)), 0,
  'Todos los locales tienen su código (también los nuevos)');
select matches((select v from t where k = 'jazz'), '^[a-z0-9]{16}$', 'El código son 16 letras y números');

-- ── Sin cuenta ─────────────────────────────────────────────────────────────
set local role anon;
select throws_ok($$ select public.hacer_checkin('x', 39.4616, -0.3755) $$, '42501', null, 'Sin cuenta no se puede hacer check-in');
select throws_ok($$ select count(*) from public.checkins $$, '42501', null, 'Sin cuenta no se ven los check-ins');
select throws_ok($$ select count(*) from public.locales_checkin $$, '42501', null, 'Ni los códigos');
reset role;

-- ── Ciro: sin fecha de nacimiento ──────────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "c4000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select throws_ok(format($$ select public.hacer_checkin(%L, 39.4616, -0.3755) $$, (select v from t where k = 'jazz')), 'RT013', null,
  'Sin fecha de nacimiento no se puede hacer check-in');

-- ── Ana ────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "c4000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select throws_ok($$ select public.hacer_checkin('noexiste1234', 39.4616, -0.3755) $$, 'RT010', null, 'Un código inventado no vale');
select throws_ok(format($$ select public.hacer_checkin(%L, 39.4616, -0.3755) $$, (select v from t where k = 'sin')), 'RT010', null,
  'El código de un local sin verificar no vale');
select throws_ok(format($$ select public.hacer_checkin(%L, 39.4616, -0.3755) $$, (select v from t where k = 'placeta')), 'RT011', null,
  'Con el código de otro local, estando en este, no vale: hay que estar en ese local');
select throws_ok(format($$ select public.hacer_checkin(%L, 39.4700, -0.3755) $$, (select v from t where k = 'jazz')), 'RT011', null,
  'A 1 km del local no vale');
select throws_ok(format($$ select public.hacer_checkin(%L, null, null) $$, (select v from t where k = 'jazz')), 'RT011', null,
  'Sin posición no vale');

select is((public.hacer_checkin(upper(' ' || (select v from t where k = 'jazz') || ' '), 39.4620, -0.3757)) ->> 'nuevo', 'true',
  'En el local (a unos 50 m), check-in hecho, aunque el código venga en mayúsculas y con espacios');
select is((public.hacer_checkin((select v from t where k = 'jazz'), 39.4616, -0.3755)) ->> 'ya_hecho', 'true',
  'Repetirlo la misma noche no falla: dice que ya está hecho');
select is((public.hacer_checkin((select v from t where k = 'jazz'), 39.4616, -0.3755)) -> 'sellos' ->> 'total', '1',
  'Y no cuenta dos veces');
select is((public.hacer_checkin((select v from t where k = 'jazz'), 39.4616, -0.3755)) -> 'local' ->> 'nombre', 'Café Mercedes Jazz',
  'Devuelve el nombre del local');
select is((select count(*)::int from public.checkins), 1, 'Ana ve su check-in');
select is((select count(*)::int from public.locales_checkin), 0, 'Ana no ve ningún código de local');
select throws_ok($$ insert into public.checkins (user_id, local_id, noche) values ('c4000001-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', current_date) $$,
  '42501', null, 'No se puede apuntar un check-in a mano');
select throws_ok($$ select public.regenerar_codigo_checkin('a0000000-0000-4000-8000-000000000001') $$, '42501', null,
  'Ana no puede cambiar el código de un local que no es suyo');
reset role;

-- Seis locales en la misma noche: el séptimo no.
insert into public.checkins (user_id, local_id, noche)
select 'c4000001-0000-4000-8000-000000000001', l, privado.dia_nocturno(now())
from unnest(array['a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004',
                  'c40000f5-0000-4000-8000-000000000000', 'c40000f6-0000-4000-8000-000000000000']::uuid[]) l;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "c4000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select throws_ok(format($$ select public.hacer_checkin(%L, 39.4620, -0.3720) $$, (select v from t where k = 'l7')), 'RT012', null,
  'El séptimo local de la noche no cuenta');

-- ── Bea no ve los de Ana ───────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "c4000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select count(*)::int from public.checkins), 0, 'Bea no ve los check-ins de Ana');
select is((public.mis_sellos()) ->> 'total', '0', 'Y sus sellos están a cero');
select is((public.hacer_checkin((select v from t where k = 'l7'), 39.4620, -0.3720)) ->> 'nuevo', 'true',
  'Bea sí puede hacer check-in en el Local 7: el límite es por persona');

-- ── Dani, propietaria ──────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "c4000004-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select is((select array_agg(local_id::text) from public.locales_checkin), array['a0000000-0000-4000-8000-000000000001'],
  'Dani ve solo el código de su local');
insert into t select 'nuevo', public.regenerar_codigo_checkin('a0000000-0000-4000-8000-000000000001');
select isnt((select v from t where k = 'nuevo'), (select v from t where k = 'jazz'), 'Dani puede cambiar el código');
select is((select codigo from public.locales_checkin), (select v from t where k = 'nuevo'), 'Y el nuevo es el que vale');

-- El código viejo ya no vale.
select set_config('request.jwt.claims', '{"sub": "c4000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok(format($$ select public.hacer_checkin(%L, 39.4616, -0.3755) $$, (select v from t where k = 'jazz')), 'RT010', null,
  'Con el código viejo ya no se hace check-in');

-- ── Borrar la cuenta ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "c4000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok($$ select public.borrar_mi_cuenta() $$, 'Ana borra su cuenta');
reset role;
select is((select count(*)::int from public.checkins where user_id = 'c4000001-0000-4000-8000-000000000001'), 0,
  'Sus check-ins se borran con ella');
select is((select count(*)::int from public.checkins where user_id = 'c4000002-0000-4000-8000-000000000002'), 1,
  'Los de Bea siguen');

select * from finish();
rollback;
