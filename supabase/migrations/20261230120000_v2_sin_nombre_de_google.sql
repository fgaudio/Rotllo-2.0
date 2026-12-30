-- Al registrarse con Google, Supabase trae el nombre completo de la cuenta en "name". No se copia
-- al perfil: el nombre visible lo elige cada persona y la app se lo pide antes de entrar en una jam.
-- Solo se respeta "nombre", que es un dato nuestro.
create or replace function privado.crear_perfil_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre_visible)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'nombre', ''), 50), ''));
  insert into public.perfiles_privados (id, fecha_nacimiento)
  values (new.id, (new.raw_user_meta_data ->> 'fecha_nacimiento')::date);
  return new;
end
$$;
