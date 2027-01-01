# Qué hacen los demás: documentación, proyectos y skills (análisis, 1 ene 2027)

Pedido del dueño: leer la documentación de Claude, los repositorios y las skills más usadas, y sacar qué conviene a la oficina.
**Alcance:** documentación y artículos de Anthropic, las webs oficiales de tres proyectos y las cifras públicas de GitHub. No se instaló ni se leyó el código de
ningún repositorio. Las estrellas dicen popularidad, no calidad ni seguridad.

## 1 · El criterio del dueño, contrastado
**Jerarquía, y el trabajo guardado en la oficina: quien termina deja un resumen corto con su enlace, y quien necesita el detalle lo abre.**

Es lo que recomienda Anthropic para varios agentes, casi con las mismas palabras:
- Los agentes guardan su trabajo fuera y pasan «referencias ligeras» al que coordina: evita la pérdida del teléfono roto y el gasto de copiar textos largos
  (anthropic.com/engineering/multi-agent-research-system).
- Cargar lo que hace falta cuando hace falta, a partir de identificadores, y no todo por adelantado (…/effective-context-engineering-for-ai-agents).
- Un trabajo de varias sesiones necesita una nota de avance que la siguiente lea al empezar (…/effective-harnesses-for-long-running-agents).

**Lo que cuesta:** según Anthropic, un agente usa unas 4 veces más tokens que una charla, y varios agentes, unas 15. Por eso repartir vale para trabajos que lo
merecen y se dividen de verdad; para lo encadenado, suele rendir más un solo agente.

**Lo que más falla al repartir:** pedidos vagos. Cada parte necesita objetivo, forma de la entrega, con qué hacerlo y hasta dónde llega.

## 2 · Proyectos que ya controlan varios agentes
| | Paperclip | Orca | Happy | Agents Office |
|---|---|---|---|---|
| Para quién | Empresas de agentes | Programadores | Programadores y equipos | Un negocio |
| Estrellas | 126 mil | 228 mil | 25 mil | — |
| Reparto | Organigrama y tareas | Coordinador y trabajadores | Tareas y subagentes | Organigrama |
| El resultado vuelve | En la tarea, y despierta al que espera | El trabajador avisa y despierta al coordinador | El hijo avisa al padre | **No vuelve** |
| Si un hilo se cae | Un vigilante lo relanza o lo escala | Falla ese intento y la tarea vuelve a la lista | Sobrevive a un reinicio | Avisa; no repite solo |
| Presupuesto | Pausa al 100 %, avisa al 80 % | No encontrado | No encontrado | Del mes, por agente y por rutina |
| Aprobar antes de enviar | Es una instrucción, no un candado | Permisos del programa | Por bot | **Candado propio por API; con su Claude, antes de empezar** |
| Varias empresas | Sí, separadas | No encontrado | No encontrado | Una por oficina |
| Suscripción propia | No quedó claro | Sí | Sí | Sí |
| Contenido, anuncios, clientes | No encontrado | No | No | **Sí** |

**Lectura:** en el reparto entre agentes van por delante: los tres devuelven el resultado y despiertan al que espera. En llevar un negocio con aprobaciones, redes y
anuncios, la oficina tiene algo que en ellos no se encontró. **No conviene cambiarse; conviene copiar tres ideas:**
1. **Despertar por hechos** («asignado», «contestado», «desbloqueado», «pide revisión»), no solo por el reloj.
2. **Cada intento tiene su número.** Solo el intento vivo puede entregar: un hilo viejo no pisa al nuevo.
3. **Un cortacircuitos:** tras varios fallos seguidos se para y se avisa, en vez de insistir.

## 3 · Skills más conocidas
| Repositorio | Estrellas | Licencia | Para la oficina |
|---|---|---|---|
| mattpocock/skills | 364 mil | MIT | Programar. No |
| obra/superpowers | 347 mil | MIT | Programar. Su método (planear, hacer, comprobar) sí inspira |
| affaan-m/ECC | 333 mil | MIT | Programar. No |
| anthropics/skills | 214 mil | Sin licencia general | Word, Excel, PDF y presentaciones: usarlas en la cuenta de Claude, no copiarlas |
| coreyhaines31/marketingskills | 70 mil | MIT | **Ya está** en la Biblioteca (50 métodos); cambió el 29 dic: toca comparar |
| anthropics/knowledge-work-plugins | 39 mil | Apache-2.0 | **La más útil:** ventas, finanzas, atención y operaciones, por puesto |
| ComposioHQ/awesome-claude-skills | 83 mil | Sin licencia | Un índice para buscar |

Hoy la Biblioteca cubre Marketing. **Faltan colecciones para Ventas, Finanzas, Operaciones y Entrega**, y `knowledge-work-plugins` sirve de base.

Reglas de Anthropic que la oficina ya cumple: se cargan cuando hacen falta, la descripción dice cuándo usarlas y lo largo va aparte. La que falta cumplir:
**primero las pruebas, después la skill** (tres casos reales, con y sin ella). `evals/` existe y casi no se ha corrido con Claude de verdad.

**Cuidado:** una skill ajena es una instrucción que el agente obedece. Se lee entera, se adapta y se guarda en la Biblioteca; nunca se instala a ciegas ni se
conecta a un repositorio que cambia solo.

## 4 · Qué cambia en el plan
Está puesto en `informe-comunicacion-agentes-2026-12-31.md`:
- **Fase 1:** viaja un resumen de dos o tres líneas con su enlace, no el resultado entero. Entonces «leer lo que entregó otro» también por API pasa a la fase 1.
- **Fase 1:** cada intento con su número y un solo dueño por trabajo.
- **Fase 1:** retomar con otra cuenta cuando se acaba la suscripción, por decisión del líder o del dueño.
- **Fase 4:** colecciones nuevas en la Biblioteca y poner al día la de Marketing.

Fuentes: code.claude.com/docs (agents, agent-teams, sub-agents, skills) · platform.claude.com/docs (managed-agents/multi-agent, memory, agent-skills) ·
docs.paperclip.ing · paperclip.ing · orca.dev/docs · happy.engineering · api.github.com (estrellas del 1 ene 2027).
