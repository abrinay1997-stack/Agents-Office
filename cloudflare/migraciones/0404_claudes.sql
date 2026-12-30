-- Cada agente con su Claude (30 dic 2026, docs/plan-claudes-por-agente-2026-12-30.md).
-- agente_claude: cómo hace sus trabajos cada agente. Sin fila = por API, como siempre. El token de su tarea programada va CIFRADO (lib/cifrado.js, atado al agente) y nunca sale en una respuesta.
create table if not exists agente_claude (
  agente text primary key,
  forma text not null default 'api' check (forma in ('api','ronda','momento')),
  cuenta text not null default '',          -- el nombre de la conexión de Claude, ChatGPT o Grok que hace sus trabajos
  trig text,                                -- trig_…: la dirección se arma con esto; nunca se llama a otra
  token_cifrado text,
  modelo_claude text not null default '',   -- recordatorio: el modelo de verdad se elige en la tarea programada
  modelo_chat text not null default '',     -- con qué conversa (siempre por API); vacío = el de siempre
  pide_si integer not null default 1,       -- antes de enviar, publicar, pagar o borrar
  rechazo text,                             -- por qué Claude no aceptó el último disparo; con esto puesto no se dispara más hasta guardar o probar
  espera_hasta integer not null default 0,  -- tras un 429
  dia text not null default '', disparos integer not null default 0,
  prueba_at integer, probada_at integer,    -- «Probar ahora»: cuándo se disparó y cuándo contestó
  actualizado integer not null default 0
);
-- El permiso «Trabajar» del conector: como mcp_total, vive aparte porque el alcance de mcp_tokens lleva un CHECK. Sin esta tabla la conexión solo lee.
create table if not exists mcp_trabajar (
  familia text primary key,
  user_id text not null,
  at integer not null
);
