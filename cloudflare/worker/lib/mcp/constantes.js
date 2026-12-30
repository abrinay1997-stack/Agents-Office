// Constantes puras del conector MCP (sin imports: las usan tokens.js —que lib/equipo.js y lib/sesion.js importan— y config.js).

/** De menos a más poder. `lectura` mira; `trabajar` además hace los trabajos de los agentes puestos en esa conexión (dominios/trabajo.js: tomar, preguntar y entregar); `oficina` escribe sin gastar; `gasto` además puede PREPARAR un gasto (el segundo paso es de una persona: lib/mcp/registro.js);
 *  `total` usa la oficina entera como el administrador que lo dio, con los permisos de Ajustes → IA conectada (lib/mcp/total/). */
export const ALCANCES = Object.freeze(['lectura', 'trabajar', 'oficina', 'gasto', 'total']);
/** Los que se guardan en mcp_tokens.alcance (su CHECK no admite otro): «total» es una fila en mcp_total sobre uno de estos, y «trabajar», una en mcp_trabajar sobre «lectura». */
export const ALCANCES_GUARDADOS = Object.freeze(['lectura', 'oficina', 'gasto']);
export const ALCANCE_POR_DEFECTO = 'lectura';
export const nivelDe = (a) => ALCANCES.indexOf(a);

// Las direcciones de vuelta de Grok (exactas, con su barra final). El 25 dic 2026 Grok Bot dijo que la suya es la de grok.com; las de cursor.com son las que el soporte de Grok Bot
// publicó para el mismo registro (https://forum.cursor.com/t/171877). En localhost ya entra por la regla de siempre.
export const VUELTAS_GROK = Object.freeze(['https://grok.com/connectors-oauth-exchange-code/', 'https://www.cursor.com/agents/mcp/oauth/callback', 'https://www.cursor.com/bot/mcp/oauth/callback']);
export const ORIGENES_GROK = Object.freeze([...new Set(VUELTAS_GROK.map((u) => new URL(u).origin))]);
/** ChatGPT (30 dic 2026): la dirección fija y la que lleva el id de cada conexión (developers.openai.com/plugins/build/auth). Sin probar todavía contra ChatGPT real. */
export const VUELTA_CHATGPT = 'https://chatgpt.com/connector_platform_oauth_redirect', VUELTA_CHATGPT_ID = /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{4,100}$/;

export const VIDA_ACCESO_MS = 60 * 60 * 1000;              // el testigo de acceso vale 1 hora
export const VIDA_RENOVACION_MS = 30 * 24 * 3600 * 1000;   // el de renovación, 30 días desde la última vez que se rotó
export const VIDA_MAX_FAMILIA_MS = 180 * 24 * 3600 * 1000; // y una conexión no vive más de 180 días sin que una persona la vuelva a aprobar
export const VIDA_CODIGO_MS = 60 * 1000;                   // el código de autorización vale un minuto
export const TOPE_SALIDA = 20_000;                          // caracteres que devuelve una herramienta de fábrica (el dueño lo sube en Ajustes → Límites: letrasIa)
export const TOPE_CUERPO_MCP = 64_000;                      // bytes de una petición JSON-RPC
export const TOPE_CUERPO_TOTAL = 6_000_000;                 // …y de una conexión con acceso total (sube archivos en base64)
export const TOPE_CUERPO_OAUTH = 8_000;                     // bytes del registro, del token y del formulario de permiso
export const MAX_REGISTROS_HORA = 200;                      // clientes nuevos por hora, en total
export const MAX_REGISTROS_MINUTO_IP = 10;
export const MAX_REGISTROS_HORA_IP = 60;                    // por IP y hora: las IPs de salida de Anthropic las comparte mucha gente; aun así una sola no agota el cupo global
// Cuántas escrituras por conexión y cuántas letras devuelve una herramienta: Ajustes → Límites (limites-campos.mjs).

