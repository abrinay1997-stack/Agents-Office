// Versión móvil (25 oct 2026) — punto de entrada del paquete dist/movil.js (lo pide src/movil-carga.js solo en pantallas de teléfono).
// Crea el armazón, registra las pantallas y se enciende o apaga según la ventana y la preferencia (`ao.movil`: auto · movil · escritorio).
import { crearShell } from './shell.js';
import { montarPlacas } from './placa.js';
import { quitaTelon } from './telon.js';
import { registrar as inicio } from './vistas/inicio.js';
import { registrar as tareas } from './vistas/tareas.js';
import { registrar as calendario } from './vistas/calendario.js';
import { registrar as dimitri } from './vistas/dimitri.js';
import { registrar as aprobaciones } from './vistas/aprobaciones.js';
// equipo C (25 oct 2026): Ajustes (lista → sección con Guardar fijo), Conectores, Costos, Estado, Negocio, Mi perfil/Equipo (nube) y la ficha del agente
import { registrar as ajustes } from './vistas/ajustes.js';
import { registrar as conectores } from './vistas/conectores.js';
import { registrar as costos } from './vistas/costos.js';
import { registrar as estado } from './vistas/estado.js';
import { registrar as negocio } from './vistas/negocio.js';
import { registrar as equipo } from './vistas/equipo.js';
import { registrar as agente } from './vistas/agente.js';
import { registrar as series } from './vistas/series.js'; // N6: Series de imágenes en la nube (la pantalla compartida la pone cloudflare/public/nube-series.js)
// equipo B: Cerebro, Estudio, Buscar (Dimitri con imágenes vive dentro de vistas/dimitri.js → dimitri-extra.js)
import { registrar as cerebro } from './vistas/cerebro.js';
import { registrar as estudio } from './vistas/estudio.js';
import { registrar as buscar } from './vistas/buscar.js';
import { registrar as diferidas } from './vistas/diferidas.js'; // Contenido, Analíticas y Anuncios: su código viaja aparte (dist/movil-d.js)

export const MAX_ANCHO = 820;
const preferencia = () => { try { const v = localStorage.getItem('ao.movil'); return v === 'movil' || v === 'escritorio' ? v : 'auto'; } catch { return 'auto'; } };
// un teléfono acostado pasa de 820 px de ancho, pero sigue siendo un teléfono: dedo y menos de 500 px de alto (la misma consulta que src/movil-carga.js)
export const CONSULTA = `(max-width:${MAX_ANCHO}px),(pointer:coarse) and (max-height:500px)`;
// un iPhone que gira o vuelve de otra aplicación da por un instante medidas que no son: la pantalla física (AO_CHICO, la mide src/shell.html) manda, o se asomaría la oficina de computadora
export const quiere = () => { const p = preferencia(); return p === 'movil' || (p === 'auto' && (window.AO_CHICO || matchMedia(CONSULTA).matches)); };

const shell = crearShell();
for (const r of [inicio, tareas, calendario, dimitri, aprobaciones, cerebro, estudio, buscar, diferidas, ajustes, conectores, costos, estado, negocio, equipo, agente, series]) r(shell);

let duda = false;
function sync() {
  const de = document.documentElement.classList, si = quiere();
  // recién abierto, un iPhone puede dar por un instante medidas de computadora: se vuelve a mirar antes de creerle (se asomaba la oficina de computadora)
  if (!si && de.contains('mv-tel') && !shell.activo && !duda) { duda = true; return void setTimeout(sync, 500); }
  de.remove('mv-pre'); de.toggle('mv-tel', si);
  if (si) { montarPlacas(); shell.iniciar(); } else shell.apagar();
  if (si && shell.actual() === 'inicio') setTimeout(quitaTelon, 2600); else quitaTelon(); // en Inicio lo quita Dimitri cuando ya está listo para recibir (dimitri-portada.js); esto es por si no llega
}
window.AO_MOVIL = { sync, shell, quiere };
const mq = matchMedia(CONSULTA);
mq.addEventListener('change', sync); addEventListener('ao:movil', sync);
sync();
