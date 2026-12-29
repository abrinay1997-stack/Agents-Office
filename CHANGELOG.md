# Changelog

## La cola ya no enseña piezas borradas — 29 dic 2026

Lo reportó Dimitri: la cola listaba una pieza publicada en parte que ya no se podía abrir.

- **Contenido:** al borrar una pieza que ya había terminado, su registro seguía en la cola hasta 60 días y contaba como fallo. Ya no se enseña ni se cuenta.
  Lo que todavía puede salir (programado, no se pudo quitar o quedó en duda) se sigue viendo. El registro se conserva: si la pieza vuelve de la papelera, no sale dos veces.
- **Dos pruebas que fallaban a ratos:** la del equipo en la barra leía un aviso que se borra solo a los 2,6 s; la de series podía hablar con el servidor de otra prueba que se quedó su puerto.

## La página de inicio, más fiel a los diseños — 28 dic 2026

Pedido del dueño, con los diseños de los personajes y las islas como referencia.

- **Peinados:** ya no se ve la cabeza por el hueco del pelo, por detrás ni de lado. COBROS sigue calvo arriba: así es su diseño.
- **Vuelta completa:** dentro de un departamento, arrastrar le da la vuelta entera a la isla, sin tope al costado. Al salir vuelve de frente y el logo siempre se lee.
- **Caras y objetos:** caras limpias, la lupa de DETECTIVE sin velo, el círculo de RADAR y los bordes de las islas como en el diseño.
- **Dirección y PanaClaw** se ven completas al entrar.
- **Sin temblor y más ligera:** se quita el suavizado en el tiempo, que movía la imagen en cada cuadro, costaba casi la mitad del dibujo y hacía bajar
  la calidad sola. Las tapas que venían a la misma altura del piso (Clientes, BukoFlow y Atelier) quedan separadas en `retoque.js`. La calidad se vuelve a medir desde cero (`ao.inicio.nivel2`).

## El conector ya no nombra una herramienta que no existe — 28 dic 2026

Lo reportó Dimitri (el agente que opera la oficina) al usarla por el conector.

- **Hablar con Dimitri:** decía que las tareas se crean con `crear_tarea`, que ahí no existe. Ahora dice `tareas_cambiar`.
  Lo mismo en `hacer`, que mandaba a `ver_anuncios` (es `anuncios`). Una prueba vigila que ninguna herramienta mande a otra que no se sirve.
- **Resumen de tareas:** «Por proyecto» dice que cuenta desde que empezó el proyecto y no solo los días del resumen; los departamentos llevan la clave que aceptan los filtros;
  y un paso que pasó al instante dice «menos de 1 min» en vez de «0 min».

## Cada departamento, con su propia marca — 27 dic 2026

- **La oficina:** las seis islas se leen en orden, del 1 al 6, cada una con el piso de su color y una placa con su símbolo,
  su número y sus tareas. Las teclas 1 a 6 siguen ese orden. Al entrar, la cabecera lleva el símbolo y la frase.
- **Tareas, calendario, Ajustes y Dimitri:** el símbolo sustituye al punto de color, y los departamentos salen siempre en el mismo orden.
- **El teléfono:** placas, símbolos y frases en Agentes, tareas, calendario y costos.
- Dentro de un departamento, las placas de los otros ya no se quedan a medias encima de los agentes.

## Se van los cinco agentes sin uso — 27 dic 2026

Pedido del dueño: la oficina queda con los 30 agentes que tienen instrucciones y avatar, más Dimitri.

- **Eliminados:** SEGUIMIENTO, CONTRATOS, TABLERO, COORDINADOR PROYECTOS e INFORMES CLIENTE. Nunca hicieron una tarea ni gastaron.
- **Guías:** la del informe para el cliente pasa a ENTREGA y la del reporte semanal, a BRÚJULA.
- Los escritorios de CLIENTES y ATELIER se juntan para no dejar huecos.

## Rutinas mensuales y medidas de tareas, legibles por el conector — 27 dic 2026

Reportado por Dimitri (Grok) al operar la oficina por el conector.

- **Rutinas:** una mensual dice «mensual, el primer lunes 09:00», no «(1.º, día 1)».
- **Resumen de tareas:** llega en palabras (fechas, tiempos y dólares), no como datos en bruto, y lo que terminan las
  personas sin área sale como «sin departamento».

## La oficina, en grafito y platino — 27 dic 2026

- **Página principal y lo demás:** la barra de arriba en grafito, fondos y textos en grises fríos en vez de crema, y el
  centro del Cerebro en grafito. Los colores de los departamentos no cambian: su identidad viene después.
- **Calendario:** blanco, con líneas finas. **Contenido:** gris platino con las casillas blancas. Los dos se leen fácil y no se confunden.
- **Estudio:** siempre en oscuro, aunque la oficina esté en claro, en la computadora y en el teléfono. Al salir vuelve tu tema.
- El naranja sale de los botones de la oficina: es de PanaClaw. El rojo, el ámbar y el verde siguen avisando igual.

## La oficina se llama «Agents Office» y estrena logo — 26 dic 2026

- **Nombre:** la barra, la pestaña, el acceso, la invitación, el panel, Dimitri y el conector dicen solo «Agents Office»,
  y la esquina, «by agentsoffice». PanaClaw queda como el negocio del que se escribe en Contenido, Anuncios y Estudio (`negocio`, aparte de `name`).
- **Logo:** La seda, blanco sobre negro, en el icono del teléfono, la pestaña, el acceso, la barra superior y el acceso
  directo de Windows. En un teléfono donde ya estaba instalada, el icono se renueva al quitarla y volver a añadirla.

## Aprobar un informe con pie ya no gasta IA — 26 dic 2026

- **Aprobar:** un informe que dice «Saldrá al aprobar: nada» se cierra sin llamar a la IA aunque después traiga las líneas
  «Skill», «Used» y «Fuentes». Si anuncia cualquier envío o cambio, corre como siempre.
- **Conector:** la fecha de Analíticas y el número de personas en Ajustes dicen lo que son.

## El conector ya no esconde las listas largas — 25 dic 2026

Reportado por Dimitri (Grok) al operar la oficina por el conector.

- **Listas vacías:** la primera página de una lista larga (tareas, galería, skills, Cerebro…) llegaba sin registros, solo
  con el cursor de la página siguiente. Ahora llegan las filas y, al final, el cursor.
- **Analíticas:** «Última foto» dice la fecha.
- **Fichas de agentes:** dicen el modelo que corre de verdad y de dónde sale, los conectores que llegan a su departamento
  y, aparte, los que su puesto nombra sin estar conectados. No cambia el reparto de modelos ni los permisos.

## Reintentar una red, mandar a un departamento y precios de video — 24 dic 2026

- **Contenido:** si una publicación salió en una red y falló en otra, «Reintentar en Facebook» (o la que sea) la manda
  otra vez solo ahí. Pide confirmación, lo que ya salió no se repite y lo dudoso no se ofrece.
- **Estudio en la nube:** «Mandar a un departamento» crea la tarea con el archivo de referencia, también desde el teléfono.
- **Precios de video:** la pantalla cobra lo mismo que el servidor según la resolución elegida, y un preset de video ya no
  cuenta la duración dos veces.

## Muse busca menos y cita mejor — 24 dic 2026

Tras la primera búsqueda real con Muse:

- **Gasto:** a Muse se le dice cuántas búsquedas puede hacer por pregunta; en la prueba hizo unas 13 para dos preguntas.
- **Fuentes:** al pie de la entrega van solo las páginas que respaldan la respuesta, no cualquier resultado.
- **Aprobar** un informe con fuentes que no tiene nada que enviar lo cierra sin llamar a la IA.

## La oficina, más rápida y con el diseño revisado — 24 dic 2026

Pedido del dueño: auditar todo y que se sienta una aplicación nativa.

- **Se puede instalar** en el teléfono y en la computadora como una aplicación (la oficina de la nube).
- **Diseño:** la campana va en la barra, Ajustes va en grupos, y lo que no bajaba o quedaba tapado ya se ve,
  también con el teléfono acostado.
- **Velocidad:** la versión del teléfono se guarda en el navegador y no se baja en cada visita.
- **Servidor:** ninguna llamada a la IA se queda colgada, los costos se apuntan siempre y el informe del lunes
  no se queda a medias.
- **Contenido:** lo que Meta no informa sale como «—» y no como cero; «Llenar la semana» pide los borradores.
- **Permisos:** solo un administrador borra lo aprobado y el historial dice quién aprobó.
- **Estudio:** lo que un servicio aceptó y no se pudo descargar cuenta en tus topes; los precios de Higgsfield
  ya no están por debajo de los que publica; al abrirlo se ve desde arriba, y los lotes apagados se explican.

## Muse o Claude, a elegir cada vez, y Muse también busca en internet — 24 dic 2026

Pedido del dueño: «¿no pueden tener las dos opciones y elegir cuál se va a usar cada vez?». Solo en la oficina de la nube.

- **Muse busca en internet** con el interruptor de siempre («Internet para los agentes»): hasta 6 búsquedas por tarea y 3 por mensaje, a US$0.0025 cada una más lo que lee. No abre páginas. Lo que encuentra se revisa antes de enseñárselo al agente y sus páginas van al pie de la entrega.
- **Elegir el modelo solo para esa vez:** al pedir una tarea (panel, vista Tareas, calendario y teléfono) y al escribirle a un agente. Sin elegir, va el de siempre de ese agente (Ajustes → Modelos). Solo salen los que tienen su clave puesta.

## Muse Spark para lo profundo, Muse Ember para lo ligero — 24 dic 2026

Pedido del dueño: Meta retiró Muse Spark «Contributor» el 16 dic 2026.

- **Muse Ember 1.1** entra al catálogo de Ajustes → Modelos con su precio (US$0.07 / US$0.35 por millón); Muse Spark 1.3 queda para el razonamiento profundo (US$1.25 / US$4.25).
- **Muse ya usa los conectores y mira imágenes** en tareas, chats y Dimitri, con los mismos candados. Antes esas tareas caían a Claude.
- **Margen para razonar:** Muse siempre piensa y eso gasta del tope de salida; las llamadas cortas ya no pueden quedar vacías.
- El iniciador de Windows (opción 2) usa los modelos nuevos: el retirado contestaba error.
- En el teléfono, guardar los modelos ya no borra el de «Conectar notas del Cerebro».

## El Cerebro aprende, se mide, se reacomoda, se revisa y entiende (issue #45) — 27 oct 2026

Pedido del dueño: implementar la mejora del Cerebro (ideas del issue #45): la «base segura» y el mapa entero en la nube.

- **Se mide antes de mejorar.** 54 preguntas sobre las 59 notas de fábrica y un medidor (`node scripts/evals-cerebro.mjs`): hoy la búsqueda de los agentes acierta la nota correcta entre las 5 primeras el 90,7 % de las veces (MRR 0,847). Otro medidor (`node cloudflare/scripts/evals-enlaces.mjs`) esconde cada enlace real y mira si la preselección de «Actualizar conexiones» lo encuentra: 76,7 %. La línea base queda guardada y las pruebas fallan si algo empeora.
- **El oro del mapa llega a la nube.** `GET /api/brain` ya trae lo que los agentes aprendieron (peso de cada nota y sinapsis doradas); antes iba vacío. La oficina local usa ahora la misma función.
- **«3 · Notas que tus agentes usan juntas» (gratis, sin IA).** Cuando un agente cita dos notas juntas en varios trabajos buenos y nadie las ha enlazado, «Actualizar conexiones» te las ofrece como enlace: tú eliges y se escribe como «Relacionadas» en la nota que sea tuya (nunca en una de fábrica, clave o de un agente), con DESHACER.
- **«4 · Reacomodar todo el mapa» (gratis).** El mapa 3D ya no depende de tu computadora ni de migrar: el botón lo recalcula entero en la nube con el mismo cálculo (d3-force), hasta 1.500 notas. **Todas las neuronas pueden moverse**; las notas no se tocan, solo el dibujo. El mapa anterior se guarda y puedes volver a él (una vez). Necesita un Worker de pago (el plan gratuito da 10 ms de CPU y esto usa ~0,3 s con tus 59 notas). Probado también en workerd real.
- **«5 · Notas repetidas o que se contradicen» (gratis).** Busca notas que dicen casi lo mismo y cifras (precios, porcentajes, plazos) que una nota da distintas de otra («Corporate $950» frente a «Corporate $850»). Una nota de fábrica manda sobre la tuya; entre dos tuyas decides tú. Solo avisa: no cambia nada. Si quieres, la IA confirma si de verdad se contradicen (unos centavos, con tu clic) y «Ya lo revisé» apunta el aviso para que no vuelva. Compara frases cortas, no «entiende» el texto: no ve un dato dicho con otras palabras. Se midió: 10 de 10 contradicciones plantadas, 0 falsos avisos con frases que no se contradicen y 0 avisos en tus 59 notas de fábrica.
- **«6 · Buscar por significado» (apagado hasta que lo midas).** Los agentes encuentran las notas por sus palabras; con significado también las que dicen lo mismo con otras palabras (por ejemplo, «cuánto tiempo guarda eBot las conversaciones» frente a «se borran solas a los 90 días»). Se indexa a mano (por lotes), se mide con las 54 preguntas de prueba —palabras frente a palabras + significado— y solo entonces lo enciendes. Si el modelo falla, todo sigue por palabras. Necesita un modelo: Workers AI (aún no declarado en la configuración de Cloudflare; se propone en un cambio aparte) o una clave de Gemini, OpenAI o Voyage.
- **Un arreglo de paso:** limpiar o aplicar adelantaba la fecha del mapa y las notas editadas que aún esperaban a la IA dejaban de salir; la referencia ahora se fija antes de escribir.
- Pruebas: `tests/cerebro-evals.test.mjs`, `tests/memory-grafo.test.mjs`, `cloudflare/tests/cerebro-aprendido.test.mjs` (8), `cloudflare/tests/cerebro-evals-enlaces.test.mjs` `cloudflare/tests/cerebro-mapa.test.mjs` (7), `cloudflare/tests/cerebro-calidad.test.mjs` (9), `cloudflare/tests/cerebro-significado.test.mjs` (11), `cloudflare/tests/cerebro-mapa-vivo.test.mjs` (workerd real) y 6 recorridos nuevos en `navegador-conexiones.test.mjs`. Además, una prueba de `vivo.test.mjs` estaba desactualizada desde el cambio de «Mías» por cuenta (el 26 oct) y no se notaba porque en CI se salta: ahora mira la lista de quien creó la tarea.

## Plan del chat interno del equipo — 27 oct 2026

Pedido del dueño: «me interesa tener un chat interno como lo tienen en D'CASA… y dejar el plan escrito de un módulo de chat dentro».

- **Solo un plan, nada construido:** `docs/plan-chat-interno.md`. Estudié el repositorio de D'CASA (solo lectura) y lo primero que cuenta el plan es que **D'CASA no tiene un chat propio entre personas: usa el de Odoo**, con retoques (el contador rojo que late, las notas internas con @mención y aviso por Telegram, la presencia «está escribiendo», los avisos que nunca tumban la acción). El plan copia esa experiencia sobre lo que ya tiene la oficina (cuentas y roles, el `Hub` de presencia, Telegram, las tareas para una persona, R2).
- Incluye el modelo de datos, las rutas, el tiempo real dirigido, las pantallas, la seguridad, las fases C0–C6 y **siete decisiones que espera del dueño**.

## «Actualizar conexiones» del Cerebro en la nube — 27 oct 2026

Pedido del dueño: «un botón de actualizar que no esté siempre en vivo: que conecte con IA las notas nuevas y limpie lo que quedó de las notas que borro».

- **Un botón a mano** (Cerebro → Herramientas → «🔄 Actualizar conexiones»; en el celular, el chip del mismo nombre; solo administradores, solo en la nube). Nada corre solo: tú decides cuándo.
- **1 · Limpiar el mapa (gratis).** Las neuronas que ya estaban NO se mueven (un Worker no calcula fuerzas). Se quitan las de notas borradas con sus líneas, se corrige el tamaño de las vecinas, las notas que ganaron o perdieron enlaces pasan de las conectadas al anillo (o al revés), se recalculan las menciones, se olvida lo que los agentes aprendieron de notas que ya no existen y se **enseñan** los `[[enlaces]]` de otras notas que apuntan a una que se fue (sus textos no se tocan). El mapa limpio se guarda en D1.
- **2 · Conectar con IA (unos centavos, con tu visto bueno).** Para las notas nuevas o editadas desde la última vez (y las que nunca tuvieron enlaces; hasta 24 por vuelta) la búsqueda por palabras preselecciona las ~25 notas más parecidas y el modelo de la función **«Conectar notas del Cerebro»** (Ajustes → Modelos) dice a cuáles enlazarla y por qué. Solo puede elegir de esa lista; lo que lee pasa por el detector de órdenes escondidas. Eliges con casillas, se escribe una sección «Relacionadas» al final de LA NOTA NUEVA y hay **DESHACER** (si nadie la editó después). Se ve el costo aproximado antes y el real después (libro de costos, tipo `cerebro`).
- **Si alguien edita una nota mientras revisas las casillas, lo que la IA proponía no se escribe** (cada propuesta lleva la versión de la nota que leyó) y la nota vuelve a salir.
- **Las 59 notas de fábrica y las notas clave (`CLAUDE`, `index`, `voice`…) nunca se escriben** ni lo intenta la IA: solo se pueden enlazar desde una nota tuya. Las entregas de los agentes entran al mapa pero no se mandan a la IA.
- Archivos: `cloudflare/worker/lib/conexiones.js` (lo puro y lo de D1), `worker/modulos/conexiones.js` (`/api/brain/actualizar`), `public/nube-cerebro.js` (la pantalla, para escritorio y celular; la trae `nube.js` la primera vez), estilos en `nube.css`. La página de la oficina solo gana un botón (`src/brain.js`, `src/movil/vistas/cerebro.js`).
- Pruebas: `cloudflare/tests/cerebro-conexiones.test.mjs` (15, con las 59 notas reales y una IA de mentira) y `cloudflare/tests/navegador-conexiones.test.mjs` (la página real: recorrido completo a 1280 px; 320, 360, 390 y 430 px con botones de 44 px y letra de 16 px; un nombre con HTML se pinta como texto; un editor no ve el botón).
- Pendiente para más adelante (issue en GitHub): un algoritmo de grafo y sinapsis mejor que el actual.

## Dimitri, un chat por cuenta — 27 oct 2026

Pedido del dueño: «¿ya cada usuario tiene su propio chat con Dimitri? ¿Avalon ve lo que hablo con él?».

- **Cada administrador tiene SU conversación** con Dimitri en la nube: su chat, su historial de conversaciones y el resumen de su sesión. Nadie lee la de otro, ni abriéndola por su id (404). Antes eran comunes. La conversación que ya existía pasa a la cuenta del dueño (el administrador más antiguo; migración `0101_dimitri_por_cuenta.sql`).
- Por Telegram, cada persona usa el chat de su cuenta (la que tiene su id registrado en Ajustes → Telegram; el dueño del bot, el del dueño). El resumen del lunes llega al chat de cada administrador y los «Listos: …» de los creativos, al de quien los pidió.
- **La cabecera de Dimitri** dice «🔒 solo tú ves este chat» y enseña el **gasto de IA del mes** frente a su tope. **Renombrar** una conversación guardada (escritorio y teléfono).
- **El mapa del Cerebro en la nube:** una nota nueva con `[[enlaces]]` a notas del mapa entra conectada (antes quedaba suelta hasta migrar).
- Pruebas: `cloudflare/tests/dimitri-salas.test.mjs` y las de historial, sesión larga, Dimitri, restablecer y Cerebro ya contra salas.

## Auditoría de Dimitri: consulta, habla claro, se le ve trabajar, y el Cerebro se escribe — 27 oct 2026

Pedido del dueño: que Dimitri conozca la oficina «absolutamente toda», sepa quién hizo cada cosa, hable natural y corto, diga qué IA usa, use los conectores y pueda añadir a una nota; y poder escribir, editar y borrar notas propias en el Cerebro. Informe y plan por fases: `docs/auditoria-dimitri-2026-10-27.md` (estudiando a BRIAN, el asistente de D'CASA; solo ideas, nada de código).

- **La guía de la oficina** (`guia-oficina.mjs`, 45 entradas) en el prompt por mensaje (`<guia>`), con índice siempre y la herramienta `buscar_en_guia`. Regla nueva: una función nueva entra a la guía en el mismo cambio (prueba de cobertura).
- **Consultas** (nube): 18 herramientas de lectura en un bucle corto (6 llamadas, 10 consultas) —tareas y su bitácora, quién hizo qué, agentes con sus skills y su Biblioteca, equipo, Cerebro, Contenido, anuncios, analíticas, galería, rutinas, costos, aprobaciones y conectores de lectura—, todas por el escudo contra órdenes escondidas y el guardián; ninguna escribe.
- **Se ve trabajar:** pasos en vivo (NDJSON `paso`) y «Consulté N cosas» guardado, en escritorio y celular; «IA: … · cambiar» en la cabecera y «Corres con …» en su prompt.
- **Voz:** bloque «CÓMO HABLAS» primero en el prompt; el resumen del lunes, de ≤ 110 palabras y sin títulos (nube y local).
- **Prompt en dos partes** (`systemPromptParts`): lo fijo con marca de caché del proveedor; lo variable (hora, equipo, notas, estado, guía) aparte. El roster trae las skills y los métodos de la Biblioteca de cada jefe (en la nube no veía ninguno).
- **El Cerebro se escribe:** `POST|PUT /api/note`, `/api/note/append`, papelera para **cualquier** nota (30 días, vuelve a su carpeta) en local y nube (migración `0100_notas_papelera.sql`), editor y «✎ Nueva nota» en escritorio y celular, sin pisar lo que otra persona cambió. Dimitri: `nota_crear` y `nota_agregar` (nunca reemplazar ni borrar), con clic y DESHACER.
- **Pruebas nuevas:** `tests/guia-oficina`, `tests/dimitri-auditoria`, `tests/cerebro-escribir`, `cloudflare/tests/dimitri-consultas` (13 casos con un modelo de mentira que pide herramientas) y `cloudflare/tests/cerebro-escribir`.

## Dimitri conoce al equipo, sabe quién le escribe y deja listas de tareas hechas para una persona — 26 oct 2026

Pedido del dueño: le preguntó a Dimitri cuántos usuarios administrativos hay porque quería que le dejara una lista de tareas hecha a su pareja (administrativa); Dimitri contestó que no veía usuarios, solo 35 escritorios, y que no sabía quién le escribía.

- **`<equipo>` en lo que lee Dimitri:** «Te escribe ahora: …» (la cuenta de la sesión con su rol; por Telegram, la persona de Ajustes → Equipo con ese id; en la oficina local sin cuentas, «el dueño») y **las personas del equipo** con su rol y cuántas tareas abiertas tiene cada una (cuentas de la plataforma + Ajustes → Equipo). «Para mí» es quien escribe. Cada mensaje queda firmado: Dimitri lee «Avalon: …» y no «Dueño: …», y la página rotula «Avalon escribió:» en los mensajes de otra cuenta.
- **Listas de tareas para una persona, hechas:** una pieza del plan puede ir a **una persona** (`"dept":"persona"`, con su nombre; el nombre se comprueba contra el equipo: uno que no existe no se inventa, la pieza queda en la lista de quien escribe y se dice) con sus **pasos** (hasta 12), **prioridad**, **fecha límite**, **«espera a…»** y el **proyecto**, como cualquier tarea. ENVIAR A LOS JEFES las deja en SU lista (Tareas → Mías), le avisa, y quien lo pidió las sigue en **Delegadas**. En la tarjeta del plan, el destino ofrece «Personas del equipo» y los pasos se ven.
- **«Para mí» de Dimitri es de quien escribe:** en la nube, una pieza «tuya» nace con el nombre de la cuenta que la pidió (antes iba a la lista común del dueño).
- **`mia_delegar` también a una persona** («pásale a Avalon lo de cobrarle a Sol»): tarjeta que espera el clic, DESHACER la devuelve. Las ops de Dimitri en la nube corren ahora como la cuenta que pulsa HACER (antes, como un dueño genérico: no encontraba las tareas con tu nombre).
- **Pruebas:** `tests/sub-equipo.test.mjs` (lo puro y el `serve.mjs` real: equipo, quién escribe por Telegram, lista para Avalon con proyecto y pasos, `mia_delegar` a una persona) y `cloudflare/tests/dimitri-equipo.test.mjs` (cuentas de verdad con la D1 en memoria: lo que ve cada quien en su Mías).

## Asignar tareas a las personas de la plataforma y carpetas del Estudio en el teléfono — 26 oct 2026

Pedido del dueño: «no se pueden asignar las tareas a los usuarios que son administradores o aparte del equipo; en Mías deberían estar las tareas que se asignan… yo puedo definir quién va a ser esa tarea, no solo el equipo de agentes sino los usuarios de la plataforma», y «en la versión móvil poder crear carpetas en el Estudio y organizar imágenes fácil».

- **Asignar a una persona:** «Quién la hace» (campo de Tareas, menú del panel T, campo del teléfono, hoja de nueva tarea del calendario y «Añadir tarea» de un proyecto) ofrece **Para mí**, **Personas del equipo** (las cuentas de la plataforma —administradores, editores, solo lectura— y las de Ajustes → Equipo) y **Un agente de…**. La tarea asignada es de esa persona: le sale en SU Mías, quien la asignó la sigue en **Delegadas** (`delegada.por`), y a la persona le llega un aviso. «Delegar…» en el detalle (escritorio y teléfono) lista a las mismas personas. API: `POST /api/tareas/mias { persona }` y `/delegar { a: 'persona' }`; `GET /api/team` trae las cuentas (`usuario`, `rol`) y `yo`.
- **Mías es de cada cuenta (nube):** `tareas/identidad.mjs` — sin cuentas (oficina local) mis tareas son las de `'Tú'`, como siempre; en la nube son las de mi nombre y, si soy administrador, también las del dueño (Telegram, Dimitri, un agente bloqueado). «Para mí» ahora es de la cuenta que lo pide, el cronómetro y «hecha» firman con su nombre, un editor no se lleva la tarea que otra cuenta tiene (quien la delegó la recupera con DESHACER) y «Tú» es un nombre reservado. La página rehace sus listas al saber quién eres (`ao:yo`).
- **Estudio en el teléfono:** `+ Carpeta` y **Seleccionar** a la vista; con varias imágenes elegidas, **Mover a…** (una carpeta, «Sin carpeta» o «Nueva carpeta…» que ya las lleva dentro); desde el visor, «Mover a una carpeta…»; cada carpeta abierta trae **Renombrar** y **Eliminar** (sus imágenes se quedan, sin carpeta). Todo avisa con DESHACER; lo que se crea dentro de una carpeta abierta se guarda ahí y la pestaña Crear lo dice.
- **Pruebas:** `tests/tareas-identidad.test.mjs`, `cloudflare/tests/tareas-asignar.test.mjs`, `tests/movil-estudio-carpetas.test.mjs`, y en navegador de teléfono `scripts/tareas-asignar-recorrido.mjs` y `scripts/movil-carpetas-recorrido.mjs`. Se adaptaron cuatro pruebas viejas que daban por hecho que «para mí» era siempre «Tú» en la nube.

## MiniMax con tu key: la música está cerrada — 10 oct 2026

- **Probado con tu key de MiniMax:** la imagen, la voz en español y la lista de voces (332, 47 en español) funcionan.
- **La música no:** MiniMax ya no la da a cuentas nuevas, **tampoco con los modelos gratis** (su documentación decía lo contrario). Antes la oficina te decía «usa el modelo gratis», que tampoco funciona. Ahora dice lo que pasa y no lo reintenta.
- Test nuevo en `minimax` con la respuesta real de MiniMax.

## Anuncios: la API de conversiones (lo que faltaba de la Fase A6) — 10 oct 2026

La oficina ya le puede decir a Meta **qué se vendió y quién escribió en serio**, desde la oficina y no desde el navegador del cliente (el píxel se pierde con bloqueadores y con iOS). Así Meta aprende qué anuncios traen clientes de verdad. **Viene apagada**: el dueño todavía no dijo si vende en una web o por mensajes, así que están las dos vías y se enciende la que use.
- **Ajustes → Anuncios:** «API de conversiones» (apagada), «Eventos que se mandan» (compras y contactos) y «Código de prueba de eventos». Usa el mismo «Píxel o conjunto de datos» de antes y el token de siempre (`META_ACCESS_TOKEN`); nada secreto en archivos.
- **Si vendes en una web:** un pago que llega por un disparador de Stripe va como **compra** con su importe; un formulario, como **contacto** (con la dirección de la página, si la trae). Un disparador con `"conversion": false` no manda nada. Tu tienda, Zapier o n8n también pueden avisar directo (`POST /api/anuncios/conversiones/webhook`, con `AO_HOOK_TOKEN`); si mandan el mismo `event_id` que tu píxel, Meta lo cuenta una vez.
- **Si vendes por mensajes:** en una conversación privada de la Bandeja, **«Registrar venta»** (con el importe) o **«Registrar contacto calificado»** (a Meta le llega como «contacto calificado», QualifiedLead: así aprende a buscar gente de más calidad). Va la página y el id del cliente en ella; ningún nombre ni texto de la conversación.
- **Nada personal en claro:** el correo y el teléfono se cifran (SHA-256) antes de guardarse; lo que se ve en la oficina y lo que queda en el registro (`data/audit/`, «conversiones») no lleva ni correo, ni teléfono, ni el cifrado. Solo el dueño registra: un agente, Dimitri o el asistente reciben un «no».
- **Si Meta falla de paso, se reintenta solo** (1, 5, 15 min, 1 h, 6 h); lo que pasa de 7 días esperando se descarta (Meta ya no lo toma). Todo va por el mismo cliente de Meta (su freno por uso y su versión).
- **Anuncios → Resumen → Medir** dice si está apagada o encendida, lo enviado hoy y el último error, explica cuándo conviene cada vía y tiene «Mandar un evento de prueba». **Ajustes → Estado** tiene la línea «Conversiones» cuando está encendida.
- **El ROAS:** si el píxel no lo da pero registraste ventas por aquí, sale de esas ventas (lo vendido en 30 días entre lo gastado en anuncios) y lo dice: son todas tus ventas registradas, no solo las que Meta atribuye a los anuncios.
- Con el token real: `node scripts/check-meta-conversiones.mjs` (no manda nada) y `--probar` (UN evento con el código de prueba). Tests: `anuncios-conversiones` y el Meta de mentira aprende `/<conjunto>/events` con las reglas de Meta.

## Estudio: los presets también en video, y fichas rápidas en Voz y Música — 10 oct 2026

Fases F5 y F6 del banco de presets (`docs/propuesta-banco-presets.md`). Los 53 presets de video ya existían; faltaba dónde usarlos.
- **Video tiene Básico y Avanzado**, como la imagen. En Avanzado sale el paso **«Presets de video»**: cuatro puertas (Desde texto · Animar mi foto · Con referencias · Editar un video), que son atajos y nunca borran nada, y el banco de video con la tecla **B** (o «/» al principio de la idea): buscador, sus siete grupos (movimiento de cámara, distancia, producto, look, editar, formato y sonido), la pila con Suave · Normal · Fuerte, «Mi receta» y «Guardar como preset».
- **El material es el del paso 4** (primer y último fotograma, referencias, un video), el de siempre: lo que admite el modelo elegido se ve donde siempre y nada se pide dos veces. El banco dice qué hay («primer fotograma · el video de guía»).
- **Las reglas del clip, a la vista antes de gastar:** un movimiento de cámara por clip, el aviso del giro 360 (y si el producto es tela o vidrio), el bucle, «de una foto a otra», el sonido. Lo que no se puede sale como «No se puede: …», el motivo va junto a GENERAR y **no se genera**. Si el modelo no puede, un botón «Usar …» con uno encendido que sí (decides tú).
- **Movimiento del sujeto:** un botón que copia el movimiento de un video de guía (baile, gesto, recorrido); pide el video y lo manda como guía.
- **El modelo y el formato siguen siendo los tuyos.** Si un preset de formato pide otro («Reel» es 9:16 y tienes 16:9), se dice y «Poner 9:16» lo cambia con un clic.
- **El escenario 3D en video** dice dónde empieza la cámara, y el preset hacia dónde va («al empezar · la cámara se acerca»).
- **Voz y Música:** fichas rápidas que rellenan los ajustes (jingle con letra, fondo para reel, corporativo, lo-fi, tropical; voz para anuncio, tutorial, oferta), con DESHACER. No generan nada: lo que ponen se ve y se cambia en «Formato y ajustes».
- GENERAR pasa por `/api/media/presets/compile` (no gasta) y `/apply` (gasta, con tu clic y por los topes), que ahora aceptan video. Una receta de video se guarda como preset de video.
- Todo viaja en el paquete aparte del Estudio: la página principal creció 1 KB.
- Tests: `presets-banco-video`. Recorrido: `node scripts/presets-video-recorrido.mjs` (390, 1024 con Dimitri y 1512, claro y oscuro; axe sin fallos).

## Contenido: a qué cuenta sale cada pieza — 9 oct 2026

Pedido del dueño: «poder programar por cuenta o usuario: cuando voy a programar no sé a qué cuenta se programará de todas las que puedo ver».
- **«Publicar en»** en el editor de la pieza: por Instagram y por Facebook, la cuenta en que sale, siempre a la vista («Sale en @pana.claw · PanaClaw»), y «Cambiar» con las demás (foto, nombre, @usuario). Una que no puede publicar (un Instagram sin página de Facebook vinculada, o con Metricool una que no es de su marca) dice por qué y no se puede elegir. Sin Meta: «Sin Meta conectada: saldrá por la cuenta de Ajustes». La vista previa sale con la cuenta elegida y su foto.
- **La pieza la guarda** (`cuentas` en la cabecera de la nota, como `formatos`). Nace con la de Ajustes (`contenido.metaPagina` y su Instagram): para quien no elige, nada cambia. Cambiar la cuenta de una aprobada le quita el OK; lo aprobado antes no se suelta.
- **Publicar:** con Meta directo sale en esa página y ese Instagram, con el token de esa página (cambiar la cuenta lo reprograma); una cuenta que el token ya no ve o sin página falla con su motivo. Metricool no publica en otra cuenta que la de su marca: falla y lo dice. El simulacro apunta la cuenta.
- **El calendario:** cada tarjeta y la vista previa al pasar dicen la cuenta («@pana.claw»), Programación también, y un **filtro por cuenta** junto a las redes (se recuerda, `ao.ct.cuenta`).
- **Agentes:** `crear_borrador` y `mejorar_borrador` aceptan `cuentas`; `ver_calendario_contenido` y `ver_pieza` dicen dónde sale cada red y, con varias cuentas, la lista de ids.
- `GET /api/contenido/cuentas` (ligera: lo que ya se sabe de Meta). Tests: `contenido-cuentas` (y el Meta de mentira publica en cualquier página e Instagram). Recorridos: `editor-contenido-recorrido` y `tarjetas-contenido-recorrido`, con la demo (axe sin fallos).

## Analíticas: cada cuenta por separado — 9 oct 2026

- **Elige una cuenta** (arriba, con su foto o su inicial, agrupadas por red; en el teléfono, un desplegable): las cifras, la evolución, los formatos, las horas y las que más movieron pasan a ser **solo de esa cuenta**, y arriba dice cuál ves («Viendo @pana.claw · Instagram»). Con varias, la suma, y dice cuántas suma. Se recuerda.
- **Comparar cuentas:** una tabla con una fila por cuenta (seguidores y lo ganado, alcance, interacciones, publicaciones del periodo), que se ordena por cualquier columna; un clic en una fila la elige. En el teléfono, tarjetas.
- Cada cuenta dice su última foto o que falló. Elegir una red deja solo sus cuentas.
- **El informe del mes** se puede pedir de una cuenta sola (se guarda como `AAAA-MM redes <cuenta>.md`); el de todas trae una línea por cuenta. **`ver_analiticas`** de los agentes acepta `cuenta` (@usuario, nombre o id) y, sin ella, da una línea por cuenta además del total.
- A 1024 con Dimitri al lado, la banda de Analíticas ya no deja fuera INSTAGRAM y FACEBOOK.
- Tests: `analiticas-cuentas` y el filtro en `contenido-cifras`. Recorrido: `node scripts/analiticas-cuentas-recorrido.mjs` (1512 claro y oscuro, 1024 con Dimitri, 390; axe sin fallos).

## Primera prueba con el token real de Meta — 9 oct 2026

- **Funcionan con tu cuenta:** publicar, Anuncios (la cuenta Bukoflow, en USD y hora de Panamá) y los comentarios de Instagram y Facebook, con el nombre y el texto de tus clientes.
- **Arreglado un fallo que solo salía con Meta de verdad:** las cifras diarias de los anuncios se pedían con el rango de fechas mal escrito (`[object Object]`), y Meta las rechazaba. El Meta de mentira ahora lo rechaza igual que Meta, y hay un test.
- **Verificado:** Instagram acepta las imágenes que la oficina le pasa desde Facebook; también `effective_instagram_media_id` y los adjuntos de los mensajes (`attachments`).
- **Pendiente en Meta:** los mensajes privados llegan sin texto hasta tener el acceso avanzado, y una cuenta de Instagram tiene desactivado «Permitir el acceso a los mensajes».

## Anuncios de Meta, Fases A6 y A7: medir y el informe del mes — 9 oct 2026

- **«Crear indicadores»** (Anuncios → Resumen → Medir) lleva a «Cómo va el negocio» el **gasto del mes** y el **costo por resultado de 30 días**, con su tendencia. Son las mismas cifras del panel y se ponen al día con cada lectura de Meta (un punto por día).
- **El ROAS** (lo vendido por cada dólar de anuncios) solo se crea si hay píxel y compras medidas. Si no, el panel dice por qué: un ROAS de 0 sin píxel mentiría.
- **El informe de anuncios del mes**, sin un modelo de por medio: lo gastado, cada campaña con sus resultados y su costo por resultado, los mejores creativos, las sugerencias que aplicaste y qué pasó después, y lo que se pausó o activó. Lo que no se sabe dice «sin datos». En el mes en curso dice «lo que va del mes».
- Se abre en una ventana con el selector de mes y **«Guardar en el Cerebro»**: queda en `Agents Office/informes/AAAA-MM anuncios.md`, que no viaja por GitHub. El resumen del lunes cita el del mes anterior en una línea.
- Los agentes lo leen con `ver_informe_anuncios`. Guardarlo y crear los indicadores es solo tuyo.
- **La API de conversiones** (servidor a servidor) queda pendiente: se hace cuando confirmes que vendes en una web y qué eventos importan.
- Tests: `anuncios-informe` y `anuncios-mcp`. Recorrido: el informe en la demo (abrir, cambiar de mes, «sin datos») y el botón de indicadores, con axe sin fallos. La página no creció: todo va en el paquete de Anuncios.
- **`npm test` y el check corren 4 archivos de tests a la vez** (antes, uno por núcleo). Muchos levantan su propio servidor, y con 7 a la vez fallaban al azar por pura carga, cada vez uno distinto. Con 4 pasan siempre y tardan lo mismo (unos 2 minutos).

## La Bandeja con Meta, Fase B2: los mensajes privados — 9 oct 2026

- **Los mensajes privados de Instagram y Messenger** llegan a la Bandeja como conversaciones. Ves el hilo con la hora de cada mensaje y las imágenes que te mandan (solo si vienen de Meta).
- **La ventana de 24 horas, siempre a la vista:** «puedes responder durante 5 h más». Si se cierra, la oficina **no deja responder** (lo frena el servidor, sin llamar a Meta) y dice por qué. Si el cliente vuelve a escribir, se abre otra vez.
- **Responder** es tuyo, con el segundo clic y una sola vez. El texto tiene un límite de 1.000 caracteres, con contador. El agente deja el borrador.
- **Sin el acceso avanzado de Meta**, que es obligatorio para leer los mensajes de tus clientes, una franja dice qué falta y cómo pedirlo. Los comentarios siguen llegando.
- **Telegram** avisa de mensajes nuevos con lo que te queda para responder, sin saturarte.
- `scripts/check-meta-bandeja.mjs` lee también las conversaciones con el token real, sin enviar nada.
- La conversación viaja en el paquete del editor: la página principal solo crece 4,9 KB.

## Anuncios de Meta, Fase A4: impulsar lo que ya salió — 9 oct 2026

- **«Impulsar»** en una pieza ya publicada de Contenido (un botón por red si salió en las dos) y en «Las que más movieron» de Analíticas. Abre Anuncios con un borrador de campaña que usa **esa misma publicación**: no hay que subir nada ni reescribir el texto, solo elegir la llamada a la acción. Por defecto: «que me escriban», Advantage+, US$5 al día y 7 días.
- **Antes de crear, Meta dice si se puede impulsar.** Por ejemplo, no deja con música con derechos. Si no se puede, se dice por qué y no se crea.
- **Se crea en pausa**, como todo; activarla te pide los dos clics.
- La sugerencia de la IA «impulsa esta publicación, que funcionó» ya se puede aplicar. Antes respondía «falta la A4».
- Impulsar dos veces la misma publicación no crea dos borradores.
- Tests: `anuncios-impulsar`. Recorrido: de «Impulsar» en Analíticas a la campaña creada en pausa, con axe sin fallos.

## La Bandeja con Meta, Fase B1: los comentarios — 9 oct 2026

- **Los comentarios de Instagram y Facebook llegan a la Bandeja directamente de Meta**, sin Metricool, y también **los de tus anuncios**, marcados «EN UN ANUNCIO» con un botón que lleva a esa campaña en Anuncios.
- Cada comentario muestra la publicación de la que viene y, si es una respuesta, a qué comentario responde.
- **Responder** sigue siendo solo tuyo, con un segundo clic y **una sola vez**, aunque la oficina se apague a mitad del envío.
- **Ocultar o mostrar** un comentario (nunca borrarlo), con DESHACER. A un comentario oculto no se puede responder, y la Bandeja lo dice.
- **El agente** deja el borrador de la respuesta y puede **sugerir** ocultar un comentario (insultos, spam). Solo lo sugiere.
- **Ajustes → Contenido → «La Bandeja trae de»:** Meta, Metricool o las dos. Por defecto, Meta si hay token. Lo que llega por las dos fuentes se muestra una sola vez.
- **Telegram** avisa de comentarios nuevos sin saturarte (como mucho uno cada 15 minutos, con «y N más»).
- Lo que escribe un cliente sigue pasando por el filtro de órdenes escondidas (🛡).
- `scripts/check-meta-bandeja.mjs`, para el token real: solo lee.
- `check.mjs`: el paso de la rutina escrita en la barra espera a que el menú se vea; antes fallaba a veces en un servidor de CI lento.
- **Arreglo en Windows: ya no se pierden guardados.** La oficina guarda escribiendo un archivo temporal y renombrándolo encima del bueno. En Windows, ese renombrado falla unos milisegundos si otro programa tiene el archivo abierto (la página, un antivirus), y el guardado se perdía en silencio: por ejemplo, el aviso «el piloto pausó tu anuncio», o un cambio en una tarea.
  - Ahora `fs-seguro.mjs` reintenta y, si no puede, copia el contenido encima.
  - Lo usan los 31 archivos del servidor que guardan.
  - Así se explicaban también los tests que fallaban de vez en cuando con la máquina cargada.

## Anuncios de Meta, Fase A5: la IA que mejora las campañas — 9 oct 2026

- **Sugerencias**, una pestaña nueva. Después de cada lectura de cifras, la oficina revisa tus campañas con las reglas del plan:
  - **no tocar** lo que está aprendiendo, y **esperar** antes de juzgar;
  - **cortar** lo que gasta sin resultados;
  - **creativos nuevos** cuando un anuncio se cansa, sin subir el presupuesto;
  - **escalar** un 20 % lo que va bien;
  - **juntar** conjuntos que no salen del aprendizaje;
  - lo **rechazado**, con su texto corregido como borrador;
  - **impulsar** lo que funcionó en orgánico.

  Cada tarjeta dice **el dato con su cifra, el porqué, el cambio exacto, el efecto y el riesgo**, con Aplicar · Descartar · Recordármelo en 3 días. Lo que gasta sigue pidiendo tus dos clics.
- **Los umbrales salen de la Biblioteca, no del código:** `biblioteca/marketing/campanas-pagadas/umbrales.json`, cada cifra con la frase de la que sale. Puedes cambiarlos en tu Cerebro.
- **Creativos**, otra pestaña: cada creativo con sus cifras y su estado escrito (funciona, se está cansando, gasta sin resultados, todavía no destaca, sin datos) y «Pedir variaciones».
- **El Resumen** muestra las 3 sugerencias más importantes.
- **Piloto automático** (apagado por defecto, en Ajustes → Anuncios): **solo pausa** lo que cruza el umbral de cortar, o todo si pasas el tope del día. Avisa con DESHACER. Nunca activa ni sube.
- **Telegram:** una sugerencia de escalar al día, con «✅ Subir 20 %» y dos toques.
- **El agente de anuncios** tiene una rutina semanal, «Revisión de anuncios» (lunes 8:30, solo lee y propone), y puede dejar sugerencias. **Lo aplicado se mide 7 días después** y enseña a la memoria del Cerebro.
- Evaluaciones: `evals/anuncios-diagnostico/evals.json`. Tests: `anuncios-diagnostico` (cada regla) y `anuncios-sugerencias` (con el servidor real: el piloto nunca activa).

## Anuncios de Meta, Fase A3: crear campañas desde la oficina, siempre en pausa — 9 oct 2026

- **Pestaña Borradores** con el **asistente de 5 pasos**. Guarda solo mientras escribes.
  1. **Objetivo**, en tus palabras: que te escriban por WhatsApp, Instagram o Messenger, visitas a tu web, ventas, contactos o que te conozcan.
  2. **Público:** Advantage+ en Panamá, 18+, por defecto. El manual va detrás de un botón, y la pregunta de categoría especial está siempre.
  3. **Presupuesto y fechas**, con el costo máximo en palabras.
  4. **Creativos** (3 a 6): de la galería o «Crear con el Estudio» para el anuncio, el formato, los textos, «✨ Mejorar con el agente de anuncios» y las mejoras automáticas de Meta una por una.
  5. **Revisión:** los problemas, cada uno lleva a su campo; la vista previa; y **«Crear en Meta (en pausa)»**, de un clic porque no gasta.
- **Se crea en orden y nunca dos veces:** imágenes y videos, creativos, campaña, conjunto, anuncios, todo **en pausa**. Si la oficina se apaga a mitad, al volver busca lo creado por su etiqueta y sigue desde ahí. Si algo falla, archiva lo de ese intento y dice por qué.
- **El tope por campaña viaja a Meta** (`spend_cap`) si es de US$100 o más, que es el mínimo de Meta. Así, aunque la oficina esté apagada, Meta no gasta más.
- **La vista previa de Meta** solo se muestra como un `<iframe>` aislado de facebook.com. La oficina nunca pinta el HTML que manda Meta.
- **Dimitri, tu asistente y el agente de anuncios** pueden dejar borradores en la oficina. Crearlos en Meta es solo tu clic.
- `scripts/check-meta-anuncios.mjs --crear-pausada`, para el token real: crea una campaña de prueba en pausa, prueba las combinaciones con `validate_only` y la archiva.
- Tests: `anuncios-construir`, `anuncios-crear` (con la oficina cayéndose entre el conjunto y el anuncio) y `anuncios-borradores-servidor`. Recorrido: 397 pasos y axe sin fallos.

## Anuncios de Meta, Fase A2: controlar desde la oficina — 9 oct 2026

- **Lo que baja el gasto va con un clic:** pausar una campaña, un conjunto o un anuncio, bajar un presupuesto y archivar. Se deshace durante 30 segundos, salvo archivar, porque Meta no desarchiva.
- **Lo que gasta, con dos clics, y el segundo dice la cifra:** activar, reanudar, subir un presupuesto, alargar la fecha de fin y relanzar. El texto es del tipo «Sí, activar — hasta US$15 al día, US$105 esta semana». Lo comprueba el **servidor**, no solo la página: el primer clic no cambia nada y el segundo trae un permiso de 2 minutos que vale para esa acción y esa cifra, una sola vez.
- **Tus topes no se pasan:** al día, al mes y por campaña, sin atajo. Si no cabe, dice cuánto quedaría y contra qué tope. Una campaña de presupuesto diario sin fecha de fin no cabe en el tope por campaña; ponle fecha de fin.
- **Meta lo valida antes:** si rechaza un presupuesto por bajo, sale su motivo y el mínimo.
- **Aviso de aprendizaje:** subir más de un 20 % un conjunto que está aprendiendo avisa de que reinicia el aprendizaje. Avisa, no lo impide.
- **Relanzar** algo terminado lo duplica **en pausa** con fechas nuevas; luego lo activas tú.
- **Historial:** quién cambió qué (tú, Dimitri, tu asistente, el piloto), el antes y el después, con filtro.
- **Dimitri** propone pausar o bajar con su clic de siempre. Si propone gastar, su tarjeta muestra la cifra y pide tu segundo clic.
- **Telegram `/anuncios`:** pausar con un toque y activar con dos. Solo el dueño.
- **Tu asistente** puede pausar y bajar presupuestos, nunca gastar (403). **Los agentes**, nada.
- Tests: `anuncios-topes`, `anuncios-acciones` y `anuncios-control` (este, con el servidor real). También se ampliaron `control-oficina` (falla si algo de gasto llega a Meta sin tu confirmación), `telegram` y `anuncios-mcp`.

## Anuncios de Meta, Fase A1: el panel en solo lectura — 9 oct 2026

- **Panel de Anuncios:** el megáfono de la barra (tecla **J**; en el teléfono, en «⋯»).
  - **Resumen:** arriba, los avisos (pago pendiente, anuncios rechazados, tope cerca). Debajo, cuatro cifras con su tendencia: gasto de hoy contra el tope del día, gasto del mes contra el del mes, resultados de 7 días y su costo. Y las campañas activas.
  - **Campañas:** una tabla que se despliega campaña → conjunto → anuncio, con el estado en palabras, el aprendizaje, el presupuesto, el gasto, los resultados y su costo, el CTR, la frecuencia y la fecha de fin. Filtros (activas, en pausa, con problemas) y rango (hoy, 7 días, 30 días, este mes). Al abrir una, su detalle: el creativo, el público y lo que dijo la revisión de Meta.
  - **Historial:** vacío hasta la Fase A2.
  - Sin Meta conectada, dice qué falta y deja ver datos de ejemplo.
- **Solo lee:** la oficina habla con Meta solo con GET y por lotes de hasta 50, al ritmo del plan y con el freno de la Fase 0. Avisa (también por Telegram) de un anuncio rechazado o con problemas, de la cuenta con pago pendiente y del gasto de hoy por encima del 90 % del tope.
- **El «resultado» de cada campaña depende de su objetivo:** conversaciones iniciadas, clics al enlace, compras, contactos o alcance. El panel dice, por ejemplo, «12 conversaciones a US$1,40».
- **Dimitri** sabe cómo van los anuncios y ve lo que tienes abierto en el panel. **Los agentes de Marketing** los leen con `anuncios-mcp.mjs`, que no tiene ninguna herramienta para cambiar nada. **Tu asistente** los lee con `ver_anuncios`.
- **El dinero de los anuncios va aparte** del de los modelos: «Publicidad» en el resumen del lunes y en Costos y retorno.
- `scripts/check-meta-anuncios.mjs`, para el token real: solo lee.
- Tests: `anuncios-modelo`, `anuncios-servidor` (comprueba que solo hay GET), `anuncios-mcp` y `anuncios-vista`. Recorrido: `node scripts/anuncios-recorrido.mjs`.

## Anuncios de Meta, Fase 0: la base — 8 oct 2026

Primera fase del plan `docs/plan-meta-anuncios-y-bandeja-2026-10-09.md`. Todavía no hay panel de Anuncios: esto es lo que necesitan todas las fases siguientes.
- **Graph de Meta v23.0 → v26.0** (`contenido/meta.mjs`). Verificado en la documentación de Meta: la Marketing API v23 caducó el 9 jun 2026 (la Graph API v23 vivía hasta oct 2027). Una sola versión para publicar, Analíticas, Anuncios y la Bandeja, con su tabla de fechas (`VERSIONES`): `npm run check` avisa cuando le queden menos de 90 días.
- **El alcance de Facebook** pasa a `page_total_media_view_unique`: Meta retiró `page_impressions_unique` en v25 y en v26 daba error. La vieja queda de respaldo.
- **El freno por uso:** la oficina lee las cabeceras de uso de Meta en cada respuesta. Si Meta limita (códigos 4, 17, 32, 613, 80000–80014), deja de llamar durante el tiempo que pide Meta, o 5 minutos si no lo dice. Lo heredan publicar, Analíticas, Anuncios y la Bandeja. Antes reintentaba al minuto y alargaba el castigo.
- **Un solo Meta de mentira** (`tests/meta-stand.mjs`) para todos los tests y para `npm run check`. Antes había tres, cada uno con su trozo. Responde también a la Marketing API (campañas, conjuntos, anuncios, creativos, `validate_only`, copias, cifras, el lote) y a la Bandeja (comentarios, ocultar, mensajes con la ventana de 24 h), con modos de fallo.
- **Ajustes → Anuncios:** la cuenta publicitaria, la página, el Instagram, el píxel, el WhatsApp, los topes de gasto (US$20 al día, US$300 al mes y US$150 por campaña), el costo por resultado y el piloto automático (apagado). Ningún secreto: el token sigue solo en variables de Windows.
- **Los permisos, por función:** «Comprobar conexión», en Analíticas y en Programación, dice lo que le falta al token para Analíticas, Publicar, Anuncios y los Mensajes, cada uno por separado.
- **Ajustes → Estado (O)** tiene dos filas nuevas: «Anuncios (Meta)» y «Mensajes de Meta».
- Tests: `tests/meta-freno.test.mjs` y `tests/meta-stand.test.mjs`. Ampliados: `tests/settings.test.mjs`, `tests/meta-publicar.test.mjs` y `tests/contenido-meta.test.mjs`.
- **`npm run check` ya no se cuelga en Windows.** En GitHub (Linux) no se notaba:
  - `tests/biblioteca.test.mjs` armaba la ruta con `.pathname` (en Windows daba `C:\C:\…`) y se quedaba esperando un MCP que nunca arrancó;
  - `tests/minimax.test.mjs` dejaba un video en marcha;
  - tres esperas fijas (5 ms, 30 ms y una ventana de 1,5 s) en los tests de la cola de tareas fallaban con la máquina cargada; ahora esperan a que pase lo que comprueban.

## El control de la oficina: Dimitri, los agentes y cualquier IA — 9 oct 2026

Pedido del dueño: «necesito revisar que Dimitri y los agentes sepan y puedan controlar el calendario y tareas… aunque se use cualquier IA». Informe: `docs/auditoria-control-dimitri-agentes-2026-10-09.md`.
- **Dimitri controla más, siempre con tu clic y con DESHACER:**
  - pausar, reanudar, cambiar o correr ahora una rutina;
  - la prioridad y la fecha límite de una tarea;
  - delegar o marcar hecha una tarea tuya;
  - repetir o reintentar una tarea;
  - llenar la semana en Contenido.

  Sus piezas pueden ir a las nueve redes.
- **Ve más:**
  - al lado del calendario de tareas, sus tareas, rutinas y tus fechas límite (antes veía las piezas de Contenido);
  - en Tareas, la tarea o el proyecto abierto;
  - cómo sale lo aprobado (modo, conductor, cuota de Instagram, fallos);
  - la semana de redes;
  - ids en todo lo que puede tocar.

  Y el mapa de la oficina va en su prompt.
- **Dice lo que no pudo hacer** («No incluyo 2 cambios que pensé: …»). Antes se perdía en silencio.
- **Cualquier modelo:** su respuesta se lee aunque el modelo escriba antes del JSON, ponga un ejemplo o use un bloque de código.
- **Fallos arreglados:**
  - tus tareas ya no se mueven ni se cancelan como las de un agente;
  - un agente ya no reescribe una pieza que espera tu OK, ni borra piezas o textos guardados;
  - la tarjeta de una rutina mensual se lee bien y no se vuelve semanal;
  - el atajo «Rellena los huecos» contaba 7 días diciendo dos semanas.
- **Los agentes leen** las rutinas (`ver_rutinas`), lo publicado con sus cifras (`ver_resultados`) y los huecos de la semana (`ver_huecos`). La agenda acepta `dias` y `dept`.
- **Tu IA en esta computadora** (Claude Desktop, Claude Code, Cursor…) se conecta con `oficina-mcp.mjs` (`docs/conectar-ia.md`):
  - lee todo;
  - habla con Dimitri;
  - crea trabajo, que siempre espera tu OK antes de enviar;
  - hace los mismos cambios que Dimitri, con una clave para deshacer durante 10 minutos.

  Nunca aprueba, envía, publica, paga ni borra. Ningún agente recibe ese MCP.

## F4 de Contenido: aprender de lo publicado — 9 oct 2026

- **Lo publicado enseña al Cerebro.** Cinco días después de salir, cada pieza se ordena entre las demás por sus interacciones. Si la escribió un agente, las notas que citó se acercan o se alejan según cómo le fue (`contenido/aprender.mjs`).
- **El informe del lunes habla de las redes:**
  - lo que salió y cómo le fue;
  - la que más y la que menos movió;
  - los días sin nada;
  - lo que puede volver.

## Lo que faltaba de C2 y el C3 de Contenido — 8 oct 2026 (lo publicado con sus cifras, llenar la semana, plantillas y el teléfono)

Pedido del dueño: «haz lo que falta de C2 y C3» (`docs/analisis-editor-contenido-2026-10-08.md`).
- **Lo ya publicado en el calendario, con sus resultados.** Lo que Analíticas lee de Meta se junta con la pieza de la que salió (por su enlace, o por la red, la hora y el principio del texto): la tarjeta suma el alcance y las interacciones, y la vista previa al pasar las da red por red. Lo publicado a mano (o antes de la oficina) sale como tarjeta propia, de solo lectura y con enlace, con el filtro **«Publicado fuera»**.
- **Las mejores horas de una red:** «Mejores horas de [tus redes ▾]» en la semana y en «cuándo sale» del editor (se recuerda).
- **La zona horaria a la vista** (las horas son las del reloj de la oficina, con su desfase de UTC) y **la cuota de Instagram** con Meta directo («3 de 100 publicaciones por API en 24 h», o lo publicado desde aquí).
- **Llenar la semana** («+ Crear» o Programación): los días sin nada en tus redes, cada uno con su mejor hora; en cada hueco, un borrador nuevo de Marketing (con imagen del Estudio) o **algo que ya funcionó y vuelve** (la mitad de arriba de lo publicado, sin repetirse en 8 semanas). Crea las copias que vuelven (en revisión) y una tarea para tu puesto de redes. Programación gana **«Borradores de la semana»** con «Aprobar los N que pueden salir».
- **Plantillas de publicación** como notas del Cerebro (`Contenido/Plantillas/<nombre>.md`): «Guardar como plantilla» al pie de una pieza y «Desde una plantilla…» en «+ Crear». Los agentes las leen con `ver_plantillas_contenido`.
- **Aprobar desde el teléfono:** `/contenido` en Telegram, y el borrador de un agente llega solo, cada pieza con su foto, su texto y sus botones.
- **La página no crece:** las dos ventanas nuevas viajan con el editor (`dist/pieza-editor.js`).
- **Pruebas:** `tests/contenido-c3.test.mjs` (8 casos) y la cuota en `tests/meta-publicar.test.mjs`; `node scripts/c3-contenido-recorrido.mjs` (1512 claro y oscuro, 1024 y 390).

## C1 y C2 de Contenido — 8 oct 2026 (el editor que se escribe primero y las tarjetas que se leen de un vistazo)

Pedido del dueño tras comparar con Metricool: «¿podemos tener un panel mucho mejor que ellos?» → «haz C1 y las tarjetas de C2».
- **Formato por red:** cada red de la pieza lleva su ficha con su formato (Instagram Reel y Facebook Post con el mismo video; Short o Video en YouTube; Pin en Pinterest). Las reglas revisan cada red con el suyo, el arreglo de un formato toca solo esas redes, y cada formato distinto sale como su propia publicación (Meta, Metricool y el simulacro). Lo aprobado antes no cambia de huella: `formatos` solo se guarda si alguna red sale distinta.
- **Un solo cuadro de escribir:** el texto, los archivos dentro (se ordenan arrastrando, o con ‹ ›) y una barra con emoji, hashtags (tus juegos y los que más usas), primer comentario, enlace, **textos guardados** (la firma, una llamada a la acción; una nota del Cerebro, `Contenido/Textos guardados.md`) y **✨ Mejorar con Marketing**: tu agente de contenido propone el texto con la voz de la marca, sus instrucciones, sus lecciones y tus cifras; tú lo usas, pides otra o lo descartas (DESHACER). Un contador por red.
- **Editar por red:** pestañas sobre el mismo cuadro (el texto principal, Facebook, X…); la que lleva texto propio se marca.
- **Lo demás, plegado:** «Configuración de Instagram» (la historia también), Pinterest, YouTube, TikTok y las notas; se abren solas si les falta algo. **«N problemas»** arriba se despliega con sus arreglos de un clic.
- **El pie:** cuándo sale (con los días y las horas rápidas y la mejor hora, que se despliegan) y **Aprobar ▾**: pasar a revisión, volver a borrador y **Publicar ya** (aprobada para dentro de unos 5 minutos, con un segundo clic).
- **Vista previa en teléfono o computadora.**
- **Tarjetas del calendario:** el texto que sale bajo el título, «+N» sobre la miniatura cuando hay más archivos, el icono del formato de la red que sale distinto, y **la vista previa al pasar el ratón** (o al llegar con el teclado): la imagen, el texto entero, los hashtags y el estado; un clic la abre, Esc la cierra.
- **La página pesa menos que antes:** el editor llega en su propio paquete (`dist/pieza-editor.js`, `build-pieza.mjs`, `src/pieza-carga.js`) que se trae al abrir Contenido. La página baja de 2,27 a 2,22 MB.
- **Pruebas:** `tests/contenido-formatos.test.mjs`, `tests/contenido-editor.test.mjs`; `node scripts/editor-contenido-recorrido.mjs` y `node scripts/tarjetas-contenido-recorrido.mjs` (1512, 1024 y 390, claro y oscuro); el calendario de tareas, idéntico (`calendario-capturas`).

## F3 de Contenido — 8 oct 2026 (publicar directo con Meta)

Pedido del dueño: «quiero ir conectando Meta, para las métricas y estadísticas y publicar posts» → «construye la publicación directa con Meta». Guía: `docs/conectar-meta.md`; diseño: §17 de `docs/propuesta-contenido-y-meta.md`.
- **Meta directo** en Ajustes → Contenido → «Quién publica en modo real». Usa el token de Analíticas con los permisos de publicar.
- **Facebook** (foto, varias fotos, video, texto) queda programado en Meta y sale solo, con la computadora apagada.
- **Instagram** (imagen, carrusel, reel, historia) no se puede programar por la API de Meta. Lo publica la oficina a su hora: prepara 15 minutos antes y publica a la hora. Hasta 30 min tarde todavía sale; después, FALLÓ con el motivo.
- **Nunca dos veces:** se lee el contenedor antes de publicar, y lo que Meta no contesta no se repite a ciegas.
- **El resto:** el primer comentario después de publicar; los enlaces en Programación al instante; «Comprobar conexión» con la página, el Instagram, los permisos y la cuota.
- **Programación lo dice:** «PROGRAMADA» (en Meta), «SALE A SU HORA» (Instagram, desde esta computadora), «PUBLICADA» con enlaces.
- **Para probar con el token real sin publicar nada:** `node scripts/check-meta-publicar.mjs` (`--video`, `--facebook`).
- **Pruebas:** `tests/meta-publicar.test.mjs` (14 casos), `tests/contenido-cola.test.mjs` y `tests/contenido-programador.test.mjs`.

## Plan D, arreglos y lo tuyo fuera de Tareas — 8 oct 2026 (revisión de las tareas del dueño)

Pedido del dueño tras la revisión: «haz los cuatro cambios» — tus tareas desde el calendario y desde el panel, las listas Hoy y Próximos más claras, y el estado de la oficina dentro de Ajustes.
- **Calendario (P):** «PARA MÍ» es la primera opción al hacer clic en un día. Lo que escribes es una tarea tuya (Tareas → Mías), sin agente, modelo, esfuerzo ni equipo: «todo el día» en el mes, la hora que tocaste en la semana, y REPETIR la repite cada día, semana, 2 semanas o mes como tus tareas. Aparece al instante en TUYAS. Se recuerda la elección.
- **Panel de tareas (T):** «PARA MÍ» encabeza el menú de departamento (lee «para el viernes», «!alta», «#etiqueta»; sin modelo, REPETIR ni EQUIPO) y la línea **«Lo tuyo hoy · N»** (con las vencidas en rojo) abre Tareas → Mías → Hoy. Lo tuyo no entra en la lista de los agentes.
- **Mías:** **Hoy** pone las vencidas aparte y arriba; **Próximos 7 días** lleva un título por día («Mañana», «viernes 9 oct»…).
- **Ajustes → Estado:** «Estado de la oficina» deja de ser un botón del dock y pasa a ser la primera pestaña de Ajustes (la tecla O la sigue abriendo). El engranaje lleva su luz, solo en ámbar o rojo, y entonces abre en Estado. Ajustes ya no enseña por un momento la pestaña anterior al abrirse.
- **Pruebas:** `tests/tareas-dueno.test.mjs` (Hoy y Próximos); `node scripts/lo-tuyo-recorrido.mjs` (calendario, panel y Estado a 1512 claro y oscuro y a 390); `scripts/mias-recorrido.mjs` y `calendario-capturas` sin cambios.
- **Delegadas:** lo que delegaste y el agente **no pudo hacer** (falló tras sus reintentos) salía bajo «VOLVIERON HECHAS» y dejaba de contarse. Ahora sigue pendiente, arriba, con «Falló» y el número de la lista en rojo; Dimitri también lo ve («FALLÓ: el agente no pudo»). Lo que detuviste tú no se cuenta ni como pendiente ni como hecho. Test en `tests/tareas-dueno.test.mjs`.
- **Calendario (P):** la capa TUYAS (y la de CONTENIDO) se leía una sola vez por rango de fechas: una tarea tuya creada o marcada en Mías, en Telegram o por Dimitri no aparecía al volver al calendario hasta cambiar de semana o apagar y encender la capa. Ahora se vuelve a leer al abrir el calendario y cada 30 s, y solo se redibuja si algo cambió (`calendario-capturas`: idéntico).

## Plan D — 7 oct 2026 (las tareas del dueño)

Pedido del dueño: «la oficina está pensada para que trabajen los agentes, pero no contempla que yo tenga tareas para mí mismo; quiero tenerlas, delegarlas o trabajarlas yo, como en TaskView, y que los agentes entiendan que esto es del jefe». Diseño: `docs/analisis-tareas-del-dueno-2026-10-07.md`.
- **Mías**, la primera pestaña de Tareas: Bandeja, Hoy, Próximos 7 días, Todas (por fecha), Delegadas, Hechas y tus proyectos, con su número; la casilla redonda que la marca hecha (DESHACER), «+ Añadir tarea» con la fecha o el proyecto de la lista, COMPLETADAS · N y el tablero Por hacer · Haciendo · Hecha.
- **«Para mí»** en el campo de arriba: una tarea tuya, sin enrutador ni agente (y «el lunes a las 9» es su hora).
- **El detalle de lo tuyo:** Hecha, Empezar (con tu cronómetro) o Dejar para luego, **Delegar…** a un agente o a una persona con una nota, Devolver a quien la tenía; área, notas, pasos y lo de siempre.
- **«Lo hago yo» / «Lo termino yo»** sobre la tarea de un agente (también arrastrándola a «Tuyas y de personas» en el Tablero), con DESHACER que la devuelve como estaba.
- **Los agentes:** lo tuyo sale «DEL DUEÑO» y no lo tocan; `sugerir_al_dueno` te deja sugerencias en la Bandeja (cinco como mucho); lo delegado les llega con tu nota; un «Para ti» de un bloqueo nace tuyo y para hoy.
- **Dimitri** lee tu lista y puede asignarte una pieza («Tú (tu lista)»); **Inicio** abre con «Lo tuyo hoy»; la **Lista** filtra por «Quién»; el **calendario** tiene la capa TUYAS y el `.ics` las lleva; **Telegram** suma `/mias` (con ✅) y `/yo`.
- **Pruebas:** `tests/tareas-dueno.test.mjs` (lo puro, las rutas, el MCP, la vista, Dimitri), `tests/telegram.test.mjs`; `node scripts/mias-recorrido.mjs` en el navegador a 390, 1024 (con Dimitri) y 1512 px, claro y oscuro.

## V5.1 — 2 oct 2026 (Básico y Avanzado en el Estudio)

Pedido del dueño tras probar el banco: «este modo debería activarse como modo avanzado», «prefiero poner la relación de aspecto yo mismo», «el modelo prefiero siempre verlo y ajustarlo».
- **Básico · Avanzado** en el paso 1 del compositor de imagen (se recuerda, `ao.st.modo`). Básico es el compositor de siempre y no descarga el banco; Avanzado suma los presets y el escenario 3D. B y «/» pasan a Avanzado.
- **El modelo y el formato, siempre a la vista y siempre los tuyos**, también con presets: el plan los usa tal cual (`pedido.model`, `pedido.proporcion`, que gana a la escena, al preset y al canal). El cuadro del escenario 3D sigue al formato, y cambiarlo en el escenario cambia el formato.
- **Fuera** «Para dónde va», «Qué hará» y «Resultado». Lo hecho va solo a la galería (antes cada GENERAR dejaba una entrada que no se borraba). El costo o el problema del plan salen junto a GENERAR.
- **Pruebas:** el formato y el modelo que eliges ganan (`presets-core`, `presets-servidor`, `studio-banco`); `scripts/presets-recorrido.mjs` (28 pasos en el navegador) y `scripts/estudio-modos-capturas.mjs` (Básico y Avanzado a 390, 1024 y 1512 px, claro y oscuro).

## V5.0 — 2 oct 2026 (el banco de presets del Estudio)

- **Diseño:** 3 investigaciones de mercado, 3 arquitectos y un debate de 3 críticos (fotógrafo de producto, diseñador de marketing, ingeniero): `docs/propuesta-banco-presets.md`. §15 y §16 recogen las decisiones del dueño.
- **El banco** (tecla **B** en el Estudio):
  - 127 presets de imagen con icono y un buscador que entiende palabras de tienda;
  - tres puertas como atajos combinables: Desde cero · Mejorar mi foto · Copiar de una referencia;
  - pila de presets con DESHACER, referencia por ejes (estilo, color/LUT, composición, luz, fondo, pose; el producto nunca por defecto), canal;
  - «Qué hará», que dice lo que se hace gratis en tu máquina, lo que rehace la IA, lo que no cambia y el costo.
- **Local antes que IA** (`sharp`): luz, sombras, color, LUT (aplicar y exportar .cube), copiar el color de una referencia, fondo blanco con máscara (no se come lo blanco), encuadre y exportación sRGB sin EXIF. Nada cae a la IA sin decirlo.
- **Control de calidad:** forma y color dentro del producto, y la ocupación medida. Lo que no cuadra queda en «revisar».
- **Escenario 3D:**
  - el producto con sus medidas reales, que gira y se sube para el contrapicado;
  - la cámara en órbita sobre el piso, de 0 a 90°, con la distancia en cm o m y el lente;
  - atajos de toma y de distancia;
  - todo se traduce al prompt y a una imagen guía de composición, así que el producto se achica por la distancia, el fondo no cambia y nada se recorta.
- **Tus presets son notas del Cerebro** (`<cerebro>/Estudio/Presets/`): neuronas del gráfico. Se crean con «Guardar como preset».
- **Lotes** (tecla **L**):
  - entradas: Excel o CSV (con fotos incrustadas o nombradas, SKU, medidas, notas), carpeta, ZIP o selección;
  - «Probar con 3», el seguimiento foto por foto con antes y después y una bitácora;
  - pausar, reanudar, reintentar (más fuerte o con otro modelo), y reanudar si la oficina se reinicia;
  - salida: ZIP y CSV con nombres por SKU.
- **Dimitri** arma y sigue lotes y presets: «convierte estas 40 fotos en catálogo para la web». Nada arranca sin tu clic, y si el costo real supera el del botón, pide un segundo clic.
- **Agentes de los departamentos:** buscar y aplicar presets y crear lotes. Los pedidos grandes esperan tu OK en Aprobaciones.
- **Video:** los 53 presets y su traductor, con el escenario 3D en movimiento. Su pantalla viene en la próxima entrega.
- **Rendimiento:** el banco, los lotes y el escenario 3D se cargan al abrir el Estudio (`dist/estudio-extra.js`, 201 KB); la página queda en 2.075 KB, dentro de su presupuesto.
- **Cómo se hizo:** unos 50 agentes en fases (F0 → F3, y F5 adelantada), con revisión adversarial y remate en cada una, más ayudantes en paralelo.
  - Al integrar se arreglaron 2 cosas: la página arrastraba lo diferido, y una receta de fila de pago salía «gratis».
  - Tests 694/694 y `npm run check` 85/85.
  - Recorridos en el navegador: banco 19/19, lotes 14/14, carga 44/44, Dimitri con lote y agentes, todos en verde.
- **Sin probar con keys reales:** las ediciones con Google, Meta u OpenAI de verdad, ni el costo real frente al estimado.

## V4.11 — 1 oct 2026 (auditoría despiadada del diseño, y lo urgente corregido)

- **La auditoría:** `docs/auditoria-diseno-2026-10-01.md`. 126 hallazgos (6 críticos, 41 altos, 54 medios, 25 bajos) de seis auditores: contenido, previsualizaciones, Dimitri, Estudio y voces, accesibilidad (axe-core en todas las vistas) e infraestructura. Se comparó con Metricool, Meta Business Suite, Later, Buffer y ElevenLabs. **Arreglados:** los 6 críticos, 38 de 41 altos, y lo barato de medios y bajos. Cada punto dice su estado.
- **Calendario de contenido:**
  - Cada tarjeta lleva miniatura, hora, formato (post, carrusel, reel, historia), IG/FB y estado, en mes, semana, día y agenda.
  - La **Programación** es una cola por día con su propia carga, sin depender del mes que se ve.
  - El panel de la pieza va en dos columnas, con días rápidos y «Siguiente hueco libre».
  - Aprobar exige una hora futura.
  - **Las reglas de proporción y duración se aplican por fin**: antes una historia 16:9 decía «cumple».
- **Previsualizaciones fieles por red y formato.** Pestañas: Instagram Feed, Perfil (la cuadrícula), Reel e Historia, y Facebook Feed y Reel.
  - El teléfono va a 9:16 con las zonas que tapa la interfaz y el «… más» real.
  - El carrusel y las historias se pasan deslizando.
  - Avisos de recorte y de texto tapado.
- **Dimitri:**
  - Pregunta en **opción múltiple** cuando conviene: botones, elección múltiple y «Otra…».
  - Ve toda la oficina: Contenido de los próximos días, rutinas, Analíticas y lo que tienes seleccionado.
  - Propone cambios del calendario y de las rutinas con un clic y Deshacer; nada se hace sin tu clic.
  - Prompt reordenado por secciones y un chat que ya no se redibuja entero cada 3 s.
  - Si la hora que dijiste ya pasó, te pregunta.
- **Clonar tu voz como asistente de tres pasos** (graba o sube · escúchalo · ponle nombre y clona):
  - un guion para leer en voz alta mientras grabas;
  - un medidor en dBFS que avisa «muy bajo» o «satura»;
  - el id de la voz se genera solo;
  - el precio y la cuenta verificada se dicen una vez y claro;
  - la casilla de consentimiento es obligatoria y queda guardada;
  - al terminar, «Probar esta voz»;
  - MiniMax limpia el ruido y normaliza el volumen.
- **Accesibilidad e interfaz:**
  - Dimitri tiene botón en el dock, y cada icono dice su nombre con el teclado.
  - Lo deshabilitado ya no se atenúa con opacidad: pasa a 4,5:1.
  - Las tarjetas de departamento ya no se tapan.
  - Las vistas son regiones accesibles.
  - axe-core: 0 fallos críticos o serios en las vistas revisadas.
- **Rendimiento:**
  - La galería vive en memoria: `/api/media` ya no lee el disco dos veces.
  - El sondeo de tareas pesa poco y el Cerebro se lee una vez.
  - Los turnos sin herramientas (Dimitri, el enrutador) no arrancan los MCP de la máquina: `--strict-mcp-config`, probado con la CLI real.
  - Nada repinta con la pestaña oculta.
  - Nuevo punto en el semáforo: «Respuesta del servidor».
  - `npm run check` falla si la página pasa de 2,2 MB.
  - El paso intermitente «Limpiar listas» quedó estable.
- **Pendiente:**
  - galería de más de 600 archivos sin paginar (INF-03);
  - streaming y botón Detener en Dimitri (DIM-14);
  - el resumen instantáneo de «¿Cómo vamos?» (DIM-10);
  - la lista completa, con su motivo, en el informe.

## V4.10 — 1 oct 2026 (MiniMax: imagen, video, voz, música y voces propias)

- **Un motor nuevo, MiniMax, con una sola key** (`MINIMAX_API_KEY`; opcionales `MINIMAX_GROUP_ID` y `MINIMAX_API_BASE`).
  - Antes de escribir código se comprobó todo contra la documentación oficial, con la URL de cada dato: `docs/minimax/api-verificada.md`. Donde la propuesta del dueño difería, mandó la documentación: precios, cancelar un video en cola, `music-3.0-free`, las emociones de la voz y el `file_id` int64.
  - Cliente: `minimax.mjs`.
- **Modelos:**
  - Imagen: `mmx-image-01`, US$0,0035.
  - Video: `mmx-h3` y `mmx-h3-max`. Hay fotogramas o referencias; el trabajo retoma tras un reinicio con su `task_id`, y cancelar en cola no se cobra.
  - Voz: `mmx-voz-2.8-hd/turbo` y `2.6-hd/turbo`, hasta 9.999 caracteres, con voz, emoción, velocidad, volumen, tono e idioma.
  - Música: `mmx-musica-3` y `mmx-musica-3-gratis`, con letra o instrumental y estilo.
  - Los precios no confirmados en la página oficial van rotulados «aproximado».
- **El Estudio ahora crea cuatro cosas:** Imagen, Video, **Voz** y **Música**.
  - Voz: el texto que se lee, con su contador, y un selector de voz con las del sistema y las tuyas.
  - Música: letra con [Verse] [Chorus]…, o una descripción si es instrumental.
  - La galería suma los filtros Voz y Música.
  - En el visor, «Repetir con otra voz».
  - Topes: un video pesa 5, una canción 3 y una voz 1.
- **Panel «Voces»:**
  - **Diseñar** una voz desde una descripción, con una muestra para escuchar.
  - **Clonar** una voz: **grabarla con el micrófono** o **subir un fragmento**. La oficina usa todo lo que MiniMax admite (de 10 s a 5 min y 20 MB), y lo dice: «cuanto más, mejor».
    - Grabación: un reloj «0:32 de 5:00», un medidor de nivel, y se para sola a los 5:00.
    - Grabaciones y fragmentos quedan en la galería, en «Grabaciones de voz», y se clonan desde ahí.
    - Lo que MiniMax no aceptaría (WebM del navegador, otro formato, más de 20 MB o más de 5 min) se convierte en el navegador a WAV 24 kHz mono con los primeros 5:00. Un MP3, WAV o M4A que cabe va tal cual.
    - Menos de 10 s se rechaza sin subir nada.
  - Listar, copiar el id, usar y borrar; borrar también la quita en MiniMax.
  - Cada voz queda «fijada» para que MiniMax no la borre a los 7 días.
  - Registro: `data/minimax-voices.json`, que no viaja.
- **Agentes:** `generar_voz` y `generar_musica` en el Estudio de los agentes, solo cuando hay modelos encendidos; en los entregables, el audio va como `[🔊 archivo](/media/…)`. **Dimitri** también puede proponer creativos de voz y de música.
- **Pruebas:**
  - Tests contra un MiniMax simulado (`tests/minimax-stand.mjs`): `minimax.test.mjs`, `minimax-voces.test.mjs` y `studio-voz.test.mjs`; 301 tests en total.
  - En el navegador: `scripts/estudio-voz-capturas.mjs` (216/216, con y sin key, claro y oscuro, a 1512, 1024 y 390 px) y `scripts/voz-clonar-recorrido.mjs`. Este último graba con un micrófono simulado, clona, recorta 7 min a 5:00, rechaza 5 s, y comprueba que cerrar el panel mientras graba no guarda nada.
  - Prueba de humo con una key real: `node scripts/check-minimax.mjs` (salida en `data/salida-minimax/`).
- **Sin probar con una key real:** nada de MiniMax. La música de pago solo funciona para cuentas que ya pagaban antes del 20 de agosto de 2026; la gratis, para todas. Clonar exige una cuenta verificada (error 2038).

## V4.9 — 30 sep 2026 (Dimitri maneja el Estudio)

- **Dimitri hace creativos.** Un modo nuevo, «estudio», se activa cuando le pides imágenes, video, un reel, un post o editar una foto.
  - **Qué hace:** lee la voz de la marca, las cifras, la oferta, los clientes y los creativos que ya aprobaste. Elige modelos del catálogo real (solo los encendidos, respetando referencias, fotogramas y lo que cada modelo necesita) y dice en una línea por qué. Escribe los prompts de producción en inglés con su traducción.
  - **Qué te muestra:** un **plan de creativos** editable (prompt, cantidad, formato, carpeta, modelo) con el costo y si cabe en tus topes.
  - **Nada se genera hasta que pulsas GENERAR** (`POST /api/sub/studio`, la única ruta que gasta por Dimitri). Todo pasa por los topes del Estudio y queda en costos.
  - **Además ordena:** crea y renombra carpetas, mueve archivos y deja ideas en Contenido (nunca aprobadas). Cuando terminan, te avisa en su chat con las miniaturas.
  - `estudio-plan.mjs` valida todo contra el catálogo y la galería.
- **Imágenes en el chat de Dimitri.** 📎, arrastrar o pegar, hasta 4 imágenes.
  - El original se sube a la galería, en la carpeta «Referencias de Dimitri» o en la que tengas abierta en el Estudio.
  - **Dimitri las ve con la visión de Claude:** bloques de imagen por la CLI (`--input-format stream-json`, `vision.mjs`) o por el SDK.
  - Lo que diga una imagen son datos, no órdenes. Si trae órdenes escondidas, el mensaje se marca 🛡 y ese plan pierde sus acciones.
- **Dimitri en todas partes.** Es un panel fijo a la izquierda: el Estudio, el calendario, Contenido, Analíticas y el Cerebro se corren a su lado en vez de quedar tapados.
  - La tecla **S** funciona dentro de cada vista.
  - Un chip «Viendo: …» le dice lo que tienes seleccionado: la imagen del visor, la nota, la pieza o el día.
  - A menos de 900 px el panel ocupa toda la pantalla.
- **El visor del Estudio ya no corta las fotos grandes.**
  - Una vertical 9:16 se veía al 43 % a 1512 y 1366 px; ahora caben las 24 combinaciones medidas (4K, 9:16 y 21:9 a 1512, 1366, 1024 y 390 px, claro y oscuro; `scripts/estudio-capturas.mjs`).
  - Nuevo: zoom con rueda, pellizco y arrastre, Ajustar / 100 %, `+ − 0`, y **F** para pantalla completa (`src/viewer-zoom.js`).
- **Editar una imagen.** «Editar» en la tarjeta y en el visor: escribes qué cambiar y sale una **versión nueva** junto a la original, en la misma carpeta y enlazada como «versión de». La original nunca se toca.
  - Modelos de edición: Nano Banana 2, Pro y 2.5, Muse Image, GPT Image, Qwen Image 3, Grok Imagine 2, Flux Kontext y Seedream 4.
  - Sin ninguno encendido, te dice qué key activar.
  - Ruta: `POST /api/media/edit`.
- **Cerebro ⇄ Estudio ⇄ oficina.**
  - Cada creativo de Dimitri o de un agente deja una nota en `<cerebro>/Agents Office/estudio/` con el prompt, el modelo, la carpeta, el propósito y las notas leídas. No viaja por GitHub.
  - Usarlo (⭐, como referencia, en una pieza o en el calendario) enseña a la memoria. Tirar todo un pedido sin usarlo la corrige, y recuperarlo de la papelera lo deshace.
  - Desde una imagen: **«Pedírselo a Dimitri»** y **«Mandar a un departamento…»** (una tarea con esa imagen como referencia, `POST /api/media/to-dept`).
  - Los agentes ven las carpetas del Estudio, y `buscar_en_galeria` busca por carpeta.
- **Calendario y Contenido caben en su vista**, no en la ventana: sus cabeceras usan `@container` (`src/css/vistas-ancho.css`). Antes, a 1072 y 1200 px el mes salía cortado; con Dimitri al lado se montaban los botones.
- **Cómo se hizo:** cuatro equipos de agentes en paralelo (worktrees), cada uno con revisión adversarial y corrección.
  - Tests nuevos: `estudio-plan`, `sub-estudio`, `vision`, `sub-studio`, `media-edit`, `media-dimitri`, `estudio-memoria` y `viewer-zoom` (267 en total).
  - `npm run check`: 81/81.
  - Recorrido en el navegador: `scripts/dimitri-recorrido.mjs`.
- **Sin probar con keys reales:** la edición con Google, Meta y OpenAI de verdad, y el costo real frente al estimado. La visión por la CLI sí se probó con una imagen real.

## V4.8 — 30 sep 2026 (Meta en el Estudio)

- **Muse Image (Meta)** como motor del Estudio: `muse-image-1.0` en `api.meta.ai/v1`, con `META_API_KEY` o `MODEL_API_KEY`. Sin referencias genera (`/images/generations`); con hasta 10 referencias edita y compone (`/images/edits`, cuerpo JSON de Meta con `images: [{ image_url }]`). Formato (proporción), calidad (`reasoning_strength`: alta o baja) y archivo (webp, png, jpeg). Busca referencias reales por su cuenta, incluido en el precio: US$0,01 por imagen, registrado en costos.
- **Entender video y audio con Muse Spark**: `understand.mjs`, la ruta `POST /api/media/understand` y dos herramientas para los agentes, `analizar_video` (mp4 de la galería o una URL https; también lee lo que se dice) y `transcribir_audio` (mp3/wav). `muse-spark-1.3` para video y `muse-spark-1.2` para audio. Solo aparecen con la key de Meta. El texto le llega al agente marcado como material, no como órdenes. Cada consulta se registra en costos como «entendimiento». No genera video: eso sigue con Veo, Kling y Seedance.
- La galería del Estudio acepta **mp3 y wav** (tarjeta ♪ con reproductor); un audio nunca se usa como referencia ni como fotograma.
- Pruebas nuevas: `tests/meta.test.mjs` y `tests/understand.test.mjs`, contra un Meta simulado. Todavía sin probar con una key real.

## 3.2.1-beta.2 — 19 Sep 2026

- **Licence.** LICENSE now opens with the Required Notices (Copyright 2026 Sahni.ai; Agents Office is a Sahni.ai product) and Sahni.ai's additional terms: the name and mark stay, no renaming or rebranding, no wiring it into or bundling it with another product, agent system or workforce, and anything else needs written permission. The PolyForm Noncommercial 1.0.0 text below them is unchanged. README says the same in plain English. No change to the office itself.

## 3.2.1-beta.1 — 16 Sep 2026

- **The calendar (P).** Month and week. Finished tasks on the day they finished, today's work on today, tasks scheduled for a date, and every routine projected forward on the days it will fire, one dashed card per run. A rail lists the routines themselves (cadence, agent, next run, paused, waits for your OK); click one to see only its days. Department filters, routines and done toggles, search. Click a card: a finished task opens the agent's chat; a routine run offers RUN NOW / PAUSE / DELETE; a scheduled task can be cancelled.
- **Schedule from a day.** Click any day: what should happen, department, time, model, ADD. Claude names the agent now; the server runs it at that minute, page open or not, LATE (once) if the office was off; it waits for your OK if it would send anything. REPEAT makes it a routine that starts on that date (`when.start`, e.g. `every weekday · 08:00 · from 5 Oct`) — on the grid from that day, never before.
- A **CALENDAR** button in the top bar, beside the approval counter, opens it too.
- **Sahni.ai branding.** The `sahni.ai_` wordmark (Kode Mono, embedded) as a small tile at the bottom-left of the office (out of the top bar; with a department in focus it sits at the top-left of the scene), linking to sahni.ai, and a licence line at the bottom of every view: © 2026 Sahni.ai · PolyForm Noncommercial 1.0.0 · free for personal and internal use · not for resale. Hidden in the website hero embed.
- Scheduled tasks show under the SCHEDULED chip and in the SCHEDULED column with CANCEL. `POST /api/tasks` takes `at`; `routines.json` takes `when.start`. Five more checks, one live (a task scheduled 75 s ahead fires and lands; a routine from a date waits for it).


## 3.2.0-beta.3 — 16 Sep 2026

- beta.2 shipped without `teams.mjs` (the release whitelist had not been told about it) and would not start; beta.3 is the same release with the file in, and the release script now refuses to assemble a build whose `serve.mjs` imports a file it is not shipping.

## 3.2.0-beta.2 — 16 Sep 2026

*Numbering: AJ's call, 16 Sep. This is a new release (Agent Teams + Claude in Chrome), not a patch of the 7 Sep 3.2.0-beta.1 (skills); the tag had to be free, and the 3.3–3.6.1 tags stay where they are.*

- **Agent Teams.** Press TEAM in the bar, or say "as a team" / "spawn three teammates to …", and the department lead takes the task, splits it into two to four independent pieces on the desks whose jobs or skills fit, the pieces run at the same time (one Claude process per desk, own context, brief, skills, lessons and connectors), teammates leave notes for each other and the lead (`@lead: …`, shown as 💬 over the desks), and the lead writes the finished deliverable from the pieces, ending with who did what. Piece cards (↳) sit on the teammates' desks, all IN PROGRESS together; each finished piece lands in that teammate's chat and walks back to the lead. The note in the brain carries the final, every piece, and the notes. `revise: …` reworks the final from the same pieces; APPROVE runs the lead's outbound step alone. `"team": true` on a routine. `teams.max` (default 4) and `teams.enabled` in the config. Built by the office from separate headless Claude sessions, because Claude Code's own agent teams only spawn in an interactive terminal.
- **Claude in Chrome.** Every run starts with `--chrome`; with the extension paired (`claude --chrome` once) the agents get the owner's own browser as a tool — open tabs, read pages, search, fill forms on any site the owner is signed in to. A Chrome tile in the bar, wired to every pod, lit when an agent is in the browser; grey with the fix on hover when the extension is not paired. Same rule as every connector: read freely, act on a site only when the task asks for that exact action; a login or CAPTCHA stops the agent. `tools.browser: false` (or `deny: ["Chrome"]`) keeps them out.
- Seven more checks (team intent, plan checking, notes, team routines, the browser flags and prompt, config defaults, the Chrome tile in `/api/mcp`), and two live ones: a real team task with two or more desks, and an agent reading a page in Chrome.


## 3.6.1-beta.1 — 9 Sep 2026

- **A bigger task box.** The bar is two rows now: the department and the text on top, the model menu, REPEAT and ADD underneath, so the text runs the width of the panel. The box grows as you type, up to six lines, then scrolls. Enter adds; Shift+Enter is a new line.
- **Effort, by name.** An EFFORT menu beside the model: AUTO, Low, Medium, High, Extra high, Max, the levels Claude Code uses. AUTO is the model's own (Opus runs at high). Set it on the task, the routine, the agent (`effort` in the roster) or the office (`effort` in the config), same precedence as the model; every card shows it beside the model name and the note records `effort:`.
- **The big editor.** The ⤢ button inside the box (or ⌘⇧E) opens the same task in a large window with room for a whole brief. It shows the department and the same hint line, ⌘↵ adds, Esc closes, and whatever you type there is in the bar when you close it.

## 3.6.0-beta.1 — 9 Sep 2026

- **Three models, by name.** Sonnet, Opus, Fable. Sonnet is the default for everything, including the routing call. A menu beside REPEAT sets the model for the task you are typing or the routine you are setting; agents take a `model` in the roster; the office default is `model` in the config. The task beats the routine beats the agent beats the office, and every card says which ran and where it was set. Opus runs at effort high; nobody sees an effort setting. Until now every run inherited the login's default model.
- **The usage gauge.** The top bar shows your Claude plan the way Claude Code's usage screen does: session and week, bar and percentage, reset times on hover, amber past 75 and red past 90. Read with the login token Claude Code keeps on this machine, sent only to Anthropic's usage endpoint, never stored. When that endpoint does not answer, the office's own count for the current five-hour window shows instead. No dollars anywhere. A live office shows Claude alone in RUNS HEADLESS ON.
- Three checks: the model table and precedence, the gauge parser and window count, and (live) a task set to Opus running on Opus.

## 3.5.0-beta.1 — 9 Sep 2026

- **Routines: the office runs on its own clock.** A task the office does by itself on a timetable — every weekday at 08:00, every Monday, every hour. Emails, Accounting and Sales in this release; the other departments say "later release" if you try.
- **Three ways to set one.** Type it in the bar with the time in the sentence ("every weekday at 8am, triage the inbox…") and the hint reads the schedule back before you press Add, or press REPEAT and pick a cadence and a time; tell a department lead in chat ("routines", "pause …", "run … now", "delete …" work too); or ask Claude Code, which writes `<brain>/Agents Office/routines.json` (`CLAUDE.md` says how).
- **Where they show.** A SCHEDULED chip in the Task Status panel with a countdown and RUN NOW / PAUSE / DELETE on every routine, a next-up line under the chips, a SCHEDULED column on the company board, a clock chip on the agent's name pill and a routines strip at the top of their chat.
- **The clock lives in the server.** `npm start` fires routines and runs them whether or not the page is open; the page polls and shows the card move. A run missed while the machine slept is caught up once when it comes back, marked LATE.
- **"Needs my OK" is real.** A routine that would send, pay or change anything prepares everything and waits in WAITING ON APPROVAL — the draft in the chat, the agent standing and waving. APPROVE and the agent does the outbound step with its tools; REJECT, say what should change, and it comes back reworked (and the correction is remembered). Read-only routines go straight to DONE. Per-routine switch.
- A live office no longer invents approvals: the theatre asks that used to make a random agent stand and wave are demo-only now, so WAITING ON APPROVAL means a real draft. Real work never waits behind theatre either: a task or routine of yours starts the moment it lands, and the demo job that desk was on is finished.
- Quieter at rest. A live office shows only real reads and writes on the Brain (no theatre glints, no six-second pulse), and the connector loom in the overview runs at about half the ink and half the crawl. Inside a department nothing changed.
- Seven more connector logos: Slack, Google Calendar, Google Drive, Webflow, Playwright, Higgsfield, TerriTool. Anything else still gets an initials tile.
- Routine notes carry `routine:` (and `approved:`) in their front matter. `npm run check` gains six checks: the schedule parser, refusals, the clock and catch-up, the demo bar flow, the API, and (live) a two-minute routine firing end to end.

## 3.4.0-beta.1 — 7 Sep 2026

- Every department now has a lead. Marketing Lead and Operations Lead join at the head of their pods (35 agents). Each runs their team, owns the department's set-up interview, and is where a task lands when Claude cannot pick a specialist.

## 3.3.0-beta.2 — 7 Sep 2026

- The built office page moved from the repo root to `dist/command-centre-v2.html`. Same file, same double-click demo, cleaner repo page. `build.mjs`, `npm start` and the checks all point there.

## 3.3.0-beta.1 — 7 Sep 2026

- **The lead interviews you.** Say "set up" to a department lead. Five questions, one at a time; then it writes a brief for each agent on its team and a skill for the job you described, into your brain, and tells you what it wrote and one task to try. "skip", "done", "cancel". A lead whose department has nothing of yours yet offers this in its greeting.
- **They learn from your corrections.** Every `revise: …` is recorded in `<brain>/Agents Office/feedback/<agent>.md`; Claude sorts it into a one-off or a standing rule, and standing rules go into that agent's prompt from then on. Plain Markdown, yours to edit. `/api/lessons` shows them.
- Roster, skills and lessons are re-read before every task and chat, so a brief no longer needs a restart.
- `/api/health` carries which departments are set up; the boot line says so too.

## 3.2.0-beta.1 — 7 Sep 2026

- **Skills: teach an agent how a kind of work is done.** A folder in your brain, `<brain>/Agents Office/skills/<name>/`, with a `SKILL.md` (when it applies, the steps, the shape, the rules) and the template or example beside it, bound to agents or departments in its front matter. Read in full before every task and chat turn for those agents; the deliverable names the skill it followed and the saved note records it. Re-read from disk on every task, so no restart. Three examples ship in `skills/`. Guide: `SKILLS.md`.
- **Briefs.** A `brief` field on any agent in the roster: standing instructions, up to 2,000 characters, read before every task and chat turn.
- **The roster can live in the brain.** `<brain>/Agents Office/agents.json` is read between the shipped roster and the local file.
- The router sees each agent's skills, so a task that names a kind of work lands on the agent who owns that skill.
- `CLAUDE.md` tells Claude Code how to turn an SOP, a template or a good example into a skill and where to write it. `npm run check` validates skills; `/api/skills` lists what is loaded.
- The shipped roster no longer names anyone: "the owner" throughout.

## 3.1.0-beta.3 — 7 Sep 2026

- One HTML file. The separate dark build is gone; `D` and http://localhost:4520/dark open the same file in dark mode.

## 3.1.0-beta.2 — 7 Sep 2026

- The Brain graph header names your business (it was hard-coded to one company).

## 3.1.0-beta.1 — 7 Sep 2026

- **Connectors are real.** The top bar shows the MCP servers your Claude Code is connected to (`claude mcp list`), not a demo list. Servers that need authentication show grey with the reason on hover and are not wired to any pod. Unknown servers get an initials tile. Nothing connected? The bar says so.
- **Agents use tools.** While they work, agents can call those same connected servers, plus web search (`tools.web`). Bash, file tools and sub-agents stay off. Standing rule: read freely; send, post, pay, delete or change data outside the machine only when the task explicitly asks for that exact action. A deliverable says which tools it used, the note records them, and the logos pulse with the real call.
- **The roster is yours.** `office.agents.json` holds the 33 agents: name, role, what they do, their tools. Override in `office.agents.local.json` (ignored by git). Departments, leads and seats stay fixed. A `CLAUDE.md` in the repo means you can open Claude Code in the folder and say what you want changed.
- `office.config.json` grew `mcp.allow` / `mcp.deny` / `mcp.departments` and `tools.web`; `timeout` (seconds) for long tool runs.
- Live chat now opens with the agent's real job description instead of the demo greeting and sample file.
- `npm run check` validates the roster and the connector endpoint.

## 3.0.0-beta.4 — 6 Sep 2026

- Dark mode: press D, add `#dark=1`, open `command-centre-v2-dark.html`, or visit http://localhost:4520/dark. The scene relights, pods and walkways re-tint, the Brain and wires swap ink.

## 3.0.0-beta.3 — 6 Sep 2026

- No more "demo" label: the panel shows LIVE · CLAUDE when the server is connected and nothing otherwise.

## 3.0.0-beta.2 — 6 Sep 2026

- The Brain strip is gone from the task panel. Open the Brain with G, by clicking the pod, or by its tag.

## 3.0.0-beta.1 — 6 Sep 2026

Agents Office v3 (Beta): the V3 office as a real, installable app.

- Six departments, 33 agents, each with a role, a voice and a task pool.
- Task Status panel with a command bar: type a task, pick the department, the office routes it to the right agent through Claude and the agent produces the deliverable, saved as a note in your brain folder.
- The Brain is your own folder of Markdown notes with `[[wiki links]]`, drawn as a graph over the centre pod, rebuilt live as agents write. `G` opens the full graph with search and a note preview.
- Chat with any agent: real conversation in that agent's persona, grounded in your notes. `revise: …` reworks the last deliverable.
- Runs on your existing Claude Code login, or on an API key if you set one. Nothing leaves your machine except the calls to Claude.
- `npm run check` — the build loop: build, offline smoke, server smoke; `npm run check:live` adds one real task and one chat turn.


## 0.1.0 — 7 Aug 2026

First public release: daemon-based office with inboxes, approvals and an outbox.
