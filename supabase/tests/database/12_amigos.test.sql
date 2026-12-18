-- Tests de amigos: solicitudes, bloqueos, enlace personal, invitaciones a jams y perfiles privados
-- (migración v2_amigos).

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('8a000001-0000-4000-8000-000000000001', 'ana@example.com',  '{"nombre": "Ana",  "fecha_nacimiento": "1995-01-01"}'),
  ('8a000002-0000-4000-8000-000000000002', 'bea@example.com',  '{"nombre": "Bea",  "fecha_nacimiento": "1996-02-02"}'),
  ('8a000003-0000-4000-8000-000000000003', 'ciro@example.com', '{"nombre": "Ciro", "fecha_nacimiento": "1997-03-03"}'),
  ('8a000004-0000-4000-8000-000000000004', 'dani@example.com', '{"fecha_nacimiento": "1998-04-04"}'),
  ('8a000005-0000-4000-8000-000000000005', 'eva@example.com',  '{"nombre": "Eva",  "fecha_nacimiento": "1999-05-05"}'),
  ('8a000006-0000-4000-8000-000000000006', 'fede@example.com', '{"nombre": "Fede", "fecha_nacimiento": "1994-06-06"}');

update public.perfiles set username = 'ana_v' where id = '8a000001-0000-4000-8000-000000000001';
update public.perfiles set username = 'bea' where id = '8a000002-0000-4000-8000-000000000002';
update public.perfiles set username = 'ciro' where id = '8a000003-0000-4000-8000-000000000003';
update public.perfiles set username = 'fede' where id = '8a000006-0000-4000-8000-000000000006';

create temporary table t (k text primary key, v text) on commit drop;
grant select, insert, update on t to authenticated, anon;

-- ── Los perfiles ya no se pueden listar ────────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.perfiles), 1, 'Con cuenta solo ves tu perfil, no el de todo el mundo');
select is((select count(*)::int from public.perfiles where username = 'ana_v'), 0, 'Ni se puede buscar a alguien por la API');

-- ── Pedir amistad por @usuario ─────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.pedir_amistad(' @Bea '), 'pendiente', 'Ana pide amistad a @bea (con @, espacios y mayúsculas)');
select is(public.pedir_amistad('bea'), 'pendiente', 'Pedirla dos veces no crea otra');
select is((select count(*)::int from public.amistades), 1, 'Ana ve su solicitud');
select is((select relacion from public.mis_amigos()), 'enviada', 'Para Ana es una solicitud enviada');
select throws_ok($$ select public.pedir_amistad('no_existe') $$, 'RT010', null, 'Un usuario que no existe da RT010');
select throws_ok($$ select public.pedir_amistad('ana_v') $$, '23514', null, 'No te puedes pedir amistad');
select throws_ok($$ insert into public.amistades (de, para, estado) values ('8a000001-0000-4000-8000-000000000001', '8a000003-0000-4000-8000-000000000003', 'aceptada') $$,
  '42501', null, 'No se puede escribir en amistades sin pasar por las funciones');

select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.amistades), 0, 'Ciro no ve las amistades de otros');
select is((select count(*)::int from public.mis_amigos()), 0, 'Ni salen en sus listas');

select set_config('request.jwt.claims', '{"sub": "8a000004-0000-4000-8000-000000000004", "role": "authenticated"}', true);
select throws_ok($$ select public.pedir_amistad('bea') $$, 'RT002', null, 'Sin nombre no se pide amistad');

select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select relacion from public.mis_amigos()), 'recibida', 'Para Bea es una solicitud recibida');
select is((select nombre from public.mis_amigos()), 'Ana', 'Con el nombre de quien la pide');
select is((select count(*)::int from public.perfiles where id = '8a000001-0000-4000-8000-000000000001'), 1,
  'Con una solicitud de por medio, Bea ve el perfil de Ana');
select is(public.pedir_amistad('ana_v'), 'aceptada', 'Si Bea se la pide a Ana, quedan como amigas');
reset role;
select is((select count(*)::int from public.amistades where '8a000002-0000-4000-8000-000000000002' in (de, para)), 1,
  'Sigue habiendo una sola fila para la pareja');

-- Quitar y volver a ser amigas, ahora aceptando
set local role authenticated;
select lives_ok($$ select public.quitar_amistad('8a000001-0000-4000-8000-000000000001') $$, 'Bea quita a Ana');
select is((select count(*)::int from public.amistades), 0, 'Ya no son amigas');
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is((select count(*)::int from public.mis_amigos()), 0, 'Ana tampoco la ve');
select is(public.pedir_amistad('bea'), 'pendiente', 'Ana se la vuelve a pedir');
select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select lives_ok($$ select public.responder_amistad('8a000001-0000-4000-8000-000000000001', true) $$, 'Bea acepta');
select is((select relacion from public.mis_amigos()), 'amigo', 'Ahora son amigas');
select throws_ok($$ select public.responder_amistad('8a000001-0000-4000-8000-000000000001', true) $$, 'P0002', null,
  'Una solicitud ya respondida no se responde otra vez');

-- ── Enlace personal ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
insert into t values ('enlace', public.mi_enlace_amistad());
select matches((select v from t where k = 'enlace'), '^[A-Za-z0-9]{12}$', 'El enlace de Ciro tiene 12 letras y números');
select is(public.mi_enlace_amistad(), (select v from t where k = 'enlace'), 'Pedirlo otra vez da el mismo');
select is((select es_yo from public.ver_enlace_amistad((select v from t where k = 'enlace'))), true, 'Ciro sabe que es su enlace');

reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select is((select nombre from public.ver_enlace_amistad((select v from t where k = 'enlace'))), 'Ciro', 'Sin sesión, el enlace enseña el nombre');
select is((select es_yo from public.ver_enlace_amistad((select v from t where k = 'enlace'))), false, 'Y no es tuyo');
select throws_ok($$ select public.pedir_amistad_por_enlace('AAAAAAAAAAAA') $$, '42501', null, 'Sin sesión no se pide amistad');
select throws_ok($$ select count(*) from public.amistades $$, '42501', null, 'Sin sesión no se lee nada de amistades');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select is(public.pedir_amistad_por_enlace((select v from t where k = 'enlace')), 'pendiente', 'Eva abre el enlace y pide amistad a Ciro');
select is((select estado from public.ver_enlace_amistad((select v from t where k = 'enlace'))), 'pendiente', 'El enlace sabe que ya la pidió');
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok($$ select public.responder_amistad('8a000005-0000-4000-8000-000000000005', false) $$, 'Ciro la rechaza');
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select is((select count(*)::int from public.amistades), 0, 'Rechazada, ya no existe');

select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
insert into t values ('enlace2', public.nuevo_enlace_amistad());
select isnt((select v from t where k = 'enlace2'), (select v from t where k = 'enlace'), 'Ciro cambia su enlace');
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select is((select count(*)::int from public.ver_enlace_amistad((select v from t where k = 'enlace'))), 0, 'El enlace viejo ya no enseña nada');
select throws_ok(format($$ select public.pedir_amistad_por_enlace(%L) $$, (select v from t where k = 'enlace')), 'RT003', null,
  'Ni sirve para pedir amistad');
select is((select count(*)::int from public.enlaces_amistad), 0, 'Eva no ve el enlace de Ciro en la tabla');

-- ── Bloquear ───────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "8a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select is(public.pedir_amistad('ciro'), 'pendiente', 'Fede pide amistad a Ciro');
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok($$ select public.bloquear('8a000006-0000-4000-8000-000000000006') $$, 'Ciro bloquea a Fede');
select is((select count(*)::int from public.mis_amigos()), 0, 'La solicitud desaparece');
select is((select username from public.mis_bloqueados()), 'fede', 'Ciro lo ve en sus bloqueados');
select throws_ok($$ select public.pedir_amistad('fede') $$, 'RT011', null, 'Ciro no puede pedirle amistad mientras lo tenga bloqueado');

select set_config('request.jwt.claims', '{"sub": "8a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select is((select count(*)::int from public.bloqueos), 0, 'Fede no ve que le han bloqueado');
select throws_ok($$ select public.pedir_amistad('ciro') $$, 'RT010', 'No hay nadie con ese usuario',
  'Fede no puede pedirle amistad, y el error es el mismo que si no existiera');
select is((select count(*)::int from public.ver_enlace_amistad((select v from t where k = 'enlace2'))), 0,
  'El enlace de Ciro, para Fede, es como si no existiera');
select throws_ok(format($$ select public.pedir_amistad_por_enlace(%L) $$, (select v from t where k = 'enlace2')), 'RT003',
  'Este enlace ya no funciona', 'Y el error es el de un enlace caducado');
select is((select count(*)::int from public.perfiles where id = '8a000003-0000-4000-8000-000000000003'), 0, 'Ni ve su perfil');

select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok($$ select public.desbloquear('8a000006-0000-4000-8000-000000000006') $$, 'Ciro lo desbloquea');
select is((select count(*)::int from public.mis_bloqueados()), 0, 'Ya no está bloqueado');
select set_config('request.jwt.claims', '{"sub": "8a000006-0000-4000-8000-000000000006", "role": "authenticated"}', true);
select is(public.pedir_amistad('ciro'), 'pendiente', 'Fede ya puede volver a pedírsela');

-- ── Invitar a amigos a una jam ─────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into t select 'cena', (j).id::text from (select public.crear_jam('Cena') j) x;
select is(public.invitar_a_jam((select v::uuid from t where k = 'cena'),
  array['8a000002-0000-4000-8000-000000000002', '8a000003-0000-4000-8000-000000000003']::uuid[]), 1,
  'Ana invita a Bea y a Ciro, pero solo Bea es su amiga');
select is(public.invitar_a_jam((select v::uuid from t where k = 'cena'), array['8a000002-0000-4000-8000-000000000002']::uuid[]), 0,
  'Invitarla otra vez no hace nada');

select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.mis_invitaciones_jam()), 0, 'Ciro no tiene invitaciones');
select throws_ok(format($$ select public.invitar_a_jam(%L, array[]::uuid[]) $$, (select v from t where k = 'cena')), '42501', null,
  'Quien no está en la jam no invita');

select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is((select titulo from public.mis_invitaciones_jam()), 'Cena', 'Bea ve la invitación en la pestaña Jam');
select is((select de_nombre from public.mis_invitaciones_jam()), 'Ana', 'Y quién la invita');
select is((select count(*)::int from public.jams), 0, 'Pero aún no ve la jam por dentro');
select is(public.responder_invitacion_jam((select v::uuid from t where k = 'cena'), true), (select v::uuid from t where k = 'cena'),
  'Bea acepta y entra');
select is((select count(*)::int from public.mis_invitaciones_jam()), 0, 'La invitación desaparece');
select is((select count(*)::int from public.jams), 1, 'Y ya ve la jam');

-- Rechazar
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into t select 'brunch', (j).id::text from (select public.crear_jam('Brunch') j) x;
select is(public.invitar_a_jam((select v::uuid from t where k = 'brunch'), array['8a000002-0000-4000-8000-000000000002']::uuid[]), 1,
  'Ana invita a Bea al brunch');
select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.responder_invitacion_jam((select v::uuid from t where k = 'brunch'), false), null, 'Bea dice que no');
reset role;
select is((select count(*)::int from public.miembros_jam where jam_id = (select v::uuid from t where k = 'brunch')), 1, 'Y no entra');
select is((select count(*)::int from public.invitaciones_jam where jam_id = (select v::uuid from t where k = 'brunch')), 0, 'La invitación se borra');

-- Llena
update public.jams set max_miembros = 2 where id = (select v::uuid from t where k = 'brunch');
insert into public.miembros_jam (jam_id, user_id) values ((select v::uuid from t where k = 'brunch'), '8a000003-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is(public.invitar_a_jam((select v::uuid from t where k = 'brunch'), array['8a000002-0000-4000-8000-000000000002']::uuid[]), 1,
  'Ana vuelve a invitar a Bea');
select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok(format($$ select public.responder_invitacion_jam(%L, true) $$, (select v from t where k = 'brunch')), 'RT005', null,
  'Con la jam llena, aceptar la invitación no deja entrar');

-- En una jam a la vez, se ve el perfil
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.perfiles where id = '8a000001-0000-4000-8000-000000000001'), 1,
  'Ciro ve el perfil de Ana porque están en el brunch');

-- Expulsado: la invitación no le vuelve a meter
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select is(public.pedir_amistad('ana_v'), 'pendiente', 'Eva pide amistad a Ana');
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok($$ select public.responder_amistad('8a000005-0000-4000-8000-000000000005', true) $$, 'Ana acepta');
select is(public.invitar_a_jam((select v::uuid from t where k = 'cena'), array['8a000005-0000-4000-8000-000000000005']::uuid[]), 1,
  'Ana invita a Eva a la cena');
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select lives_ok(format($$ select public.responder_invitacion_jam(%L, true) $$, (select v from t where k = 'cena')), 'Eva entra');
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select lives_ok(format($$ select public.expulsar_de_jam(%L, '8a000005-0000-4000-8000-000000000005') $$, (select v from t where k = 'cena')),
  'Ana expulsa a Eva');
select is(public.invitar_a_jam((select v::uuid from t where k = 'cena'), array['8a000005-0000-4000-8000-000000000005']::uuid[]), 0,
  'A una persona expulsada no se la puede invitar');
reset role;
insert into public.invitaciones_jam (jam_id, para, de)
values ((select v::uuid from t where k = 'cena'), '8a000005-0000-4000-8000-000000000005', '8a000001-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select throws_ok(format($$ select public.responder_invitacion_jam(%L, true) $$, (select v from t where k = 'cena')), 'RT004', null,
  'Y aunque tuviera una invitación, no vuelve a entrar');

-- Bloquear borra las invitaciones entre los dos
select set_config('request.jwt.claims', '{"sub": "8a000001-0000-4000-8000-000000000001", "role": "authenticated"}', true);
insert into t select 'tapas', (j).id::text from (select public.crear_jam('Tapas') j) x;
select is(public.invitar_a_jam((select v::uuid from t where k = 'tapas'), array['8a000005-0000-4000-8000-000000000005']::uuid[]), 1,
  'Ana invita a Eva a las tapas');
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select lives_ok($$ select public.bloquear('8a000001-0000-4000-8000-000000000001') $$, 'Eva bloquea a Ana');
select is((select count(*)::int from public.mis_invitaciones_jam()), 0, 'Sus invitaciones desaparecen');
select is((select count(*)::int from public.mis_amigos()), 0, 'Y la amistad también');

-- Salir de la jam borra las invitaciones que habías enviado
select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.pedir_amistad('ciro'), 'pendiente', 'Bea pide amistad a Ciro');
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select lives_ok($$ select public.responder_amistad('8a000002-0000-4000-8000-000000000002', true) $$, 'Ciro acepta');
select set_config('request.jwt.claims', '{"sub": "8a000002-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select is(public.invitar_a_jam((select v::uuid from t where k = 'cena'), array['8a000003-0000-4000-8000-000000000003']::uuid[]), 1,
  'Bea invita a Ciro a la cena');
select lives_ok(format($$ select public.salir_de_jam(%L) $$, (select v from t where k = 'cena')), 'Bea sale de la cena');
select set_config('request.jwt.claims', '{"sub": "8a000003-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select is((select count(*)::int from public.mis_invitaciones_jam()), 0, 'La invitación de Bea ya no le sale a Ciro');

-- ── Borrar la cuenta ───────────────────────────────────────────────────────
select lives_ok($$ select public.borrar_mi_cuenta() $$, 'Ciro borra su cuenta');
reset role;
select is((select count(*)::int from public.amistades where '8a000003-0000-4000-8000-000000000003' in (de, para)), 0,
  'No quedan sus amistades ni solicitudes');
select is((select count(*)::int from public.bloqueos where '8a000003-0000-4000-8000-000000000003' in (quien, bloqueado)), 0, 'Ni bloqueos');
select is((select count(*)::int from public.enlaces_amistad where user_id = '8a000003-0000-4000-8000-000000000003'), 0, 'Ni su enlace');
select is((select count(*)::int from public.invitaciones_jam where '8a000003-0000-4000-8000-000000000003' in (de, para)), 0, 'Ni invitaciones');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "8a000005-0000-4000-8000-000000000005", "role": "authenticated"}', true);
select lives_ok($$ select public.borrar_mi_cuenta() $$, 'Eva, que había bloqueado a Ana, borra su cuenta');
reset role;
select is((select count(*)::int from public.bloqueos where '8a000005-0000-4000-8000-000000000005' in (quien, bloqueado)), 0,
  'Y sus bloqueos se borran');

select * from finish();
rollback;
