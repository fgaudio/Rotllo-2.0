-- Quita todos los datos de DEMO de scripts/db/demo-cargar.sql (antes del lanzamiento).
-- Al borrar los locales se borran también sus planes, favoritos y fotos (on delete cascade).
delete from public.planes where id::text like 'd1%';
delete from public.locales where id::text like 'd0000000-%';
