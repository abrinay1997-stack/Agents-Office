-- Conectores que piden INICIAR SESIÓN (OAuth 2.1 con PKCE) en vez de una llave fija (23 dic 2026): el acceso dura poco y la oficina lo renueva sola.
-- El acceso vigente sigue en conectores_extra.token_cifrado, donde ya lo leen los agentes; aquí va lo que hace falta para renovarlo. Todo secreto va cifrado (lib/cifrado.js).
--   ida_*          la vuelta que se espera del servicio mientras la persona da su permiso (10 minutos; un solo uso)
--   sesion_cifrada la dirección donde se renueva, el cliente registrado y la llave de renovación
--   expira         cuándo deja de servir el acceso (ms); null si el servicio no lo dijo
--   estado         conectado | caducado (hay que volver a iniciar sesión)
--   candado        hasta cuándo (ms) alguien está renovando: la llave de renovación se gasta al usarla, dos a la vez perderían la conexión
create table if not exists conectores_oauth (
  nombre text primary key,
  ida_hash text,
  ida_cifrada text,
  ida_usuario text,
  ida_expira integer,
  sesion_cifrada text,
  expira integer,
  estado text,
  candado integer not null default 0,
  updated_at text not null
);
create index if not exists conectores_oauth_ida on conectores_oauth(ida_hash);
