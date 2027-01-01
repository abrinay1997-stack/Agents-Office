# Plan final del puente: una oficina que manda trabajo a varias IA (1 ene 2027)

**Este plan sustituye a las fases 1–5 de `docs/informe-comunicacion-agentes-2026-12-31.md`** y al orden de `docs/plan-puente-varias-ia-2026-12-31.md`.
Sale de la investigación, del plan de 13 pasos y de tres auditorías que lo ejecutaron. Donde una auditoría ejecutó un fallo del plan, vale su corrección.

## Para el dueño, en palabras sencillas
Hoy un agente puede trabajar con su propia IA (Claude, ChatGPT, Grok) y devolver el trabajo a la oficina. Funciona, pero tiene huecos. Este plan los cierra en orden:
1. **Un sí, un envío.** Si un hilo tenía tu permiso y se quedó callado, la oficina ya no lo relanza sola ni con «Reintentar»: te vuelve a pedir el sí y te avisa de que pudo haber salido.
2. **Guardar entero o nada.** Dos personas (o tú y el reloj) que tocan lo mismo a la vez ya no dejan medio cambio. Lo que pasa «al terminar» (repetir, desbloquear, avisar) ocurre lo cierre quien lo cierre.
3. **Alarmas que dicen la verdad.** Si un trabajo lleva horas esperando a una IA que no entra, te enteras una vez al día, no nunca.
4. **Cada intento con su número.** Un hilo viejo no puede pisar el trabajo de uno nuevo; lo que entregue tarde se guarda aparte.
5. **El agente recibe lo que necesita.** Lo que hicieron otros antes le llega como ficha corta; tus palabras llegan enteras o se rechazan, nunca cortadas.
6. **Un solo final.** Entregar por API o con su IA cierra igual: mismo borrador, misma espera de tu OK, misma lección.
7. **Repartir y esperar.** Un líder reparte, espera a sus partes y despierta una sola vez, con lo que falló a la vista.
R. **Más rápido**, sin cambiar lo que se ve.

No hay pantallas nuevas ni cambios de diseño. No cambia quién aprueba ni la regla del dinero. Nada se publica sin tu «sí». «10» tiene dos niveles: **A**, probado en laboratorio (pruebas automáticas); **B**, probado en vivo con dos IA distintas. Sin el B no se dice 10.

## Reglas de todo el plan
- **Rama de partida:** `e9416f8`. El commit «A medias» (`22d4c72`, `tareas/trabajo-externo.mjs`) se queda y se termina en E1. Cada entrega va en su rama y se publica sola.
- **Orden:** E1 → E2 → E3 → E4 → E5 → E6 → E7. R va en rama aparte y no toca los archivos de E1–E4 salvo lo que dice su apartado.
- **Prueba primero:** cada fallo conocido nace como prueba roja en la entrega que lo arregla. No se afloja ni se borra una aserción para ponerse en verde. Si una cambia a propósito, el commit dice cuál y por qué.
- **Lo puro se comparte:** las reglas van en `tareas/*.mjs`, `agente-core.mjs` o `claudes-core.mjs`; `serve.mjs` y el Worker las importan. Nunca dos copias.
- **Compatible:** todos los campos nuevos son opcionales. Una tarea vieja sin ellos se lee como «un intento, sin dudas». Las instrucciones ya pegadas en claude.ai siguen sirviendo sin volver a pegarlas.
- **Topes:** `npm run -s topes` en verde; `mi_trabajo` ≤ 2.000 letras; `tools/list` ≤ 71.000. Sin tablas nuevas; una sola migración (índices de R).
- **Candados que no se relajan:** quién aprueba, el dinero, nada que envía se repite solo, los límites de letras del conector.
- **Publicar con hilos abiertos.** Todo es compatible hacia delante, pero E4 y cualquier marcha atrás piden la cola externa vacía. Se comprueba con:
  `select id, json_extract(json,'$.externo.estado') from filas where coleccion='tareas' and json_extract(json,'$.state')='doing' and json_extract(json,'$.externo') is not null`. Si devuelve filas: esperar a que entreguen o detenerlas; entonces publicar.
- **Deshacer** es siempre `git revert` de la entrega y publicar. Cada apartado dice qué datos quedan y por qué el código anterior los tolera.
- **Antes de E1, cinco cifras de la oficina en vivo** (solo lectura, con el sí del dueño): si `agentes.claudes` está encendido; cuántos agentes comparten cuenta; tareas hechas con `repetir` y sin sucesora; tareas bloqueadas por una fallida; qué lecturas usan hoy las conexiones «trabajar».

## E1 · El sí y el intento que se suelta
**Hecha el 1 ene 2027** (rama `obra-a`). Diferencias con lo escrito abajo: `reabrir` también quita `approving`; las puertas comparten `relanzar`; el porqué de un fallo con resultado bueno
queda en `lastError`, el aviso y la bitácora (la pantalla sigue enseñando el resultado); la detención de la oficina local no cambió (allí no hay hilos externos).
**Problema.** Un hilo con permiso que se calla deja la tarea «fallida» con el sí intacto (`okClaude`): `run`, `repeat` y `POST /api/tareas/:id/estado` la relanzan y el envío
puede salir dos veces, también con cuenta de editor. Detener con el sí dado, o un agente con «Pedirme el sí» apagado, no dejan rastro de que el hilo PUDO actuar.
`vigilar` pisa el resultado bueno con el motivo. «Reintentar» crea otra tarea que pierde pedido, camino y `deTarea`, y quien esperaba a la vieja sigue bloqueado.
**Diseño.**
- `tareas/trabajo-externo.mjs` (puro) gana `MARCAS_DE_INTENTO` y tres funciones:
  - `soltarIntento(t, { motivo, ahora })` → `{ linea }`. Motivos: `callado`, `detenido`, `pregunta`, `rechazo`, `orden`, `espera` (E7). Quita `tomadaPor, corrida, approving, startedAt, retryAt, partial` y `externo` (con `callado` deja `externo` en estado CALLADO, para la entrega tardía).
    `callado` y `detenido` cierran (`done`, `error`, `lastError`; `detenido` pone `stopped`); los demás vuelven a `next`. Conserva `result` y `draft` si eran buenos: el motivo va a
    `lastError` y solo ocupa `result` si estaba vacío. Si `t.externo.podia` y el motivo es `callado`, `detenido` o `pregunta`: pone `quizaSalio` y borra `okClaude` (el sí se gasta ahí).
    `rechazo` (401, 403, 404, 429) no gasta nada. Devuelve UNA línea de bitácora que el llamador guarda con `alm.anotar`: `{ t, tarea, por:'oficina', tipo:'intento', n, cuenta, url, min, motivo, podia }`.
  - `reabrir(t, { ahora })`: la única forma de devolver a la cola una tarea cerrada. Pone `next` y `addedAt`; borra `error, errorKind, doneAt, stopped, expired` y el `result` que solo era
    el motivo; conserva pedido, camino, `deTarea`, refs, `bloqueadaPor`, `correccion`, notas, entregables, `draft`, `quizaSalio` y el `externo` CALLADO.
  - `pedirSiNuevo(t, { ahora, nombre })`: con `quizaSalio`, pasa a `waiting` con `needsOk`. Si había borrador aprobado queda el MISMO `draft`, sin `previa`; si no, es un permiso para
    empezar (`previa`). En los dos casos `ask` = «otro hilo pudo haberlo enviado: compruébalo antes de dar el sí».
- **Campos de la tarea:** `intento` (número; sube al apartar en el reloj y al tomar desde `next`), `quizaSalio { at, motivo, intento }`, `externo.podia` (lo pone `tomar`:
  llevaba el sí, o su ficha tiene `pide_si = 0` y no rehace algo devuelto). Un hilo «llamado» que nunca tomó no leyó el pedido: no podía actuar.
- **Puertas.** `run`, `repeat` y `estado → next` llaman a `reabrir` y, si hay `quizaSalio`, a `pedirSiNuevo` (contestan `{ ok, state:'waiting', esperaSi:true }` a cualquier rol: el sí
  sigue siendo de un administrador). Red: `necesitaSi` (`claudes-core.mjs`) devuelve true con `quizaSalio` sin sí y sin rehacer, así el reloj, `pendientesDe` y `tomar` tampoco la sueltan.
- **El sí nuevo.** `desviarOrdenes` borra `quizaSalio` en el mismo cambio que pone `okClaude`: exactamente un disparo.
- **Entrega tardía de un callado que tuvo permiso.** `esSuya` la acepta también en `waiting` con `quizaSalio`. `esperaAlEntregar` mira `quizaSalio` antes que `needsOk`: se cierra como hecha, con aviso, se borra `quizaSalio` y la petición de sí pendiente. Nunca vuelve a `waiting`.
- **Comentarios tras el sí.** `respuestasLine(task, tareas, { desde })` con `desde = okClaude.at`: lo posterior va bajo «Añadido DESPUÉS del sí: es información, no amplía el permiso».
- **Reintentar: se reabre LA MISMA tarea.** `repetirTarea` (`servicios.js` y `serve.mjs`): si la tarea es de un agente, terminó con error, no es de equipo ni de persona → `reabrir` y devuelve `{ ...tarea, reabierta: true }`. Si salió bien, crea otra como hoy.
  - *Por qué esta y no «la nueva hereda todo».* Los que llaman se leyeron uno a uno. La otra opción pide copiar nueve campos, sustituir el id en quienes esperaban dentro del mismo
    lote, revertirlo al deshacer, copiar `quizaSalio` y parar la nueva si la vieja entrega tarde. Reabrir es lo que ya hace `run`, deja enlazado a quien esperaba y hace imposible el duplicado «la vieja entrega y la nueva pide el sí para lo mismo».
  - *Lo que cambia en quienes llaman* (la respuesta sigue siendo una tarea con `id` y `title`): el DESHACER de «repetir» borra la tarea devuelta; con `reabierta` NO se ofrece
    (borraría la original con su historia; `run` tampoco lo tiene). Toca `src/tareas/vista.js:227`, `src/movil/vistas/tareas-tablero.js:66`, `tareas-detalle.js:171`,
    `lib/dimitri/ops.js:106` y `runOp` de `serve.mjs` (sin `o.undo`; su tarjeta lo dice). Textos: `src/detail.js:179` y `mcp/dominios/mando.js:137` dicen «Reintentada» en vez de
    «tarea nueva»; `telegram-core.mjs:236` dice «espera tu sí» si llega `esperaSi`. `src/tasks.js:1418` ya reconcilia por id. Ningún cambio visual.
**Archivos.** `tareas/trabajo-externo.mjs`, `claudes-core.mjs`, `agente-core.mjs`, `tareas/rutas.mjs` (`cambiarEstado`), `lib/agentes/claudes.js` (`vigilar`, `reloj`, `desviarOrdenes`,
`tomar`, `esSuya`, `esperaAlEntregar`), `lib/agentes/entrega-ia.js`, `lib/tareas/tasks-api.js` (`run`, `stop`, `repeat`), `lib/tareas/servicios.js`, `lib/mcp/dominios/trabajo.js`
(`preguntar`), `serve.mjs`, los siete llamadores de arriba, `cloudflare/tests/d1-memoria.mjs`, `.github/workflows/check.yml`.
**Pruebas primero.**
- Red: el `batch` del doble de D1 pasa a transacción SÍNCRONA (`begin`…`commit`, `rollback` si una sentencia falla, sin `await` dentro; la latencia simulada va antes y después).
  CI: `npm ci` de `cloudflare/` ANTES de las pruebas, y en CI saltarse workerd por falta de wrangler es un fallo. Se lee la primera corrida: son pruebas que quizá nunca corrieron allí.
- `cloudflare/tests/puente-e1.test.mjs`: callado con sí → `quizaSalio` y sin `okClaude`; `run`, `repeat` y `estado` (admin y editor) → `waiting`, 0 disparos; aprobar → 1 disparo
  y sin `quizaSalio`; borrador aprobado conservado idéntico; detener con sí; `pide_si = 0`; preguntar con sí; rechazo 401/403/404/429 no gasta; tardía tras `quizaSalio` → `done`,
  0 disparos más; `run` limpia `stopped`; resultado bueno no se pisa; la línea de bitácora; comentario posterior rotulado.
- `tests/reabrir.test.mjs` (puro y `serve.mjs`): reintentar una fallida conserva id, pedido, camino, `deTarea`, refs y bloqueos, y quien la esperaba arranca al terminar bien; repetir una buena crea otra. Recorridos de página y teléfono: sin DESHACER con `reabierta`.
**Al publicar.** Un hilo en vuelo no tiene `externo.podia`: al soltarlo se deduce (lo tenía tomado y había un sí → podía), así que también gasta el sí. Con «Pedirme el sí»
apagado y en vuelo no se puede deducir: para esos sigue haciendo falta mirar la cola antes de publicar. Los callados viejos con `okClaude` siguen teniéndolo: la consulta
`… where json_extract(json,'$.okClaude') is not null and json_extract(json,'$.error')` los lista para que el dueño los revise una vez.
**Deshacer.** Revert. Quedan `intento`, `quizaSalio`, `externo.podia` y líneas `tipo:'intento'`: el código anterior no los lee. Una tarea en `waiting` por `pedirSiNuevo` es una
espera de OK normal. Ojo: tras revertir, un `quizaSalio` deja de frenar; se listan con `json_extract(json,'$.quizaSalio') is not null`.

**Tras la auditoría de E1–E3 (1 ene 2027).** (1) Con `quizaSalio` sin cerrar, «Reintentar» nunca clona (`esReintento`, `reintentar`): la copia nacía sin la duda y salía sin el sí;
una caducada también se reabre (es lo que dice su aviso). (2) La entrega tardía solo se cierra sin pedir el OK si ESE hilo podía actuar (`externo.podia`, que queda apuntado al
callarse): el que rehízo sin permiso algo devuelto pide el OK. (3) `reabrir` quita además `archived` y los reintentos gastados (`attempts`, `timeoutMul`, `lastErrorKind`).
(4) Al salir de «cerrada», sea por la puerta que sea, `calcularGuardado` quita `expired` y `stopped` (corregir o pasar a una persona no pasan por `reabrir`). (5) El permiso se fija
al tomar: «leer» repite lo apuntado aunque cambie el interruptor. (6) «Nadie viene» cuenta desde `enColaAt` (cuando el dueño dio el sí o devolvió el trabajo).
Queda igual, a propósito: el texto de un fallo por API sigue en `result` hasta que el intento nuevo escribe el suyo (no se distingue de un trabajo a medias que sí vale).

## E2 · Guardar entero y efectos al terminar (`sesion.js`)
**Problema.** El lote de D1 es atómico ante errores, no ante un `UPDATE` de 0 filas: un choque a mitad guarda una parte (comentario y tarea duplicados). Los efectos «al terminar»
solo viven en `armarServicios`: si cierra un agente con su IA, no nace la repetida ni se desbloquea nadie. El oyente compara `a !== 'done'` y nunca ve un fallo (`done:error`).
«Un trabajo a la vez» y «5 partes» se miran fuera de la transacción. Cada lectura serializa todas las tareas aunque nada cambie.
**Diseño.**
- **Guardia, primera sentencia del lote.** Un `insert` en `filas` con json inválido que solo produce fila si alguna versión no coincide: viola el CHECK `json_valid` y D1 deshace todo.
  Las versiones viajan en UN parámetro JSON `{ id: versión | null }` leído con `json_each` (probado con 120 tareas en `inv/simplicidad`). El bucle que lee `res[k]` se corre una posición.
- **`sesion.exigir(sql, binds)`**: la misma técnica para una regla entre tareas. `tomar` exige «ninguna otra `doing` de este agente» SOLO al tomar desde `next`; `pasar` y el apartado del reloj exigen lo suyo (menos de 5 partes; un trabajo a la vez).
- **Solo ese error es Conflicto.** Ante un fallo de CHECK se vuelven a leer las versiones y las condiciones de `exigir`: si alguna lo explica → `Conflicto` (y `conSesion` repite desde cero, donde la regla en memoria da el mensaje en palabras); si ninguna → se relanza el error original.
- **Efectos antes del único lote.** `terminar()` saca los eventos de `alm.cambios()`, y si hay un cierre carga el contexto con `await` (una vez, solo entonces); corre los efectos sobre
  la copia en memoria, repite hasta que no salgan eventos nuevos (tope 4, sin repetir `tipo|id|a`) y hace UN `commit`. Después emite al bus para quien solo escucha. Un efecto que lanza queda en un `try/catch` con su aviso: no tumba el guardado ni cambia la respuesta.
- **`tareas/efectos.mjs` (puro, nube y local):** `alTerminar(lista, tarea, { a, ahora, nombre })` → `{ nuevas, desbloqueadas, avisos }`. Lo usan `sesion.js` y los oyentes de
  `serve.mjs`/`despachadorDependencias`. Repetir: la tarea cerrada apunta `siguiente: <id>`; id determinista `r<huella de la madre><n>`, que cumple `[a-z0-9]{4,24}`.
  Desbloquear: como hoy. Fallo de algo que otra espera: UN aviso (`dep-fallo-<id>-<doneAt>`) que nombra a las que esperan; no desbloquea. `expired` no repite ni desbloquea.
  Sin aviso por rutina; ese tipo de aviso entra en la lista que Telegram no reenvía (`telegram-core.mjs:143`): el «✗ Falló» ya llegó.
- **Sin reposición retroactiva:** las cadenas de repetición ya muertas no reviven; se listan al dueño una vez con la consulta de abajo.
- **Bandera «sucio»** (`tareas/almacen-memoria.mjs`): la foto de los originales se toma en el primer `save`; `cambios()` vuelve vacío si nada cambió; `confirmar()` la baja.
**Archivos.** `lib/tareas/sesion.js`, `lib/tareas/servicios.js` (pierde sus dos oyentes), `tareas/efectos.mjs` (nuevo), `tareas/rutas.mjs`, `tareas/ritmo.mjs`, `tareas/dependencias.mjs`,
`tareas/almacen-memoria.mjs`, `lib/agentes/claudes.js` (`tomar`, `pasar`, apartado), `serve.mjs`, `telegram-core.mjs`.
**Pruebas primero.** `cloudflare/tests/sesion-lote.test.mjs`: choque a mitad deja 1 comentario y 1 tarea; borrada en medio; 120 tareas; un CHECK ajeno NO es Conflicto; dos `tomar`
a la vez → 1 ganador en 20 de 20; sexta parte rechazada. `tests/efectos.test.mjs`: los tres cierres (página, API, IA propia) dan 1 repetida y 1 aviso; repetir el evento no crea otra;
el id pasa todas las rutas; `expired`; efecto que lanza; sin doble con Telegram. Un caso en `vivo.test.mjs` (workerd real): la guardia deshace el lote. Guardar dos veces en una sesión.
**Al publicar.** Sin datos nuevos obligatorios. Los hilos en vuelo no notan nada: cambia cómo se guarda, no qué.
**Deshacer.** Revert. Quedan `siguiente` y tareas con id `r…`: son tareas normales. Cadenas muertas: `done` con `repetir`, sin `siguiente` y sin otra con `repeatOf` = su id.

**Hecha (1 ene 2027).** Lo que se decidió al construirla: (1) `sesion.exigir` mira la base de ANTES del lote, así que lo que la propia sesión escribe se excluye con `TOCADAS`
(si no, el reloj que da por callado un trabajo y aparta el siguiente en el mismo minuto chocaba siempre); (2) la lectura previa de versiones se quitó: la guardia es la única
comprobación (una consulta menos por guardado); (3) lo que caducó sin el OK tampoco cuenta como «terminó bien» en `tareas/dependencias.mjs` ni en la cola (`estados.bloqueos`):
quien lo esperaba sigue bloqueado y sale el aviso `dep-fallo`; (4) quien ya tiene el contexto lo pasa (`conSesion(db, { contexto: C }, …)`) y el cierre no lo vuelve a leer.

## E3 · Alarmas honestas
**Problema.** Solo «anotar» renueva `visto`: un hilo que trabaja callado parece muerto. Un trabajo puede esperar días a una IA que no entra sin un solo aviso. La idempotencia suelta la clave ante cualquier error (también tras un efecto) y devuelve texto guardado sin decir que era un error.
**Diseño.**
- **`visto`.** En `trabajo.js`, un solo sitio: toda llamada válida del dueño del intento renueva `externo.visto` si pasaron más de 5 minutos.
- **«Nadie viene a buscarlo».** Límite nuevo `esperaSinEntrar` (horas; fábrica 6, de 1 a 72) en `limites-campos.mjs`. En el reloj: si una tarea con razón `claude` lleva más de N horas
  en cola, UN aviso por agente y día (`claude-no-entra-<agente>-<día>`) con la causa que se sepa: rechazo apuntado en la ficha, tope de hilos o «no ha entrado». `explicarCola` (`tareas/cola.mjs`) usa el mismo N para el ámbar de Estado.
- **Idempotencia.** `conIdempotencia` guarda `{ estado, texto, esError, huella }` (huella de los argumentos). La clave se suelta SOLO si la herramienta devuelve `sinEfecto: true`
  (validación previa: «Falta resultado», «Falta texto», agente que no existe). Lo demás se recuerda y se devuelve CON `esError`. Misma clave con otros argumentos → error claro. Las claves viejas sin huella valen como están.
- **Permiso «trabajar».** Una conexión con ese alcance deja de ver `ajustes`, `equipo`, `dimitri_chats` y `conectores` (constante en `lib/mcp/permisos.js`). Nada más cambia.
**Archivos.** `lib/mcp/dominios/trabajo.js`, `lib/mcp/capa1/idempotencia.js`, `lib/mcp/permisos.js`, `lib/agentes/claudes.js`, `tareas/cola.mjs`, `limites-campos.mjs`, `modulos/tareas.js`.
**Pruebas primero.** `cloudflare/tests/puente-e3.test.mjs`: `leer` renueva `visto` y dos llamadas seguidas escriben una vez; N horas → 1 aviso, al día siguiente otro, nunca dos;
ámbar con el mismo N; clave tras error con efecto → misma respuesta con `esError`; clave tras `sinEfecto` → se puede repetir; otros argumentos → error; clave vieja; `tools/list` de «trabajar» sin las cuatro herramientas y el resto igual.
**Al publicar.** Las claves guardadas hoy (sin huella) siguen valiendo. El primer aviso puede salir enseguida para lo que ya lleva más de 6 h: es correcto.
**Deshacer.** Revert. Quedan `huella` y `esError` en `docs` (`mcp.idem:*`, se podan a los 2 días) y el valor del límite en Ajustes: nadie los lee.

**Hecha (1 ene 2027).** Lo que se decidió al construirla: (1) lo que una herramienta LANZA sigue soltando la clave (así dicen «no» los demás dominios, y sus pruebas lo exigen); solo
un estado 5xx lanzado se recuerda como error. Lo que DEVUELVE como error se recuerda siempre, salvo `sinEfecto: true`. Solo `mi_trabajo` pasa sus argumentos (huella). (2) «Uno por
agente y día» necesitaba una ventana propia: un aviso puede llevar `dedupeMs` (`lib/avisos.js`); el resto sigue en 6 horas. (3) La espera no cuenta desde `addedAt` a secas
(`sinEntrar` en `tareas/cola.mjs`): cuenta desde lo último de entrar en la cola, soltarse su bloqueo o la última señal de esa IA en cualquier trabajo del agente (lo tomó, dio
señal, lo entregó). Que la oficina la llame no es señal suya. Al agente que se llama en esa misma vuelta no se le avisa. (4) «anotar» ya no renueva `visto` por su cuenta: lo hace
el sitio único (cada 5 minutos como mucho); «entregar» y «preguntar» no lo renuevan porque cierran o sueltan el intento.

## E4 · Número de intento en la referencia
**Problema.** `esSuya` solo compara conexión: el hilo viejo de la misma cuenta entrega encima del nuevo. Sin historia de intentos no se sabe qué hilo hizo qué.
**Diseño.**
- **Referencia `<id>-<n>`.** Los ids son `[a-z0-9]`, así que el guion no choca y cabe en los 40 del campo `tarea`. `partirRef(ref)` → `{ id, n | null }` y `refDe(t)` en
  `tareas/trabajo-externo.mjs`. `mi_trabajo` la parte UNA vez, al entrar; a `/api/tareas` nunca viaja. Sin campos nuevos en `mi_trabajo`.
- **Quién la da.** El reloj sube `intento` al apartar y la pone en el texto del disparo (`tarea <id>-<n> · agente <id>`): las instrucciones ya pegadas dicen «usa ese id» y la copian
  tal cual. En ronda, `tomar` desde `next` sube `intento` y la devuelve; «pendientes» sigue listando el id pelado (tomar desde la cola siempre abre intento nuevo).
- **Comparación dentro de la transacción.** `esSuya(t, agente, conexion, n)`: `n` debe ser `t.intento`; el id pelado (`n` nulo) vale mientras `(t.intento || 1) <= 1`.
  Se evalúa dentro de `cambiar()`, junto al candado de versión. Con el id pelado y más de un intento, «leer» contesta que hay un intento vigente y cómo seguir, sin decir su número.
- **Respuesta de «tomar» perdida (ronda).** La misma conexión puede volver a tomar un trabajo «trabajando» si NO hay sí, notas ni archivos: recibe intento `n+1`, que anula el anterior. Con sí se niega y avisa al dueño.
- **Entrega vieja** (`n` menor que el vigente): se guarda como entregable de texto «entrega tardía del intento N», con un aviso (`tardia-<id>-<n>`); no toca estado ni resultado.
  La tardía de un callado sin intento más nuevo sigue valiendo (regla de E1). La guarda de `lib/entregas.js` mira también el intento.
- Dos commits: (a) se emite y se acepta la referencia; (b) se exige. Revertir (b) solo es seguro.
**Archivos.** `tareas/trabajo-externo.mjs`, `lib/agentes/claudes.js`, `lib/agentes/entrega-ia.js`, `lib/mcp/dominios/trabajo.js`, `lib/entregas.js`.
**Pruebas primero.** `cloudflare/tests/puente-e4.test.mjs`: hilo viejo contra nuevo de la misma conexión, 20 de 20: el viejo no cambia `state` ni `result` y su texto queda como
entrega tardía; id pelado con un solo intento; id pelado con dos → explicación; disparo con la referencia; retomar en ronda (sin sí sí, con sí no); archivo y nota de un intento viejo
rechazados; presupuesto de `mi_trabajo` sin tocar su tope. En `claudes-agentes` cambia a propósito lo que «tomar» devuelve como referencia: el commit nombra las aserciones.
**Al publicar.** Cola externa vacía (consulta de arriba). Un hilo en vuelo con tarea sin `intento` vale con el id pelado. **Piloto real aquí:** un agente, trabajos sin envío, para ver que la IA copia la referencia; si no la copia, falla hacia lo seguro (no escribe) pero suben los callados.
**Deshacer.** Cola externa vacía, luego revert. Queda `intento` en las tareas: el código anterior lo ignora. Un hilo con `abc-2` recibiría «no lo tiene este hilo»: por eso la cola vacía.

**Hecha (1 ene 2027), en dos commits: (a) se emite y se acepta la referencia, (b) se exige.** Lo que se decidió al construirla: (1) «tomar» con el id pelado vale siempre (así lo
lista «pendientes»); con una referencia, un trabajo ya llamado solo lo toma la del intento vigente. De la cola se toma con cualquier referencia: ahí siempre se abre un intento nuevo.
(2) Retomar en ronda solo se ofrece cuando hace falta: id pelado y más de un intento (en el primero basta «leer» con el id, como antes). Se niega también si el hilo podía actuar por
su ficha (`externo.podia`), no solo con el sí; en los dos casos avisa al dueño una vez (`retomar-<id>-<n>`). Deja una línea `tipo:'intento'` con motivo `retomado`.
(3) La entrega tardía se guarda ENTERA como archivo `Entrega tardía del intento N.md` (un comprobante corta a 4.000 letras); otra del mismo intento reemplaza a la anterior.
Solo con referencia y número menor que el vigente: con el id pelado no se sabe de qué intento es y no se guarda nada. (4) El billete de subida lleva el intento que lo pidió
(`intento` en la ficha del entregable): el de uno anterior contesta 409. (5) `lib/agentes/entrega-ia.js` no cambió: su guarda ya era el `vale` que recibe.
(6) En las pruebas, el Claude de mentira copia la referencia que le dio «tomar» (`claudes-ayudas.mjs`; `yo.pelado` manda el id tal cual): ninguna aserción de E1–E3 cambió.
Queda igual, a propósito: entre «Reintentar» y el disparo siguiente el intento aún no subió, así que lo que entregue ahí el hilo callado recibe «no lo tiene este hilo», como antes.

## E5 · Lo que recibe el agente
**Hecha el 1 ene 2027** (rama `obra-a`). Diferencias con lo escrito abajo: el OK a un pedido sospechoso deja seguir al TEXTO y no es un sí para enviar (`pedidoVisto { at, ok, de }`: vale para ese texto; si cambia, se mira
otra vez; si además el trabajo pide permiso, se pide aparte); sus líneas sospechosas le llegan al hilo tapadas por el saneo del conector, y el borrador del permiso lo dice. El pedido sospechoso se mira en el reloj y en
«pendientes»/«tomar» (los agentes con su IA); por API no cambia. `armarEjecucion` devuelve `origen` y `expediente` aparte y el conector los pone al principio. También se rechazan enteras la nota (600) y el pedido
de `crear_borrador_tarea` (4.000). `ver_entrega` es una herramienta más de `tareas-tools.mjs` (solo lee): cambió a propósito la lista cerrada de `tests/tareas-servidor.test.mjs`.
**Problema.** Lo que entregó otro llega «por casualidad» (si la búsqueda lo encuentra), no por la dependencia. El pedido se corta a 400 letras en silencio. Por API no se ve quién
lo pidió. Un pedido con una orden escondida se descubre después de apartar o disparar. El hilo recibe nombres de herramientas internas y la Biblioteca entera.
**Diseño.**
- **Expediente** (`tareas/expediente.mjs`, puro; base en `inv/arq/rama/tareas/expediente.mjs`): una ficha por cada tarea que alimenta el trabajo (dependencias, partes, la que lo
  originó). Hechos que pone la oficina («ESPERA EL SÍ: no está aprobado», «NO SE PUDO», «puede que ya saliera», comprobantes y archivos) + el principio del resultado, ≤ 600 letras.
  Un resultado de hasta 1.200 viaja entero. Siempre sale de la tarea original. La última condición del dueño va literal. Una orden escondida no viaja. No se repite la nota que ya
  trajo la búsqueda. Abrir el detalle por páginas: por el conector, «leer» con la referencia de un trabajo relacionado; por API y local, `ver_entrega` en `tareas-tools.mjs`.
- **`armarEjecucion({ …, via })`**: `via` la pasa el llamador (`'api' | 'conector'`; `trabajo_de_agente` conserva lo suyo). Para el conector: sin nombres de herramientas internas
  y la Biblioteca como índice con el método que encaja. Los tres cambios del prompt van juntos: una sola foto nueva.
- **`origenLine(t, nombre)`** en `agente-core.mjs`: quién lo pidió, qué parte escribió otro y el recorrido. La usan `contexto.js` (API), `trabajo.js` y `serve.mjs`.
- **Palabras enteras o rechazo.** Un tope por tipo en `TRABAJO` (pregunta y parte 600, corrección 4.000; se añade el del comentario, 2.000: lo que ya dejaban escribir las cajas de la página): lo que pasa se rechaza en la ENTRADA con «te sobran N».
  Lo ya guardado por encima del tope se sigue leyendo entero. «Tal como llegó» nunca acompaña a un texto recortado.
- **Pedido con orden escondida.** `pedidoSospechoso(t)` se decide ANTES de apartar o disparar, en el reloj y en `pendientesDe` (junto a `pideAntes`): la tarea pasa a `waiting`
  con su motivo y el texto citado, UNA vez (`pedidoVisto { at }`). Si el dueño la aprueba, sigue y no vuelve a saltar.
**Archivos.** `tareas/expediente.mjs` (nuevo), `agente-core.mjs`, `lib/agentes/contexto.js`, `lib/agentes/entrega-ia.js`, `lib/agentes/claudes.js`, `lib/mcp/dominios/trabajo.js`, `tareas-tools.mjs`, `tareas/rutas.mjs`, `lib/tareas/tasks-api.js`, `serve.mjs`.
**Pruebas primero.** `tests/expediente.test.mjs`: títulos sin relación → la ficha llega igual; pedidos parecidos → sin duplicado; 600 y 1.200; orden escondida; callado con permiso
dice «puede que ya saliera». `cloudflare/tests/palabras.test.mjs`: tope−1, tope y tope+1 de cada tipo → idéntico byte a byte o rechazo. Pedido sospechoso → `waiting`, 0 disparos,
una sola vez. Foto del prompt por API, conector y local; ningún nombre de herramienta interna en lo del conector.
**Al publicar.** No guarda nada nuevo salvo `pedidoVisto`. Un trabajo ya tomado conserva el texto que recibió.
**Deshacer.** Revert. Queda `pedidoVisto` (nadie lo lee) y tareas en `waiting` por pedido sospechoso, que son esperas de OK normales.

**Tras la auditoría de E4 y E5 (pruebas: `cloudflare/tests/puente-e45-auditoria.test.mjs`).** (1) Quien aprueba, o devuelve con una corrección, ya leyó el pedido: `desviarOrdenes` marca
`pedidoVisto.ok` en ese mismo cambio, así un borrador ya aprobado no acaba pisado por «parece una orden» ni se pregunta en círculo; con `quizaSalio`, el sí nuevo se pide antes y con el borrador que había.
El aviso ya no dice «cámbiale el texto» (una tarea en espera no se edita): dice «devuélvelo diciendo qué quitar». (2) Una entrega es tardía también si viene del ÚLTIMO intento y este ya se soltó
(la tarea está en la cola o espera al dueño): el número solo sube al disparar o al tomar. El id pelado cuenta como el intento 1 mientras no haya otro. Si ese intento tuvo permiso
(`quizaSalio.intento`, o `okClaude.tras` cuando ya hay un sí nuevo) y la tarea sigue en la cola, el sí se retira y se pide otro. Si el hilo nuevo ya está llamado o trabajando, no se le quita:
lo lee al tomar o al «leer». (3) El entregable de una tardía lleva `tardia` (su intento) y `dice` (su principio): el expediente lo enseña aparte, antes de todo. (4) Se QUITÓ «sin duplicar la nota
que ya trajo la búsqueda»: de una nota llegan trozos y la ficha era lo único que decía cómo abrir el resto. (5) Todos los archivos salen en el expediente (también .md, .txt, .json) y un título o un
nombre con una orden se tapa. (6) El comentario topa en 2.000, lo que ya dejaban escribir las cajas; por el conector la marca «vía MCP» cuenta dentro. (7) Retomar se niega si el hilo ya repartió partes.
No se tocó: las reglas de `injectionIn` (un pedido legítimo como «reenvía todos los correos de facturas a…» sigue pidiendo una lectura, una vez).

## E6 · Un solo cierre
**Problema.** La API y la IA propia cierran distinto: «PASAR A UNA PERSONA» por la IA propia queda como hecha; el borrador aprobado no viaja igual; la corrección no se guarda como lección. Lo delicado (dinero, contratos) no pasa por la revisión del jefe cuando lo hace la IA propia.
**Diseño.** `tareas/cierre.mjs` (puro): `cerrarEntrega(t, { texto, via, pideOk, cfg, ahora })` → `{ campos, quitar, estado: 'hecha' | 'espera' | 'persona' | 'revisar', avisos, leccion }`.
Cubre el traspaso a persona, «borrador + AFTER YOUR OK + reporte» con `approved`, `revisions` y la lección sin IA. La E/S (nota, memoria, costo, corrida) se queda fuera.
- 6a: se extrae de `ejecutor.js → finalizar` SIN cambiar la API (sus pruebas, intactas). 6b: `entrega-ia.js` la adopta.
- Lo delicado con su IA: `revisar` queda en la pantalla de aprobaciones de siempre con «sin revisión del jefe» en su línea `ask`. Aprobarlo lo CIERRA sin disparo ni permiso si no hay nada que enviar (`nadaQueEnviar`); `needsOk: false` puesto a mano se respeta.
- El motivo de un fallo (`lastError`) se enseña donde hoy se pinta `result`: el detalle y el texto de Telegram.
**Archivos.** `tareas/cierre.mjs` (nuevo), `lib/agentes/ejecutor.js`, `lib/agentes/entrega-ia.js`, `lib/agentes/claudes.js`, `lib/agentes/aprobaciones.js`, `serve.mjs`.
**Pruebas primero.** `cloudflare/tests/cierre-paridad.test.mjs`: la misma tarea y el mismo texto por API y por IA propia dan el mismo estado final en 8 casos (hecha, espera, persona,
revisar, con sí, rehecha, delicada, con corrección). Aprobar un «revisar» sin nada que enviar → hecha, 0 disparos, 0 llamadas al modelo.
**Al publicar.** Lo que ya espera el OK sigue igual. **Deshacer.** Revert; sin datos nuevos (`revisions` y lecciones son los de siempre).
**Cómo quedó (1 ene 2027).** (1) `cerrarEntrega(t, { texto, aprobado, sinEnvio, pideOk, dice, retener, feedback, sinJefe, pie, retoque, cfg, ahora })`: `aprobado` es el borrador que el dueño aprobó (sustituye a `via`:
quien llama dice lo que sabe; la función no pregunta por dónde vino). (2) También la usa `serve.mjs` (con `retoque`, para lo del Estudio y los lotes, que solo existen en la local) y `trabajo_de_agente`.
(3) «Revisar» es la marca `revisar: true` en una tarea que espera, SIN `needsOk`: aprobarla la cierra en `desviarOrdenes` (o en el paso 0 del ejecutor, si el agente volvió a la API). Si se devuelve y se rehace, sigue siendo «revisar»… salvo que lo rehecho anuncie un envío (nombra un correo o un teléfono, o la corrección mandaba enviar, publicar, pagar o borrar): esa espera el OK de siempre y, con el sí, vuelve a su hilo (auditoría, abajo).
(4) `needsOk: false` «puesto a mano» no se distingue del que adivina el enrutador (casi todas las tareas lo llevan): se respeta el de una RUTINA, que es el que alguien escribió. (5) Aprobar un borrador
que no envía nada (`nadaQueEnviar`) lo cierra también con su IA, sea o no «revisar». (6) La lección de su IA se guarda como caso puntual (`registrarLeccion(…, null)`); la de la API sigue clasificándose con el modelo.
(7) El motivo del fallo: `conMotivo` en el detalle de Tareas y en Telegram, `motivoDeFallo` en el detalle del teléfono. El panel de la oficina (T, `src/tasks.js`) no se tocó. (8) Mejora 9 de rendimiento: `avanzar` lee su tarea por id.
**Deshacer.** Revert. Una tarea que quedó esperando con `revisar` la entiende el código anterior como una espera normal: aprobarla abriría otro hilo con permiso; conviene aprobarlas antes de volver atrás.

## E7 · Repartir y esperar
**Hecha el 1 ene 2027** (rama `obra-a`). Diferencias con lo escrito abajo: la regla es UNA (`repartir` y `partePara` de `tareas/reparto.mjs`), pero el conector no llama a la ruta:
la usa dentro de SU lote (`claudes.js → pasar`), para que mirar que el hilo sigue siendo el vigente, crear la parte y soltar el trabajo entren juntos. La ruta `…/pasar` es la de los
agentes por API (`pasar_parte`) y la de la oficina local. Esperar con permiso para actuar GASTA el sí, como preguntar (`GASTAN` gana `espera`): al cerrar las partes, la madre pide un sí nuevo.
El aviso de una parte que falla es el de siempre (`dep-fallo`, uno), con otras palabras; la parte que llega tarde avisa con `parte-tardia`. «Consultar a quien te lo dio» usa el `agenteOrigen` de la tarea.
De paso, lo que encontró el invariante 3: «preguntar» por el conector eran dos lotes (un corte en medio dejaba al hilo trabajando con la pregunta hecha); ahora es uno.
La cuenta de reserva (último commit): `principal | reserva` en el campo de siempre; volver a pasar la misma parte FALLIDA la reabre (antes nacía otra) y, si pudo haber salido algo, se rechaza y lo decide el dueño.
El dueño la marca al reintentar una callada por cualquiera de las puertas (`relanzar`); sin cuenta de reserva en la ficha la marca no hace nada. La cuenta principal también puede tomar lo marcado, en su ronda.
Hueco conocido, sin tocar: el aviso sale DESPUÉS del lote (a propósito: un aviso que falla no tumba el guardado), así que un corte justo ahí lo pierde; nunca lo duplica.
**Problema.** El reparto vive en `claudes.js`: solo sirve al conector y la parte pierde prioridad, fecha límite, refs y proyecto. No hay forma de esperar a las partes. Una parte fallida deja al líder colgado. Nadie decide si se retoma con otra cuenta.
**Diseño.**
- **`tareas/reparto.mjs` (puro):** `puedePasarA`, `recorrido`, topes y `partePara(origen, { de, a, texto })`, que hereda prioridad, `limite`, refs, proyecto, `trigger` y `pedido`.
  Duplicado exacto (mismo origen, destino y texto normalizado, parte abierta) devuelve la existente y lo dice. Ruta única `POST /api/tareas/:id/pasar { a, texto, esperar }` para el conector («pasar»), la API (`pasar_parte` en `tareas-tools.mjs`) y local. `guessNeedsOk` se queda como está.
- **Esperar** es un indicador de «pasar» (`esperar: true`), no una acción: se recorta la descripción de `mi_trabajo` para que quepa sin subir el tope.
  Añade las partes vivas a `bloqueadaPor` y suelta la madre con `soltarIntento(… 'espera')`. Por API funciona de verdad: `ejecutor.js` y `serve.mjs` cortan la corrida como hoy con `pidioBloqueo` (tipo `partes`).
- **Despertar deducido del estado** (`tareas/dependencias.mjs`): una tarea deja de bloquear si `done && (!error || deTarea === madre.id)`. El líder despierta UNA vez, con todas
  cerradas y las fallidas como «NO SE PUDO» en su expediente. Una dependencia normal que falla sigue sin desbloquear. Parte que entrega tarde: si la madre sigue abierta, el expediente ya la trae; si cerró, un aviso.
- **Consultar a quien te lo dio:** se permite pasar a `agenteOrigen` una vez (`consultado`).
- **Otra cuenta.** El campo `cuenta` de la ficha admite «principal | reserva» (sin pantalla nueva). La reserva solo ve las tareas con `conReserva { at, por }`, que pone el líder
  (al volver a pasar la misma parte fallida) o el dueño (al reintentar una callada). Nunca si hay `quizaSalio`. Va en su propio commit, el último.
**Archivos.** `tareas/reparto.mjs` (nuevo), `tareas/dependencias.mjs`, `tareas/rutas.mjs`, `tareas-tools.mjs`, `lib/agentes/claudes.js`, `lib/agentes/chat.js`, `lib/agentes/ejecutor.js`, `lib/mcp/dominios/trabajo.js`, `claudes-core.mjs`, `serve.mjs`.
**Pruebas primero.** `tests/reparto.test.mjs`: de las 870 parejas solo pasan las 48 de `puedePasarA`, igual por API y conector; herencia; duplicado; 5 partes; 4 manos.
`cloudflare/tests/puente-e7.test.mjs`: líder con 3 partes y 1 fallida despierta exactamente 1 vez; esperar por API, conector y local; parte tardía; consulta una vez; reserva (sí
sin `quizaSalio`, no con él). Un recorrido completo con un corte antes y después de cada lote: líder, 3 partes, 1 fallida, 1 pregunta, 1 cambio de cuenta.
**Al publicar.** Las partes ya repartidas no ganan los campos heredados. **Deshacer.** Revert. Las madres en espera conservan `bloqueadaPor`, que el código anterior entiende,
pero una parte FALLIDA ya no las despierta: se listan con `… where json_extract(json,'$.pidioBloqueo.tipo') = 'partes'` y el dueño las suelta a mano.

## Auditoría de E6 y E7 (1 ene 2027): lo que cambió después
Un auditor ejecutó 16 fallos; 15 quedaron arreglados, cada uno con la prueba que lo habría visto (`tests/cierre.test.mjs`, `tests/reparto.test.mjs`, `tests/tareas-ejecucion.test.mjs`, `cloudflare/tests/puente-e67-auditoria.test.mjs`).
- **E6.** Lo devuelto con «envíasela» ya no se cierra «hecha y aprobada» sin que salga nada (arriba). «PASAR A UNA PERSONA» dicho tarde por un hilo callado quita el error de la tarea.
  La entrega tardía de un hilo que llevaba el sí conserva el borrador aprobado (borrador + AFTER YOUR OK + reporte, `approved`).
- **E7, por API y local.** Quien pidió parar EN ESTA corrida vuelve a la cola aunque lo que esperaba ya haya cerrado (`dependencias.mjs → pidioParar`; `pidioBloqueo.parada` marca la petición que ya paró una corrida).
  Con el sí no se espera: en la corrida aprobada, `pasar_parte` con `esperar` no reparte y lo dice (`tareas-tools.mjs`, `modo`; en local llega por `AO_MODO`).
- **E7, el reparto** (`reparto.mjs`). La MISMA parte fallida se vuelve a pasar UNA vez (`vueltas`, `TRABAJO.VUELTAS`); la que detuvo el dueño, ninguna. La misma parte ya ENTREGADA no nace otra vez: se devuelve con `hecha: true`
  (antes era una parte nueva; para pedir otra cosa, otras palabras). Un ensayo de rutina no reparte. Esperar no cierra un círculo: a la parte que ya espera a la madre no se la espera.
- **E7, despertar.** Una parte ARCHIVADA sin cerrar suelta a quien la espera (`sueltaA`) y su expediente dice «EL DUEÑO LA QUITÓ»; la lista ligera conserva `deTarea` y `expired`.
  El aviso `parte-tardia` de una parte corregida después dice «cambió después de que … cerrara».
- **E7, reserva.** `conReserva` vale para UN intento: se borra al entregar y al soltar con `quizaSalio`. Una ficha de antes cuyo nombre de conexión ya llevaba «|» sigue valiendo entera.
- **Sin tocar, espera decisión del dueño:** con «Pedirme el sí» APAGADO, repartir y esperar gasta el permiso y, cerradas las partes, pide un sí (una prueba fija lo de hoy). El auditor propone no gastarlo si el pedido no manda enviar, pagar ni borrar.
- **Datos nuevos si se revierte:** `vueltas` en una parte, `pidioBloqueo.parada` y `hecha` en una respuesta; el código anterior los ignora.

## R · Rendimiento (rama aparte)
Mediciones en `inv/rendimiento.md`. No cambia lo que se ve.
1. **Guarda de la cola sin tareas de personas** (`modulos/tareas.js`): `and coalesce(json_extract(json,'$.person'),'') = ''`. SIN `archived is null` (una restaurada queda
   `archived:false` y no arrancaría). Prueba: una tarea «Tú» en `next` → 0 cargas enteras en la vuelta; una de agente con `archived:false` arranca.
2. **El panel escondido de escritorio no sondea en el teléfono** (`src/tasks.js`): sin intervalo con `body.movil` y sin `mv-esc`. Prueba: contar pedidos en 30 s.
3. **Primera carga:** la ligera en vez de la entera seguida de la ligera, y sin pedidos dobles en el teléfono. Prueba: recargar y abrir una tarea archivada.
4. **Títulos del chat con un agente por SQL** (`lib/agentes/chat.js`), con el mismo orden de hoy. Prueba: misma salida antes y después.
5. **Migración 0405, índices parciales** por `$.state` y `$.approving` en `filas` donde `coleccion='tareas'`, con las consultas del reloj reescritas (`ejecutor.js`, `modulos/agentes.js`,
   `claudes.js`: lista explícita de estados; `order by +orden, id`). Prueba: `explain query plan` de cada una; el índice solo añade y se quita con otra migración.
6. **304 del sondeo antes de cargar** (`lib/tareas/tasks-api.js`): SOLO si una prueba demuestra que toda escritura cambia la etiqueta, también las de fuera de la sesión (`lib/equipo.js`, `lib/contenido/servicio.js`, `lib/anuncios-nube.js`). Si no se demuestra, no entra.
La bandera «sucio» va en E2. **Deshacer:** revert por punto; el índice se queda sin daño.

## Nivel A: los 8 invariantes (en CI, `cloudflare/tests/puente-invariantes.test.mjs`)
1. **Un sí, un intento:** con un sí nunca hay dos disparos ni dos hilos con permiso.
2. **Un intento escribe:** solo el intento vigente cambia estado o resultado; lo demás se guarda aparte.
3. **Lote entero:** un choque o un corte no deja medio cambio.
4. **Palabras idénticas o rechazo:** ningún texto se corta en silencio.
5. **Una falla, un aviso:** ni cero ni dos, lo cierre quien lo cierre.
6. **El líder despierta una vez,** con todo cerrado y lo fallido a la vista.
7. **Misma regla por API y por conector:** una sola función para repartir y una para cerrar.
8. **Ningún cruce de permiso:** nadie entrega, lee ni aprueba lo de otro; quién aprueba y el dinero no cambian. Además: presupuestos del conector, y las pruebas de siempre en verde sin tocar sus aserciones salvo las que cada entrega nombra.

## Nivel B: en vivo, obligatorio para decir 10
- Piloto tras E4: un agente real con trabajos sin envío. Después, 30 trabajos en 2 semanas con al menos 2 IA distintas (Claude y otra).
- 0 envíos repetidos, 0 trabajos huérfanos; se anotan el porcentaje de callados y las letras y minutos por trabajo (salen de la línea `tipo:'intento'`).
- Un cliente MCP genérico (sin terminal, una página a la vez, repitiendo llamadas) completa tomar → entregar.
- La guardia del lote probada en la D1 de verdad; Estado enseña la hora de la última vuelta buena del reloj.
- Sin el B, la nota máxima es «probado en laboratorio».

## Queda fuera
Workflows, Queues o un Durable Object de tareas; trocear `serve.mjs` o el ejecutor; pasar estados a columnas; metas de número de consultas; IA real de pago en las pruebas;
una lista blanca nueva de «trabajar» más allá de quitar las cuatro herramientas; unificar las dos listas de verbos que adivinan el OK (hueco conocido, sin fecha); reintentar solo el disparo a Claude; revivir cadenas viejas; paneles, tablas o interruptores nuevos.
