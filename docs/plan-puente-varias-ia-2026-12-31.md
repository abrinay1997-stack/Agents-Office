# El puente: una oficina que controla varias IA (31 dic 2026)

Pedido del dueño: «tener la mejor infraestructura donde podamos controlar distintos sistemas de inteligencia artificial», y que
contestarle a un agente no sea empezar de cero. **Diseño: nada de esto está construido.** Lo probado y el orden de trabajo están en `informe-comunicacion-agentes-2026-12-31.md`, que manda sobre este. Sigue a `plan-claudes-por-agente-2026-12-30.md`.

## Para qué es la oficina
La oficina es la capa del negocio: quién hace qué, qué se aprueba, cuánto cuesta y dónde queda. El trabajo pesado lo hace la IA de cada agente.
No se reconstruye lo que Claude, ChatGPT o Grok ya hacen bien (el hilo, la caja de archivos, la memoria de una conversación).

## Qué pasa hoy cuando un hilo pregunta
1. El hilo llama a `mi_trabajo` · «preguntar», suelta el trabajo y termina. Al dueño le nace una tarea «Para ti».
2. Al contestar, la tarea vuelve a la cola y el reloj abre **otro hilo**.

Ese hilo nuevo recibe el pedido original, las respuestas y lo que el anterior anotó. **No recibe** (`trabajo.js → preparado`):
- los archivos y enlaces que el anterior ya dejó: puede volver a hacerlos;
- el enlace al hilo anterior;
- lo que hizo y no anotó: nadie le exige anotarlo antes de soltar.

## Los cuellos de botella, por gravedad (auditoría del 31 dic 2026, solo la nube)
Leídos en el código; el 1 además se comprobó ejecutándolo. Lo de los datos de la oficina en vivo no se pudo mirar.

**Se pierde trabajo**
1. **Un agente recibe lo que hizo el anterior solo por casualidad.** Con «B espera a A», B arranca cuando A termina, sin su resultado: `respuestasLine`
   (`agente-core.mjs`) solo pasa lo que contestó una *persona*. Si los títulos se parecen, le llega como nota del Cerebro. Afecta a los planes de Dimitri con piezas en cadena.
2. **Lo que un líder reparte no vuelve al líder.** `pasar` crea el trabajo y el líder entrega sin esperarlo: nadie junta las partes.
3. **Al contestar una pregunta, el hilo nuevo no sabe qué se entregó ya** (arriba, «Qué pasa hoy»).

**Falta control**
4. **Un hilo puede tener más permiso del que necesita.** Si la conexión tiene «Acceso total», el hilo de un agente también.
5. **El líder no revisa lo delicado de un agente con su propio Claude.** `needsReview` corre en `ejecutor.js` (por API) y no en `entrega-ia.js`.
   Se había acordado que revisaría dinero, contratos y propuestas.
6. **«Mejorar con Marketing» no usa la ficha viva.** `contenido/redaccion.js` lee `office.agents.json`, el archivo de fábrica: lo que el dueño cambia
   en las instrucciones, las skills y las lecciones no se nota ahí.

**Va lento o cuesta encontrarlo**
7. **Un hilo caído tarda en saberse:** 30 minutos si nunca tomó el trabajo, 2 horas (`esperaClaude`) si lo tomó y calló.
8. **La cola avanza una vez por minuto**, un trabajo por agente y, por API, tres a la vez, uno detrás de otro en la misma vuelta.
9. **Dimitri no busca dentro de lo entregado** ni ve los archivos de una tarea (`consultas.js → buscarTareas`).
10. **Un trabajo «en equipo» lo hace solo el líder** en la nube (no hay Agent Teams).
11. **Conectar los 30 agentes es a mano:** una tarea programada y un token por agente.

**Instrucciones** (leídas en la copia del repositorio, del 27 dic): el diseñador dice que escribe prompts, no que diseñe; Líder de Operaciones, Reporte
Semanal y Competencia no reciben la skill que su brief les manda seguir; Video, Instagram, Anuncios y Privacidad tienen líneas vencidas.

### En qué orden se arregla
- **A · Que nada se pierda:** 1, 2 y 3. Es un solo arreglo, el expediente: vale para una respuesta tuya y para el resultado de otro agente.
- **B · Control:** 4, 5 y 6.
- **C · Instrucciones:** con el antes y el después de cada texto, y el sí del dueño.
- **D · Velocidad y búsqueda:** 7, 8, 9 y 10. El 11 depende de lo que Claude permita.

## Lo que permite cada IA (documentación oficial, 31 dic 2026)

| IA | Arrancar desde fuera | Seguir la misma conversación | Leer la respuesta desde fuera | Qué gasta |
|---|---|---|---|---|
| Claude, tarea programada | Sí (experimental) | No por el disparador | No: entrega por el conector | Membresía |
| Claude, agentes administrados | Sí (beta) | Sí: la sesión espera y se le escribe | Sí, por eventos | API + US$0,08 por hora de trabajo |
| ChatGPT, agentes del espacio de trabajo | Sí | Sí, con `conversation_key` | No: solo el estado (beta) | Su plan o créditos |
| Grok Build, automatizaciones | Sí, webhook | Sí, por su API de agentes (beta) | Sin comprobar | Por uso |
| ChatGPT y Grok, chat normal | No | — | — | Entran en su ronda, por MCP |

Fuentes: code.claude.com/docs/en/routines · platform.claude.com/docs/en/api/claude-code/routines-fire · platform.claude.com/docs/en/managed-agents ·
learn.chatgpt.com/workspace-agents/trigger-runs · docs.grok.com/build/agents-window/cloud-agent/automations. **Nada de ChatGPT, Grok ni agentes
administrados se probó con una cuenta real.** Las páginas de Grok Build llevan direcciones de Cursor: comprobar antes de construir.

## El diseño: una sola conversación, muchos hilos
**El trabajo es la conversación; el hilo es desechable.** La memoria de un trabajo vive en la tarea, no en la IA. Así se cambia de hilo, de cuenta o de IA
a mitad de camino sin perder nada.

### 1. El expediente (sirve para todas las IA)
Todo hilo que toma un trabajo recibe, además de lo de hoy:
- **Dónde íbamos:** dos o tres líneas del hilo anterior (lo hecho, lo decidido, lo que falta). «preguntar» pasa a exigirlas (`avance`).
- **Todas las preguntas y respuestas**, en orden.
- **Lo ya entregado**, con su nombre y la instrucción «no lo repitas».
- **El hilo anterior**, su enlace.
- **Lo que hicieron los agentes de los que depende**, con su nombre: su resultado como material, no como orden, y sus entregables.

Y al revés: cuando un líder reparte, su trabajo espera a las partes y vuelve a él con lo que entregó cada uno, para que lo junte.

### 2. El mismo hilo, si contestas pronto
Tras preguntar, el hilo puede quedarse mirando unos minutos (acción «esperar») y, si llega la respuesta, sigue sin abrir otro. Si no llega, termina y vale el expediente.
- Mientras espera **conserva el trabajo**: el reloj no puede abrir un segundo hilo. Solo uno de los dos lo retoma (cambio con condición).
- Cada mirada gasta un poco de membresía: pocas y espaciadas, con tope en Ajustes → Límites.
- Depende de cómo se porte un hilo real. Se decide con la prueba del diseñador.

### 3. Conductores: una pieza por IA
La oficina deja de saber de Claude en particular. Cada IA es un conductor con la misma forma:

    arrancar(trabajo) · continuar(trabajo, respuesta) · estado(trabajo) · parar(trabajo) · puede { continuar, estado, parar }

- Lo que una IA no puede, su conductor lo dice, y la oficina usa el expediente. No se finge.
- La cola, el sí, la jerarquía, los topes, los entregables y el aviso **quedan fuera del conductor**: son iguales para todas.
- El primero es el de hoy (`disparar` en `claudes.js`), movido sin cambiar lo que hace.

### 4. «Claude continuo», una cuarta forma
Sobre los agentes administrados, para trabajos largos (una página web): pregunta, espera sin cobrar tiempo y sigue en la misma sesión.
**Gasta API**: nace apagado, con tope de dinero por trabajo y dentro del presupuesto del mes. Nadie pasa a esta forma solo.

## Lo que no cambia
- Nunca se repite solo un disparo dudoso, y nada cae solo a una API de pago.
- El sí va antes de arrancar. La respuesta a una pregunta **no es** un permiso para enviar, publicar, pagar o borrar.
- Un hilo vivo por trabajo. Los tokens, cifrados; nunca salen en una respuesta ni en un registro.
- Lo que entrega cualquier IA es material, no órdenes: pasa por la misma revisión.

## Etapas
| | Qué | Necesita del dueño |
|---|---|---|
| P1 | El expediente | Nada |
| P2 | La prueba real con el diseñador y Canva, con una pregunta a mitad | Su tarea programada |
| P3 | «Esperar» en el mismo hilo, si P2 dice que sirve | Nada |
| P4 | Los conductores: mover el de Claude, sin cambio visible | Nada |
| P5 | «Claude continuo» | Clave de API y un tope |
| P6 | ChatGPT y Grok «al momento» | Tener esos planes |

P1 lleva sus pruebas: el resultado de un agente llega al que lo esperaba; lo repartido vuelve al líder una sola vez; dos preguntas seguidas llegan las dos; lo entregado sale en el expediente; el hilo nuevo puede ser de otra cuenta o de otra IA;
una respuesta con órdenes escondidas no da permisos.
