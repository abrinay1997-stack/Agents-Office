# Los límites de la oficina

Auditoría del 28 de diciembre de 2026, pedida por el dueño: «todos los límites que haya en el código, modificables en Ajustes». Antes muchos eran números sueltos en el código.

## Los que se cambian en Ajustes → Límites

Están en `limites-campos.mjs` (una sola lista: el campo, su valor de fábrica y su rango) y el Worker los lee con `cloudflare/worker/lib/limites.js`. Valen al instante, sin publicar nada. De fábrica son los que ya regían.

- **IA conectada:** gastos que puede pedir al día (el de 40) y a la vez, cambios por minuto y por día, series por día, letras por respuesta.
- **Agentes:** mensajes por minuto y por día, ejecuciones a mano, tareas por minuto, pasos por tarea y por mensaje, búsquedas y páginas de internet, consultas a conectores. También los de Dimitri.
- **Oficina:** pruebas de modelos y de conectores, cuántos conectores, lecturas de la web, conexiones del Cerebro con IA, lotes del Estudio, sugerencias de anuncios.
- **Equipo:** mensajes y canales del chat, notas personales.

El dinero ya se cambiaba en sus secciones: presupuesto del mes (Costos), topes del Estudio (Estudio) y topes de Anuncios (Anuncios).

Un límite nuevo en el código va en `limites-campos.mjs`, no en una constante. `cloudflare/tests/limites.test.mjs` falla si un campo no se usa.

## Los que NO están en Ajustes, y por qué

**Los pone otro servicio.** Subirlos aquí no haría nada, o haría que la petición falle:

- Meta: publicaciones por día de Instagram, llamadas por hora, largo de los textos, tamaño y duración de los videos.
- Claude y los motores del Estudio: tamaño de una imagen (5 MB, 8,000 píxeles), largo de una idea, imágenes por pedido.
- Cloudflare: 128 MB de memoria, 2 MB por registro y un número de consultas por vuelta. De ahí salen los tamaños de archivo (12 MB por imagen, 25 MB por video), las 6 imágenes que mira un agente por tarea, los 8 pasos de un agente por vuelta del reloj (la tarea sigue en la vuelta siguiente) y lo que hace Contenido en cada vuelta.

**Protegen la entrada a la oficina.** Un campo para aflojarlos sería lo primero que cambiaría quien robe una sesión:

- Intentos de acceso (20 por minuto y dirección, 8 fallos por correo), registro de aplicaciones en el conector, llamadas de sistemas externos por minuto.
- Cuánto dura una conexión: 1 hora cada llave, 30 días sin usarse y 180 días en total.
- Dominios permitidos por conector (20).

**Son de calidad o de forma:** instrucciones de un agente (2,000 letras), una habilidad (5,800), historias automáticas al día (5) e intentos de una publicación (3).

## Lo que puede hacer una IA con acceso total

Eso no es un límite sino un permiso: Ajustes → IA conectada. Ver `docs/conectar-ia.md`.
