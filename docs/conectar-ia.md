# Conectar tu IA a la oficina (9 oct 2026)

Hay dos formas. **Por internet** (Claude, Grok u otra IA, contra `https://oficina.panaclaw.com/mcp`; se maneja en Ajustes → Conectar Claude) y **en esta computadora** (`oficina-mcp.mjs`, lo que sigue después de esta sección).

## Acceso total (28 dic 2026)

Una conexión por internet puede tener cuatro permisos: solo leer, leer y escribir, preparar un gasto, o **acceso total**. Con acceso total la IA usa la oficina entera en tu nombre: aprueba, publica, responde a clientes, crea y enciende campañas, genera, borra, cambia ajustes y límites, y hace el trabajo de cualquier agente.

**Encenderlo:** Ajustes → Conectar Claude → «Dar acceso total» en esa conexión. Vale al instante y se quita en el mismo sitio. Después abre un chat nuevo en Claude para que vea las herramientas. Las conexiones que no toques siguen igual.

**Qué hace sola y qué te pregunta:** Ajustes → IA conectada. Son cinco permisos (publicar y responder, gastar en anuncios, gastar en el Estudio, borrar, cambiar ajustes) y cada uno puede estar en:

- **Sí, si se lo confirmo en el chat** (de fábrica): la oficina no hace nada la primera vez; le dice a la IA qué es y cuánto cuesta para que te lo enseñe. Con tu sí, la repite. Vale 30 minutos y una vez, y si la cifra sube te vuelve a preguntar.
- **Sí, sin preguntarme.**
- **No.**

Tres cosas preguntan siempre: vaciar la papelera del Estudio, reemplazar una nota del Cerebro al subir un documento y cualquier función nueva sin clasificar.

**Lo que hay que saber:** quien le dice a la oficina «el dueño dijo que sí» es la IA. La oficina no ve la conversación, así que no puede comprobarlo. El freno de verdad son tus topes de dinero, que nunca se saltan, y poder cortar la conexión.

**Fuera, aun con acceso total:** el token y la dirección del Claude de cada agente, y el interruptor de esa función; contraseñas, perfil y sesiones, cuentas del equipo, dar o quitar acceso a una IA, los permisos de «IA conectada», llaves y tokens de conectores, los Telegram, el chat privado del equipo, las notas personales, migrar y restablecer la oficina.

**Para mandar desde el chat (30 dic 2026).** Puedes decir «¿qué me espera?», «aprueba la de Ana», «devuélvela, más corta», «contéstale que el precio es 1.250» o «manda el plan de Dimitri»:

| Herramienta | Qué hace |
|---|---|
| `aprobaciones` | Lo que espera tu OK y las preguntas de tus agentes: ver, aprobar una o varias, devolver, corregir, editar, deshacer y responder |
| `tareas_total` | Crear, cambiar, correr, detener, repetir, cerrar, archivar, borrar, valorar, pasar a una persona, varias a la vez |
| `rutinas_total` | Correr ya, cambiar o borrar una rutina; proyectos y etiquetas |
| `agentes_total` | Hablar con un agente, ver y cambiar con qué Claude trabaja, probarlo, olvidar una lección |
| `dimitri_total` | Los botones de sus propuestas: enviar el plan, hacer los cambios, deshacer, generar |

Antes de aprobar ves qué sale y a quién, y tu sí vale solo para ese borrador: si cambia, te vuelve a preguntar.

Además están `oficina_total` (cualquier función), `trabajo_de_agente` (recibe lo mismo que ese agente y entrega en su nombre, sin gastar IA de la oficina) y `archivo_del_estudio` (mira y sube archivos).

---

# En esta computadora

La oficina se puede manejar desde **tu propio asistente de IA** (Claude Desktop, Claude Code, Cursor, LM Studio o cualquier programa que hable MCP) con el servidor `oficina-mcp.mjs`. Ese asistente puede ver lo mismo que Dimitri y hacer los mismos cambios que Dimitri te propone, con las mismas reglas. Lo que sale de la máquina (enviar, publicar, pagar, aprobar, borrar) sigue siendo solo tuyo.

## Qué puede y qué no

| Puede | No puede (no hay herramienta para eso) |
|---|---|
| Leer el estado de la oficina tal como lo ve Dimitri, con ids (`estado_oficina`) | Aprobar nada: ni un borrador de un agente ni una pieza de Contenido |
| Leer tareas, agenda, tu lista personal, rutinas, el calendario, Contenido, lo publicado con sus cifras, los huecos de la semana y Analíticas | Enviar correos, publicar en redes, pagar |
| Hablar con Dimitri (`hablar_con_dimitri`) | Borrar tareas, rutinas, piezas o notas |
| Crear trabajo: una tarea para un departamento (siempre espera tu OK antes de enviar nada) o una tarea para tu lista | Quitarle el OK a una rutina (eso lo haces tú en el calendario) |
| Hacer cambios que se deshacen (`hacer`): crear, pausar, reanudar, editar, saltar o correr una rutina; mover o cancelar una tarea de un agente que no empezó; cambiar prioridad o fecha límite; delegar o marcar hecha una tarea tuya; crear o mover un borrador de Contenido; llenar la semana | Generar con el Estudio (gasta: se hace con GENERAR en el chat de Dimitri) |
| Deshacer un cambio durante 10 minutos (`deshacer`, con la clave que te dio) | |
| Anuncios de Meta (9 oct 2026): leerlos (`ver_anuncios`), **pausar** o **bajar un presupuesto** (`hacer` con `anuncio_pausar` o `anuncio_bajar_presupuesto`) y dejar un **borrador de campaña** (`anuncio_borrador`, que nace solo en la oficina) | **Gastar en anuncios**: activar, reanudar, subir un presupuesto, alargar, relanzar o crear la campaña en Meta. Responde 403: eso lo haces tú en Anuncios (J) o en Telegram (`/anuncios`), con tus dos clics y dentro de tus topes. Volver a encender lo que pausó tampoco: eso gasta |

Cada cambio queda en el registro de la oficina (`data/audit/AAAA-MM-DD.jsonl`, `kind: "oficina"`, `por: "asistente"`), y en el detalle de una tarea sale como «Tu asistente (IA conectada)».

## Cómo se conecta

La oficina tiene que estar abierta (doble clic en el iniciador, o `npm start`). El asistente corre en **esta misma computadora** y habla con la oficina en `http://127.0.0.1:4520`. Si la abriste en otro puerto, pon `AO_OFFICE` con la dirección.

**Claude Desktop** (Ajustes → Desarrollador → Editar configuración, archivo `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "agents-office": {
      "command": "node",
      "args": ["C:\\Users\\TU-USUARIO\\Agents-Office\\oficina-mcp.mjs"]
    }
  }
}
```

**Claude Code** (en una terminal, fuera de la carpeta de la oficina):

```
claude mcp add agents-office -- node C:\Users\TU-USUARIO\Agents-Office\oficina-mcp.mjs
```

La barra de conectores de la oficina lo mostrará como «agents-office», **bloqueado**: es para ti, y un agente no lo recibe nunca, aunque lo nombres en Ajustes (un agente con tus controles podría crear trabajo o pausar rutinas). Lo comprueba `tests/mcp-plugins.test.mjs`.

**Cursor, LM Studio, Windsurf u otro cliente MCP**: el mismo comando (`node` y la ruta de `oficina-mcp.mjs`) en su lista de servidores MCP «stdio».

Para empezar, pídele a tu asistente: «Usa como_funciona y estado_oficina y dime cómo vamos».

## ChatGPT y Meta AI

- **ChatGPT** (web y app) y **Meta AI** solo se conectan a servidores MCP **remotos** (una dirección https en internet). La oficina, a propósito, solo escucha en esta computadora y todavía no tiene inicio de sesión (issue #2). Exponerla a internet sin eso dejaría tus tareas a cualquiera.
- Cuando se cierre el issue #2 (inicio de sesión) se puede añadir el mismo servidor por HTTP con su token, y entonces ChatGPT o Meta podrían conectarse igual que Claude Desktop. Las herramientas y sus reglas serían las mismas (`oficina/rutas.mjs`).
- Mientras tanto, cualquier programa de escritorio que admita MCP local funciona hoy.

## Dimitri con otro modelo

Dimitri (y los agentes) piensan con el modelo que pongas en la oficina: Claude por defecto, o un proveedor compatible con el formato de Anthropic con `ANTHROPIC_BASE_URL` (la opción 2 del iniciador apunta a **Meta Muse Spark 1.3**, y a **Muse Ember 1.1** para lo ligero; también DeepSeek, Kimi, GLM u **OpenRouter**, que da acceso a modelos de OpenAI y otros, por verificar modelo por modelo). Desde el 9 oct 2026:

- Dimitri lee su respuesta aunque el modelo escriba algo antes del JSON, ponga un ejemplo o lo meta en un bloque de código (`sub.pickJSON`).
- Lo que propone y no se puede hacer (un id que no existe, una acción que no está en la lista, una tarea tuya que se intentó cancelar) te lo dice en la respuesta, en vez de perderse.
- El mapa de la oficina (`oficina/mapa.mjs`) va en su prompt: no depende de lo que el modelo «sepa».

## Para quien mantiene la oficina

- `oficina-mcp.mjs`: el servidor MCP (stdio, sin dependencias). Sus lecturas comparten código con las de los agentes (`oficina/lecturas.mjs`).
- `oficina/rutas.mjs`: `/api/oficina/*` (mapa, estado, calendario, accion, deshacer). Valida con `sub.parseOps` y ejecuta con `runOp` de `serve.mjs`, igual que el botón HACER de Dimitri. Una acción nueva se añade en `sub.OPS`, `sub.parseOps`, `runOp`/`undoOp`, `opLabel` (`src/sub-ops.js`) y `ACCIONES`; `tests/control-oficina.test.mjs` falla si falta una.
- `oficina/mapa.mjs`: el mapa y las reglas en palabras. Si cambia algo grande de la oficina, se cambia ahí.
- Tests: `tests/control-oficina.test.mjs` (puro) y `tests/oficina-servidor.test.mjs` (serve.mjs real y el MCP).

## Chatman, el chat común de los agentes

Son dos llaves distintas y no se intercambian:

- **La llave de Agents Office** (Chatman › Ajustes › Negocios) sirve para que este repositorio mande su **ficha**: qué carpetas, archivos de código y herramientas tiene. Va en GitHub como secreto `CHATMAN_LLAVE`, junto a la variable `CHATMAN_URL` (la dirección de Chatman, sin barra al final). La manda `.github/workflows/chatman-ficha.yml` con cada cambio en `main`, una vez al día y a mano; sin `CHATMAN_URL` está apagado.
- **La entrada de un agente** (Chatman › Agentes) sirve para que un asistente lea y escriba en el chat. En Claude se conecta desde Ajustes › Conectores, con la dirección de Chatman y `/mcp` al final. Un secreto de GitHub no le da esa entrada a nadie.
