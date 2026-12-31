// QUÉ puede hacer una IA conectada con «Acceso total», ruta por ruta (28 dic 2026). Puro y sin imports: se prueba entero sin red ni base.
//
//   clasificar(método, ruta, cuerpo) → { veto: motivo }            nunca, ni con acceso total: es la identidad de una persona, un secreto o la llave del propio conector
//                                    | { clases: [...], siempre }  las clases de Ajustes → IA conectada que toca («publicar», «anuncios», «generar», «borrar», «ajustes»); [] = trabajo normal
//
// `siempre: true` pide confirmación aunque el dueño haya puesto esa clase en «sin preguntarme»: lo irreversible y toda ruta que escribe y que nadie clasificó (una ruta nueva nace preguntando).
// Una clase es un permiso del DUEÑO, no una capa de seguridad más: los topes de dinero, los roles y las reglas de cada módulo se aplican después, en la ruta de siempre.

const V = {
  yo: 'es la cuenta de una persona (contraseña, foto, sesiones): la maneja esa persona en su perfil',
  equipo: 'las cuentas, los permisos y las invitaciones del equipo los maneja un administrador en Ajustes → Equipo',
  conector: 'el conector no se administra a sí mismo: dar o quitar acceso, y cortar conexiones, es de un administrador en Ajustes → Conectar Claude',
  restablecer: 'restablecer la oficina borra o reemplaza todo: solo una persona, con su contraseña delante',
  migrar: 'la migración reemplaza datos enteros: es un script del dueño',
  secreto: 'lleva una llave o un token: los secretos los pone una persona en Ajustes, nunca pasan por una conversación',
  sesion: 'iniciar sesión en un servicio da el permiso de una persona: lo hace esa persona en su navegador',
  telegram: 'lleva los Telegram personales y quién aprueba qué: se maneja en Ajustes → Telegram',
  chat: 'el chat del equipo es privado entre personas',
  notas: 'las notas personales son privadas de cada cuenta',
  avisos: 'las notificaciones son de cada persona',
  publica: 'es una dirección para sistemas externos, con su propio secreto',
  ia: 'los permisos de la IA conectada solo los cambia una persona en Ajustes → IA conectada: una IA no se da permisos a sí misma',
  funcion: 'ese interruptor es del acceso a la oficina: lo cambia una persona en Ajustes → Funciones nuevas',
  binario: 'recibe el archivo crudo: para subir usa «archivo_del_estudio»',
};

/** [método (o «*»), ruta, motivo]. Se mira primero y vale también para LEER. */
const VETOS = [
  ['*', /^\/api\/(yo|salir|acceso|invitacion)(\/|$)/, V.yo],
  ['*', /^\/api\/equipo(\/|$)/, V.equipo],
  ['*', /^\/api\/conectar-claude(\/|$)/, V.conector],
  ['*', /^\/api\/restablecer(\/|$)/, V.restablecer],
  ['*', /^\/api\/migrar(\/|$)/, V.migrar],
  ['*', /^\/api\/conectores\/[^/]+\/token$/, V.secreto],
  ['*', /^\/api\/conectores\/([^/]+\/)?oauth(\/|$)/, V.sesion],
  ['*', /^\/api\/(settings\/telegram|vinculo-telegram)(\/|$)/, V.telegram],
  ['*', /^\/api\/chat\/./, V.chat],
  ['*', /^\/api\/notas-personales(\/|$)/, V.notas],
  ['*', /^\/api\/notificaciones(\/|$)/, V.avisos],
  ['*', /^\/api\/(hook|telegram|live)(\/|$)/, V.publica],
  ['*', /^\/api\/anuncios\/conversiones\/webhook$/, V.publica],
  ['POST', /^\/api\/business\/kpi$/, V.publica],
  ['PUT', /^\/api\/media\/archivo\//, V.binario],
];

/** Las tarjetas de gasto que abrió ESTA conexión: la excepción de `conectar-claude`. El puente comprueba que sean suyas. */
export const TARJETA_PROPIA = /^\/api\/conectar-claude\/solicitudes\/(g[0-9a-f]{9,40})\/(aprobar|rechazar)$/;
export const FUNCIONES_VETADAS = Object.freeze(['sesion-deslizante', 'acceso-retroceso', 'mcp', 'dominios-conector', 'claudes-agentes']);
/** Las acciones de anuncios que no gastan (pausar y bajar solo pueden reducir el gasto; archivar, además, borra). */
export const ANUNCIOS_LIBRES = Object.freeze(['pausar', 'bajar_presupuesto', 'archivar']);

/** [método (o «*»), ruta, clases, siempre?]. La primera que coincide manda. Todo DELETE añade «borrar» aparte. */
const REGLAS = [
  // tareas y rutinas: poner a trabajar no pregunta (lo frena el presupuesto del mes); aprobar es lo que envía
  ['POST', /^\/api\/tasks\/(approve-batch|[^/]+\/approve)$/, ['publicar']],
  ['*', /^\/api\/(tasks|tareas|routines|team)(\/|$)/, []],
  ['POST', /^\/api\/agentes\/[^/]+\/ejecutar$/, []],
  ['POST', /^\/api\/agents\/[^/]+\/forget$/, ['borrar']],
  ['*', /^\/api\/(agents|departamentos)(\/|$)/, ['ajustes']],
  ['*', /^\/api\/skills(\/|$)/, []],
  ['POST', /^\/api\/chat$/, []],
  ['*', /^\/api\/claudes\/[^/]+(\/probar)?$/, ['ajustes']], // con qué trabaja cada agente; su token y su dirección, nunca (vetoDelCuerpo)
  ['*', /^\/api\/entregas(\/|$)/, []], // solo se borran (todo DELETE añade «borrar»)
  // Dimitri
  ['POST', /^\/api\/sub\/ops$/, ['publicar', 'anuncios', 'generar', 'borrar']], // sus tarjetas pueden ser de cualquier cosa: rige lo más estricto
  ['POST', /^\/api\/sub\/studio$/, ['generar']],
  ['POST', /^\/api\/sub\/borrar$/, ['borrar']],
  ['*', /^\/api\/sub(\/|$)/, []],
  // contenido y bandeja
  ['POST', /^\/api\/contenido\/piezas\/[^/]+\/(aprobar|entregar|publicar-ya|reintentar)$/, ['publicar']],
  ['POST', /^\/api\/contenido\/(cola\/tick|historias-auto\/preparar)$/, ['publicar']],
  ['*', /^\/api\/contenido\/bandeja\/(deshacer|[^/]+\/(enviar|ocultar))$/, ['publicar']],
  ['PUT', /^\/api\/contenido\/config$/, ['ajustes']],
  ['*', /^\/api\/contenido(\/|$)/, []],
  // anuncios
  ['POST', /^\/api\/anuncios\/(accion|deshacer|conversiones|conversiones\/probar|borradores\/[^/]+\/crear|sugerencias\/[^/]+\/aplicar)$/, ['anuncios']],
  ['POST', /^\/api\/anuncios\/creativos\/[^/]+\/variaciones$/, ['generar']],
  ['*', /^\/api\/anuncios(\/|$)/, []],
  // estudio
  ['POST', /^\/api\/media\/(jobs|generate|edit|presets\/apply|lotes|jobs\/[^/]+\/retry|lotes\/[^/]+\/filas)$/, ['generar']],
  ['PATCH', /^\/api\/media\/lotes\/[^/]+$/, ['generar']],
  ['POST', /^\/api\/media\/trash\/purge$/, ['borrar'], true],
  ['PUT', /^\/api\/media\/limites$/, ['ajustes']],
  ['*', /^\/api\/media(\/|$)/, []],
  ['POST', /^\/api\/voces\/(design|clone)$/, ['generar']],
  ['*', /^\/api\/voces(\/|$)/, []],
  ['POST', /^\/api\/series\/([^/]+\/(generar|continuar|resolver))$/, ['generar']],
  ['*', /^\/api\/series(\/|$)/, []],
  // la oficina
  ['POST', /^\/api\/modelos\/(probar|comparar)$/, ['generar']],
  ['*', /^\/api\/(modelos|conectores|settings|funciones|cifras|voice|triggers|business)(\/|$)/, ['ajustes']],
  ['POST', /^\/api\/costs\/apply$/, ['ajustes']],
  ['POST', /^\/api\/onboard\/(aplicar|deshacer)$/, ['ajustes']],
  ['POST', /^\/api\/onboard\/(company|descartar)$/, []],
  ['*', /^\/api\/(notices|biblioteca)(\/|$)/, []],
];

const toca = (metodo, ruta) => ([m, re]) => (m === '*' || m === metodo) && re.test(ruta);

/** Lo que dice el CUERPO y no la ruta: aprobar o quitar el OK con un campo, borrar con una acción. A cualquier profundidad. */
function clasesDelCuerpo(x, acc = new Set(), hondo = 0) {
  if (!x || typeof x !== 'object' || hondo > 8) return acc;
  for (const [k, v] of Object.entries(x)) {
    if (((k === 'needsOk' || k === 'pideSi') && v === false) || (/^(aprobada|approved|autonomous)$/.test(k) && v === true)) acc.add('publicar');
    if (/^(estado|state|accion|action|op|que|tipo)$/.test(k) && typeof v === 'string') {
      if (/^(aprobad[ao]|aprobar|approve|approved|publicar|publicad[ao])$/i.test(v)) acc.add('publicar');
      if (/^(borrar|eliminar|delete|purgar|archivar)$/i.test(v)) acc.add('borrar');
    }
    clasesDelCuerpo(v, acc, hondo + 1);
  }
  return acc;
}

/** Un cambio de ajustes que esta IA no hace, dicho en palabras; null si puede. */
function vetoDelCuerpo(ruta, b) {
  if (ruta === '/api/settings' && Object.keys(b?.changes || {}).some((k) => /^ia(\.|$)/i.test(k.trim()))) return V.ia;
  if (ruta.startsWith('/api/funciones') && FUNCIONES_VETADAS.some((f) => JSON.stringify(b ?? {}).includes(`"${f}"`))) return V.funcion;
  if (ruta.startsWith('/api/conectores') && ['token', 'secreto', 'cabeceras', 'authorization'].some((k) => b?.[k] !== undefined && b[k] !== null && b[k] !== '')) return V.secreto;
  if (ruta.startsWith('/api/claudes') && ['token', 'direccion', 'quitarToken'].some((k) => b?.[k] !== undefined)) return V.secreto;
  return null;
}

export function clasificar(metodo, ruta, cuerpo = undefined) {
  if (TARJETA_PROPIA.test(ruta)) return metodo === 'POST' ? { clases: ruta.endsWith('/aprobar') ? ['generar'] : [], tarjeta: TARJETA_PROPIA.exec(ruta)[1] } : { veto: V.conector };
  const no = VETOS.find(toca(metodo, ruta)); if (no) return { veto: no[2] };
  if (metodo === 'GET') return { clases: [] };
  const vc = vetoDelCuerpo(ruta, cuerpo); if (vc) return { veto: vc };
  const r = REGLAS.find(toca(metodo, ruta));
  const clases = new Set(r ? r[2] : []);
  if (metodo === 'DELETE') { clases.delete('ajustes'); clases.add('borrar'); }
  if (ruta === '/api/anuncios/accion' && ANUNCIOS_LIBRES.includes(cuerpo?.tipo)) clases.delete('anuncios');
  for (const c of clasesDelCuerpo(cuerpo)) clases.add(c);
  const reemplaza = ruta === '/api/brain/upload' && cuerpo?.replace === true; // puede pisar una nota CLAVE del Cerebro
  return { clases: [...clases], ...(!r && ruta !== '/api/brain/upload' || r?.[3] || reemplaza ? { siempre: true } : {}), ...(!r && ruta !== '/api/brain/upload' ? { sinClasificar: true } : {}) };
}

/** Qué hacer con esas clases según los permisos del dueño ({ publicar: 'confirmar' | 'libre' | 'no', … }) → { no: clase } | { confirmar: bool }. Rige lo más estricto. */
export function decidir({ clases, siempre = false }, permisos) {
  const no = clases.find((c) => permisos[c] === 'no'); if (no) return { no };
  return { confirmar: siempre || clases.some((c) => permisos[c] !== 'libre') };
}

/** Lo que ve la IA cuando pregunta qué hay. No es la lista de todas las rutas: es lo que se usa, con su cuerpo. Las demás herramientas del conector ya leen y crean borradores. */
export const CATALOGO = Object.freeze({
  tareas: ['Aprobar, devolver, corregir, editar el borrador y contestar a un agente: herramienta «aprobaciones»', 'Crear, correr, detener, repetir, archivar, borrar, valorar, varias a la vez: «tareas_total»', 'Correr, cambiar o borrar una rutina; proyectos y etiquetas: «rutinas_total»',
    'GET /api/tasks · todas las tareas (su `state`, `result`, `draft`)', 'POST /api/agentes/<id>/ejecutar {texto} · una ejecución suelta'],
  contenido: ['GET /api/contenido · piezas, cola y configuración', 'Crear y editar piezas: herramienta «contenido_cambiar»', 'POST /api/contenido/piezas/<id>/aprobar {} · queda en la cola y sale a su hora',
    'POST /api/contenido/piezas/<id>/publicar-ya {} · sale en este minuto (Ajustes → Contenido → «Publicar ahora» encendido)', 'POST /api/contenido/piezas/<id>/devolver {motivo?}', 'POST /api/contenido/piezas/<id>/reintentar {redes?}',
    'POST /api/contenido/piezas/<id>/quitar {} · sacarla de la cola', 'DELETE /api/contenido/piezas/<id>', 'PUT /api/contenido/config {…} · primero GET'],
  bandeja: ['GET /api/contenido/bandeja · comentarios y mensajes de Instagram y Facebook', 'POST /api/contenido/bandeja/<id>/enviar {texto} · responde al cliente', 'POST /api/contenido/bandeja/<id>/ocultar {ocultar}',
    'POST /api/contenido/bandeja/<id>/descartar {}', 'POST /api/contenido/bandeja/sincronizar {}'],
  anuncios: ['Leer campañas y armar borradores: herramientas «anuncios» y «anuncios_cambiar»', 'POST /api/anuncios/borradores/<id>/validar {} · Meta lo revisa, no crea nada', 'POST /api/anuncios/borradores/<id>/crear {} · la crea en Meta EN PAUSA',
    'POST /api/anuncios/accion {tipo, id, valor?, fin?} · tipo: activar, reanudar, subir_presupuesto, alargar, relanzar (gastan) · pausar, bajar_presupuesto, archivar (no gastan)', 'POST /api/anuncios/sugerencias/<id>/aplicar {}', 'POST /api/anuncios/sincronizar {}'],
  estudio: ['Generar: «generar_imagen», «generar_video», «generar_voz», «generar_musica», «aplicar_preset», «crear_lote» dan el precio y abren una tarjeta', 'POST /api/conectar-claude/solicitudes/<id de la tarjeta>/aprobar {} · la genera (solo las que abrió esta conexión)',
    'POST /api/media/edit {file, instruction, model?} · editar una imagen', 'GET /api/media/jobs/<id>', 'Ver o subir un archivo: «archivo_del_estudio»', 'DELETE /api/media/item/<id> · a la papelera', 'POST /api/media/to-dept {file, dept, text}',
    'POST /api/voces/design {name, prompt, previewText}', 'POST /api/series/<id>/generar {modo: muestra|todo}', 'POST /api/series/<id>/continuar {modo: todo}'],
  cerebro: ['Buscar y leer notas: herramienta «cerebro»', 'Crear, editar, añadir, mandar a la papelera y restaurar: herramienta «cerebro_cambiar» (una nota CLAVE pide `confirmado`)'],
  agentes: ['Hablar con un agente, con qué Claude trabaja y olvidar una lección: herramienta «agentes_total»', 'Su ficha, sus instrucciones y el nombre de un departamento: «agentes_cambiar»', 'Los botones de las propuestas de Dimitri: «dimitri_total»', 'Hacer TÚ su trabajo: «trabajo_de_agente»', 'GET /api/agents', 'PATCH /api/agents/<id> {…}'],
  ajustes: ['GET /api/settings · todos los campos con su `path`, su valor y su ayuda (también los límites: `limites.*`)', 'POST /api/settings {changes: {"<path>": valor}}', 'GET /api/funciones · POST /api/funciones {id, activo}', 'GET /api/modelos · PUT /api/modelos {ajustes}',
    'GET /api/conectores · PATCH /api/conectores/<nombre> {activo} · DELETE /api/conectores/<nombre>', 'GET /api/costs · POST /api/costs/apply {…}', 'GET y POST /api/cifras {items}', 'GET y POST /api/voice {text}', 'GET y PUT /api/triggers {triggers}'],
});
export const AREAS = Object.freeze(Object.keys(CATALOGO));
