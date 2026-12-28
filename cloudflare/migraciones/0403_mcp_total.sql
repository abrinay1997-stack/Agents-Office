-- «Acceso total» del conector MCP (28 dic 2026, pedido por el dueño): las conexiones a las que un administrador les dio todo.
-- Vive APARTE de mcp_tokens a propósito: `alcance` allí lleva un CHECK con tres valores y SQLite no deja cambiarlo sin rehacer la tabla. Así, además, volver a una versión anterior del
-- Worker (o no haber aplicado esto) deja cada conexión con el alcance que ya tenía: falla hacia MENOS poder.
create table if not exists mcp_total (
  familia text primary key,          -- la conexión (mcp_tokens.familia)
  user_id text not null,             -- quién se lo dio
  at integer not null                -- cuándo (ms)
);
