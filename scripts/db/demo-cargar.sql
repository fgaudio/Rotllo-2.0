-- Datos de DEMO para probar la app (feed, mapa, ficha, jam). Se puede ejecutar en el Supabase real.
--   · 8 locales de Valencia con «(demo)» en el nombre, verificados.
--   · 30 planes publicados durante las próximas 4 semanas (7 por semana y un taller cada dos), a horas de Valencia.
-- Todo lleva IDs que empiezan por d0000000 / d1…: se puede volver a ejecutar cuando caduquen las
-- fechas (borra los planes de demo y los vuelve a crear) y scripts/db/demo-borrar.sql lo quita todo.
-- Antes del lanzamiento: ejecutar demo-borrar.sql.

insert into public.locales (id, nombre, slug, tipo, descripcion, direccion, barrio, ubicacion, edad_minima_defecto, estado_verificacion, verificado_en)
select v.id::uuid, v.nombre, v.slug, v.tipo::public.tipo_local, v.descripcion, v.direccion, v.barrio,
       extensions.st_setsrid(extensions.st_makepoint(v.lng, v.lat), 4326)::extensions.geography, v.edad, 'verificado', now()
from (values
  ('d0000000-0000-4000-8000-000000000001', 'Café Jazz Russafa (demo)', 'demo-cafe-jazz-russafa', 'bar', 'Jazz en directo y cócteles de siempre.', 'Carrer de Sueca 27, Valencia', 'Russafa', 39.4616, -0.3755, 18),
  ('d0000000-0000-4000-8000-000000000002', 'La Placeta (demo)', 'demo-la-placeta', 'bar', 'Terraza en el corazón del Carmen.', 'Plaça del Tossal 3, Valencia', 'el Carmen', 39.4766, -0.3798, 18),
  ('d0000000-0000-4000-8000-000000000003', 'Sala Marina (demo)', 'demo-sala-marina', 'discoteca', 'Electrónica junto al mar.', 'Moll de la Duana, Valencia', 'la Marina', 39.4589, -0.3268, 21),
  ('d0000000-0000-4000-8000-000000000004', 'Vóley Malva-rosa (demo)', 'demo-voley-malvarrosa', 'actividad', 'Partidos abiertos en la playa.', 'Passeig Marítim de la Malva-rosa, Valencia', 'la Malva-rosa', 39.4783, -0.3237, 18),
  ('d0000000-0000-4000-8000-000000000005', 'Taberna Benimaclet (demo)', 'demo-taberna-benimaclet', 'bar', 'Juegos de mesa, cañas y gente nueva.', 'Carrer de Murta 5, Valencia', 'Benimaclet', 39.4862, -0.3600, 18),
  ('d0000000-0000-4000-8000-000000000006', 'Mercado Colón (demo)', 'demo-mercado-colon', 'bar', 'Vermut, tapas y música bajo el hierro modernista.', 'Carrer de Jorge Juan 19, Valencia', 'l''Eixample', 39.4697, -0.3678, 18),
  ('d0000000-0000-4000-8000-000000000007', 'Estudio Cabanyal (demo)', 'demo-estudio-cabanyal', 'actividad', 'Talleres creativos para todos.', 'Carrer de la Reina 120, Valencia', 'el Cabanyal', 39.4672, -0.3312, 18),
  ('d0000000-0000-4000-8000-000000000008', 'Karaoke Ruzafa (demo)', 'demo-karaoke-ruzafa', 'bar', 'Micro abierto toda la noche.', 'Carrer de Cuba 8, Valencia', 'Russafa', 39.4598, -0.3741, 18)
) as v(id, nombre, slug, tipo, descripcion, direccion, barrio, lat, lng, edad)
on conflict (id) do update set nombre = excluded.nombre, estado_verificacion = 'verificado';

-- Los planes de demo se vuelven a crear con fechas desde hoy.
delete from public.planes where id::text like 'd1%';

with plantillas (n, local_n, categoria, titulo, descripcion, dow, hora, gratis, precio, estilo, color) as (values
  (1, 1, 'musica-en-directo', 'Jam de jazz', 'Músicos de la casa y micro abierto para quien se anime. Entra, pide algo y escucha.', 4, '22:00', false, 500, 'cinta', 'azul'),
  (2, 2, 'bar-y-tardeo', 'Vermut y vinilos', 'Vermut de grifo y sesión de vinilos en la terraza. Quédate el rato que quieras.', 6, '13:00', true, null, 'inicial', 'amarillo'),
  (3, 3, 'fiesta', 'Techno en la Marina', 'Sesión larga junto al mar con tres DJ residentes. Abre a medianoche.', 5, '23:59', false, 1500, 'serie', 'violeta'),
  (4, 4, 'deporte', 'Vóley en la playa', 'Partidos mixtos para todos los niveles. Se hacen equipos al llegar.', 0, '11:00', true, null, 'cinta', 'turquesa'),
  (5, 5, 'social', 'Catan y cañas', 'Mesas de juegos para conocer gente. Te explicamos las reglas.', 3, '20:30', true, null, 'inicial', 'rosa'),
  (6, 6, 'gastro', 'Vermut + DJ en el mercado', 'Tapas, vermut y un DJ suave para la tarde del sábado.', 6, '19:15', false, 300, 'serie', 'rojo'),
  (7, 8, 'social', 'Karaoke battle', 'Por equipos y con premio para la mejor canción. Apúntate en la barra.', 5, '22:30', true, null, 'cinta', 'papel'),
  (8, 7, 'talleres', 'Taller de cerámica', 'Dos horas con barro y una copa de vino. Te llevas tu pieza.', 2, '19:00', false, 2500, 'inicial', 'turquesa')
), semanas (s) as (select generate_series(0, 3)),
hoy as (select (now() at time zone 'Europe/Madrid')::date as d)
insert into public.planes (id, local_id, categoria_id, titulo, descripcion, empieza_en, es_gratis, precio_desde_centimos, estado, publicado_en, cartel)
select
  ('d1000000-0000-4000-8000-' || lpad((p.n * 10 + s.s)::text, 12, '0'))::uuid,
  ('d0000000-0000-4000-8000-' || lpad(p.local_n::text, 12, '0'))::uuid,
  (select c.id from public.categorias c where c.slug = p.categoria),
  p.titulo,
  p.descripcion,
  ((hoy.d + ((p.dow - extract(dow from hoy.d)::int + 7) % 7) + s.s * 7) + p.hora::time) at time zone 'Europe/Madrid',
  p.gratis,
  p.precio,
  'publicado',
  now(),
  jsonb_build_object('estilo', p.estilo, 'color', p.color)
from plantillas p cross join semanas s cross join hoy
where p.n <> 8 or s.s % 2 = 0; -- el taller, cada dos semanas
