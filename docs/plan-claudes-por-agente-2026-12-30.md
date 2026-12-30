# Cada agente con su Claude: por API, en su ronda o al momento (plan, 30 dic 2026 — nada construido)

Pedido del dueño: que Agents Office sea el control remoto de varios Claudes, como hace Chatman. Aquí quedan las decisiones, el diseño y las etapas.
Solo la oficina de la nube. Dibujos (no son la aplicación funcionando): `docs/capturas-claudes-por-agente/`.

## 1. Lo que decidió el dueño

1. **Cada agente trabaja de una de tres formas:**

   | Forma | Quién trabaja | Cuándo | Gasta |
   |---|---|---|---|
   | Por API | Anthropic o Meta AI, con el modelo que se escoja | De inmediato | Saldo de la API |
   | En su ronda | El Claude, ChatGPT o Grok de ese agente, por MCP | Cuando se conecte; toma lo que haya pendiente | Su membresía |
   | Claude al momento | El Claude de ese agente, por su tarea programada | De inmediato; abre un hilo | Su membresía |

2. **Las cuentas:** una para todos, varias, o una distinta por agente.
3. **«Pedirme el sí» antes de enviar, publicar, pagar o borrar** es un interruptor por agente. Nace encendido.
4. **Conversar va siempre por API.** Cuando en el chat se pide un trabajo, se crea la tarea y va a la forma que tenga el agente.
5. **Al terminar, el agente avisa** en el lugar donde se le pidió; también en la campana y en Telegram.
6. **Jerarquía:** el dueño y Dimitri, a cualquiera; un líder, solo a su isla; un agente se lo pide a su líder. El líder es responsable y revisa solo lo delicado.
7. **Que no sea un teléfono roto** (§3).
8. **Las rutinas y el calendario de la oficina también disparan** (§4).

## 2. El recorrido

```
chat · Dimitri · barra · calendario · rutina · disparador · MCP
                         │
                 UNA tarea en la oficina  ← aquí queda todo, falle lo que falle
                         │
          ¿envía, publica, paga o borra, y el agente pide el sí?  → espera el sí
                         │
     Por API ──── el ejecutor de siempre
     En su ronda ─ queda pendiente hasta que su IA entre
     Al momento ── POST …/routines/<trig>/fire → hilo
                         │
          su IA toma la tarea por MCP, trabaja y la entrega
                         │
                aviso al que la pidió
```

- **La tarea es la verdad; el disparo solo dice «hay trabajo».** En `text` viajan únicamente el id de la tarea y el del agente: Claude recibe ese texto marcado como dato no fiable, así que quien manda es la instrucción guardada en su tarea programada. El pedido se lee por MCP.
- **Una bifurcación, en un solo sitio:** `tomarSiguiente` deja de arrancar lo de los agentes que no van por API; un paso nuevo del reloj de cada minuto lo despacha.
- **Un hilo a la vez por agente.** Lo que llegue mientras trabaja espera, y sale al entregar.

## 3. Que no sea un teléfono roto

- **El pedido original viaja literal** y nadie lo reescribe. Quien delega solo puede **añadir** una nota firmada.
- La IA recibe: las palabras del dueño, después cada nota con su autor, y el recorrido (Tú → Dimitri → Líder de Marketing → Diseñador).
- **Si algo no está claro, pregunta** (`pedir_bloqueo`, que ya existe) en vez de suponer.
- El aviso vuelve directo a quien lo pidió, sin que nadie lo resuma por el camino.
- Las reglas de a quién puede pasar trabajo cada uno las comprueba el servidor.

## 4. Rutinas y calendario

- Una rutina o una tarea con fecha **ya crea una tarea normal**: sigue el mismo recorrido sin nada especial.
- **Un solo reloj por agente.** «Al momento»: el horario lo lleva la oficina y su tarea programada en Claude solo necesita el activador API. «En su ronda»: el horario lo lleva Claude (como mucho, cada hora). Con los dos a la vez habría hilos de más.
- Una rutina que pide el sí lo pide **antes** de abrir el hilo.
- **Tope de hilos al día por agente**, editable en Ajustes → Límites, para que una rutina muy seguida no se coma la membresía.

## 5. Lo que permite Claude (leído el 30 dic 2026)

Fuentes: [disparar por API](https://platform.claude.com/docs/en/api/claude-code/routines-fire) · [tareas programadas](https://code.claude.com/docs/en/routines) · [Proyectos](https://code.claude.com/docs/en/claude-projects). Está en prueba: puede cambiar.

- Cada disparo abre otra sesión y no hay forma de repetirlo sin abrir dos: **nunca se reintenta solo**.
- 30 disparos por hora por tarea y 100 por hora por cuenta.
- El token se crea a mano en la web, uno por tarea. No hay API para crearlos.
- El disparo **no admite modelo**: usa el de la tarea programada. La ficha lo guarda como recordatorio. Para elegir desde la oficina hacen falta dos tareas (una por modelo).
- **Claude no avisa al terminar.** El aviso es la entrega por MCP. Si no llega en un plazo, la tarea queda «sin respuesta» con «Intentar otra vez».
- Las instrucciones del Proyecto (16.000 letras) llegan a **todos** sus hilos: ahí va lo común. Lo de cada agente va en su tarea programada.
- Los hilos usan los conectores de esa cuenta de claude.ai. Los candados de la oficina **no los frenan**: por eso el sí va antes del disparo.

**Por comprobar con el piloto:** que una tarea creada dentro de un Proyecto y disparada por API reciba sus instrucciones; que Canva funcione sin pararse a pedir permiso; que las tareas programadas de ChatGPT y Grok puedan usar un conector propio.

## 6. Qué se construye

- **Datos:** una tabla por agente (forma, cuenta, `trig_…`, token cifrado con `lib/cifrado.js`, modelo de recordatorio, pedir el sí, último disparo, estado, enlace del hilo). El token no se devuelve nunca, ni se escribe en un registro.
- **El disparo**, con las reglas de `src/despertar.ts` de Chatman: dirección fija armada con el `trig_…`, apartar antes de llamar, y cada error en palabras. Lo que falla se queda pendiente para la próxima ronda y **nunca pasa solo a la API de pago**.
- **MCP:** hoy `trabajo_de_agente` pide «Acceso total». Nace un permiso menor, **«trabajar»**: ver las tareas propias, tomarlas, anotar, preguntar y entregar. No aprueba, no envía y no gasta.
- **Quién entra:** ChatGPT y Grok, con un token por agente que genera la oficina, o con el botón «Conectar» si no dejan pegar uno (Grok ya está admitido; ChatGPT hay que añadirlo). El conector de Claude es **uno por cuenta**: la oficina solo le deja tomar trabajos de los agentes puestos en esa cuenta.
- **Instrucciones para copiar:** una por agente (quién es, su líder, cómo tomar y entregar) y una común para el Proyecto. Se arman con su ficha al momento.
- **Pantallas:** «Modelo y conexiones» en la ficha (escritorio, inicio 3D y teléfono) y Ajustes → Agentes y control → **APIs y tokens**. Es el mismo dato en los dos sitios. Las claves de Anthropic y Meta siguen siendo secretos del Worker: ahí solo se ve si están puestas.
  - En el inicio 3D: dentro de la ficha que ya existe, sin cajas, con líneas finas y el color de la isla. Las tres formas van en una fila y solo se explica la elegida.
  - El campo «Modelo» de «Editar su ficha» se quita: queda en un solo sitio.
  - Los nombres de agentes y departamentos salen siempre de la oficina.
- **Modelos:** faltan en `modelos-core.mjs` Opus 5.6, Sonnet 5.6 y Fable 5.2 (sus precios ya están en `costs-core.mjs`); «Opus», «Sonnet» y «Fable» pasan a apuntar a ellos, tras probar una tarea con herramientas en cada uno.

## 7. Etapas

Cada una se publica apagada, con pruebas y capturas. Nada se despliega sin el sí del dueño.

1. **Modelos al día.**
2. **La ficha y Ajustes:** guardar la forma de trabajar, el token y copiar instrucciones. Todavía no dispara.
3. **Piloto con el diseñador:** permiso «trabajar», disparo, entrega y aviso. Prueba real con Canva.
4. **Todas las entradas:** chat, Dimitri con la jerarquía, rutinas, calendario y MCP.
5. **ChatGPT y Grok** en su ronda, con una prueba a mano de cada uno.
6. **Los 30 agentes y Dimitri:** guía para que un Claude ayude a crear las tareas; los tokens los saca el dueño.

**Estado (30 dic 2026):** construidas la 1, la 2, la 4, la 5 (la entrada de ChatGPT) y lo necesario para la 3. Falta la prueba real con Canva, la de ChatGPT y Grok a mano, y crear las tareas programadas de los demás agentes.
