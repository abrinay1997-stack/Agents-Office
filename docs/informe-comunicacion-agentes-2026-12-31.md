# Quién se comunica con quién en la oficina (informe y plan, 31 dic 2026)

**Cómo se probó.** La versión publicada (`b5904bf`), levantada aparte con datos inventados, usada por su conector MCP de verdad: permiso, token y llamadas.
No se entró a la oficina en vivo: esa sesión no tenía el conector «Agents Office». La IA de los agentes por API era de mentira. Sin probar: un hilo real.

## El conector
| Permiso de la conexión | Herramientas |
|---|---|
| lectura | 25 |
| trabajar por sus agentes | 26 |
| oficina | 43 |
| gasto | 49 |
| acceso total | 57 |

Se llamaron las 105 acciones de las herramientas de solo lectura: 83 contestaron; 18 pidieron el id que les faltaba, como deben; 1 (`rutinas` ver) dijo que
esa rutina no existe; 3 dependen de algo apagado o sin llave en la prueba (lotes, series y voces de MiniMax). **Ninguna rota.** Las que escriben no se
probaron todas, solo las del recorrido de abajo.

## El mapa: 870 parejas posibles entre los 30 agentes
Cada agente con su Claude intentó pasarle trabajo a los otros 29. **Pudieron 48: 24 de líder a agente y 24 de agente a su líder.** Es la jerarquía acordada.

| Isla | Líder | Le reparte a |
|---|---|---|
| Correos (emails) | elead | cmail, imail, vmail, kmail, comply |
| Operaciones (ops) | olead | scout, report |
| Ventas (sales) | lexi | enzo, ilm, pros, piper |
| Marketing | mlead | riley, newt, gfx, ada, iggy, vid |
| Entrega (delivery) | dlead | qa, cass, dasst, ona |
| Finanzas (fin) | alead | invo, apay, recon |

- **Entre compañeros:** no se hablan; todo sube al líder.
- **Entre líderes de islas distintas:** no hay camino. Solo Dimitri o el dueño cruzan islas.
- **Dimitri:** manda a los 30, ordena piezas en cadena y reúne a 2 o 3 agentes en una sola llamada a la IA (no se hablan entre ellos: una IA lee sus fichas).
- **El dueño:** a cualquiera, por la página, Telegram o MCP.

### Según cómo trabaje el agente
| | Con su Claude | Por API |
|---|---|---|
| Un líder reparte y la parte arranca | Sí | **No**: no tiene con qué |
| Un agente le pide a su líder | Sí | **No** |
| Proponer trabajo a otra isla | No | Sí, pero nace como idea y no arranca |
| Preguntarle al dueño | Sí | Sí |
| Leer lo que entregó otro | Sí, si tiene su id | **No** |

## Lo que se pierde en el camino
| Prueba | Resultado |
|---|---|
| Lo pasado lleva las palabras del dueño y el recorrido | ✅ |
| Contestar una pregunta no da permiso para publicar | ✅ |
| Tras dos preguntas, el hilo nuevo recibe las dos respuestas | ✅ |
| Lo entregado por un agente llega al que lo esperaba | ⚠️ Por casualidad: solo si los títulos se parecen (sale de una nota del Cerebro) |
| El líder recibe lo que hizo su agente | ❌ |
| El agente recibe lo que contestó su líder | ❌ |
| El trabajo del líder espera a las partes que repartió | ❌ |
| El hilo nuevo sabe qué archivos se entregaron ya | ❌ |
| Una pregunta de más de 400 letras llega entera | ❌ Se corta sin avisar |
| Si el primero falla, se avisa que el segundo quedó esperando | ❌ Espera para siempre |

**En una frase: los agentes saben mandar, pero no saben recibir de vuelta.**

## Permisos: lo que conviene saber antes de conectar a los 30
- **Una conexión hace de todos los agentes que la usan.** Con una sola, el hilo del diseñador pudo tomar un trabajo de Cobros: quién es lo dice él.
- **«Trabajar por sus agentes» lee casi toda la oficina:** costos, Bandeja, cuentas del equipo, cifras y las fichas de los demás. No aprueba ni cambia nada.
- Con «Acceso total», el hilo podría además aprobar.

## Otros sistemas
Agents Office manda su ficha técnica a Chatman y su programador entra allí. **Los 30 agentes no se comunican con D'CASA, Baby Caleb ni MidaPTY**, y Chatman es
solo técnico: no debe llevar trabajo del negocio. Un agente que necesite otro sistema lo hace con el conector de ese sistema en su cuenta de Claude.

---

# Plan de implementación
> **Sustituido (1 ene 2027):** las fases de abajo ya no mandan. El plan vigente, con las correcciones de las auditorías, es `docs/plan-puente-final.md`.

**La idea (criterio del dueño, 1 ene 2027):** se sigue trabajando por jerarquía, y la oficina es la memoria. El trabajo entero se guarda en la tarea; entre agentes
viaja un **resumen de dos o tres líneas con su enlace**, y el detalle lo abre solo quien lo necesita. Así no se copian conversaciones ni se paga dos veces.

## Fase 1 · Que lo mandado vuelva
1. **La ficha de entrega.** Al entregar: qué se hizo, qué falta y dónde está. La escribe quien trabajó y la oficina le pone el enlace y los archivos.
   Si no la escribe, la oficina usa el principio del resultado y lo dice.
2. **El expediente.** Quien toma un trabajo recibe las fichas de los agentes de los que depende, lo ya entregado por hilos anteriores y el último avance. Es
   material, no órdenes.
3. **Abrir el detalle,** por partes, también para los agentes por API.
4. **Esperar las partes.** El líder reparte y suelta su trabajo; vuelve a él una sola vez, cuando terminan todas. Cada parte lleva objetivo, forma de la entrega y límites.
5. **La consulta al líder** vuelve al agente con la respuesta.
6. **Un solo dueño por intento.** Cada intento lleva su número: un hilo viejo no pisa al nuevo.
7. **Retomar con otra cuenta.** Si se acaba la suscripción o el hilo se calla, el líder o el dueño lo pasa a otra cuenta de la oficina, y sigue desde el último avance. Nunca
   se repite solo: primero se mira si ya se envió o publicó algo.
8. **La pregunta larga** llega entera; **si una parte falla,** quien la espera se entera.

*Lista cuando:* los siete ❌ y ⚠️ de arriba salen en ✅ con esta misma prueba, que se queda en el repositorio.

## Fase 2 · El mismo camino para todos
1. **Los agentes por API** ganan «pasar» y «esperar», con las mismas reglas.
2. **Trabajo en equipo de verdad** en la nube: el líder reparte, espera y junta.
3. **El líder revisa lo delicado** (dinero, contratos, propuestas) también cuando el agente usa su Claude.
4. **Entre islas,** de líder a líder. *Necesita la decisión del dueño:* hoy solo cruza Dimitri.

*Lista cuando:* la tabla «Según cómo trabaje el agente» queda igual en las dos columnas.

## Fase 3 · Cada hilo con lo suyo
1. **Un pase por trabajo:** al dispararse, el hilo recibe una clave que solo abre ese trabajo. Sin ella no toma otro. En su ronda, un pase por agente.
2. **«Trabajar» lee lo justo:** el Cerebro, su ficha y lo de su trabajo. Nada de costos, Bandeja ni cuentas, salvo que su puesto lo necesite.
3. **La ficha avisa** si la conexión de un agente tiene «Acceso total».

*Lista cuando:* el hilo del diseñador no puede tomar lo de Cobros ni leer los costos. **Va antes de conectar a los 30.**

## Fase 4 · Encontrar y no esperar
1. Dimitri y las IA conectadas buscan dentro de lo entregado y de los nombres de los archivos.
2. Un hilo caído se nota antes, y la cola arranca al soltar un trabajo, sin esperar al minuto.
3. «Mejorar con Marketing» usa la ficha viva del agente.
4. Las fichas vencidas (diseñador, Video, Instagram, Anuncios, Privacidad), con el antes y el después y el sí del dueño.
5. La Biblioteca: poner al día Marketing y sumar Ventas, Finanzas, Operaciones y Entrega (`analisis-orquestacion-y-skills-2027-01-01.md`).

## Fase 5 · Otras IA
Una pieza por IA y «Claude continuo»: ver `plan-puente-varias-ia-2026-12-31.md`.

## Peores casos, y qué debe pasar
| Si… | Entonces |
|---|---|
| Dos agentes se esperan el uno al otro | Se rechaza al crearlo, como hoy con las dependencias |
| Un líder reparte y ninguna parte vuelve | Al vencer la espera, aviso al dueño; no se repite nada solo |
| Las partes se reparten en cadena sin fin | Siguen los topes: cuatro manos y cinco partes por trabajo |
| Una parte vuelve dos veces | La segunda no despierta otra vez al líder |
| El resultado de un agente trae órdenes escondidas | Entra como dato, y nunca da permiso para enviar |
| Se corta a mitad de guardar | Cada cambio se escribe con condición: o entra entero o se repite |
| Muchas partes disparan muchos hilos | Manda el tope de hilos al día de cada agente |
| Se filtra un pase | Abre un solo trabajo, y se corta |
| Se acaba la suscripción a mitad | Aviso con «pasarlo a otra cuenta»; lo no anotado se pierde, lo anotado sigue |
| La otra cuenta no tiene el mismo conector | Se dice antes de pasarlo |
| El resumen está mal hecho | El enlace al trabajo entero siempre va con él |
| Un trabajo falla tres veces seguidas | Se para y se avisa; no insiste |

Cada fase se publica aparte y con el sí del dueño. La 1 casi no cambia pantallas: un aviso y el botón «Pasarlo a otra cuenta», con su dibujo antes.
