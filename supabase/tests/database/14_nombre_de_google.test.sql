-- Entrar con Google no pone el nombre de la cuenta como nombre visible.
begin;
select plan(2);

insert into auth.users (id, email, raw_user_meta_data) values
  ('14111111-1111-4111-8111-111111111111', 'google@example.com', '{"name": "Nombre Apellido"}'),
  ('14222222-2222-4222-8222-222222222222', 'propio@example.com', '{"nombre": "Vero"}');

select is((select nombre_visible from public.perfiles where id = '14111111-1111-4111-8111-111111111111'), null,
  'el "name" de Google no se copia');
select is((select nombre_visible from public.perfiles where id = '14222222-2222-4222-8222-222222222222'), 'Vero',
  'un "nombre" nuestro sí');

select * from finish();
rollback;
