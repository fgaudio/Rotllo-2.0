-- Rotllo · quita la jam del prototipo antiguo (APK 0.6.0 y web rotllo-boceto)
--
-- El 16 de diciembre de 2026 se aplicaron a mano en el Supabase real unas tablas y funciones de
-- jam que no salen de este repositorio (migraciones v2_jams_compartidas y v3_jams_limite_aparte).
-- Chocan con la jam de verdad (20261218171315_v2_jam.sql, docs/jam.md): mismo nombre de tabla
-- `jams` y de función `privado.es_miembro_jam`. No tenían datos.
--
-- Todo va con `if exists`: en una base de datos creada desde este repositorio no hace nada.
-- La Edge Function `jam-publica` del prototipo se borra aparte (no es SQL).

-- Funciones públicas del prototipo
drop function if exists public.cerrar_votacion_jam(uuid);
drop function if exists public.crear_invitacion_jam(uuid, timestamptz);
drop function if exists public.crear_jam(text, timestamptz, jsonb, text);
drop function if exists public.detalle_jam(uuid);
drop function if exists public.jam_web_limite(text, text, text);
drop function if exists public.jam_web_resumen(text, text, text);
drop function if exists public.jam_web_votar(text, uuid, text, text, text);
drop function if exists public.proponer_en_jam(uuid, jsonb);
drop function if exists public.revocar_invitaciones_jam(uuid);
drop function if exists public.unirse_jam_por_token(text, text);
drop function if exists public.votar_jam(uuid, uuid);

-- Funciones de ayuda del prototipo
drop function if exists privado.jam_abierta(uuid);
drop function if exists privado.jam_de_token(text);
drop function if exists privado.resumen_jam(uuid, text);
drop function if exists privado.limitar(text, integer, integer);
drop function if exists privado.contar_pedido(text, integer, integer);

-- Tablas del prototipo (con sus reglas, y fuera de Realtime). `jams` y la ayuda
-- `privado.es_miembro_jam` se quitan solo si son las del prototipo: se reconocen porque
-- existe `jam_miembros`, que la jam nueva no tiene.
do $$
begin
  if to_regclass('public.jam_miembros') is not null then
    drop table if exists public.jam_votos, public.jam_opciones, public.jam_invitaciones,
      public.jam_miembros, public.jams cascade;
    drop function if exists privado.es_miembro_jam(uuid) cascade;
  end if;
end
$$;

drop table if exists public.limites_pedidos;
