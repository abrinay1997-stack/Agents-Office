// Versión móvil (24 dic 2026) — «Mandar a un departamento» desde el visor del Estudio: una hoja con a quién y qué hacer. Crea una tarea
// normal (POST /api/media/to-dept); el agente que elija la oficina recibe el archivo de referencia. Lo que se envía fuera sigue pidiendo el OK.
import { esc } from '../ui.js';
import { DEPTS } from '../deptos.js';
import { campoDepto } from '../placa.js';
import { conEstado } from '../../accion.js';

const RECUERDA = 'ao.mv.st.depto';
const ultimo = () => { try { return localStorage.getItem(RECUERDA) || ''; } catch { return ''; } };

export function mandarADepto(ctx, it, claves) {
  const video = it.kind === 'video', antes = ultimo();
  const opciones = claves.map(k => `<option value="${esc(k)}"${k === antes ? ' selected' : ''}>${esc(DEPTS[k] || k)}</option>`).join('');
  const h = ctx.hoja({ titulo: 'Mandar a un departamento',
    cuerpo: `<label class="mv-lab" for="mvDP">Departamento</label>
      ${campoDepto(claves.includes(antes) ? antes : claves[0], `<select id="mvDP" class="mv-campo">${opciones}</select>`)}
      <label class="mv-lab" for="mvDT">Qué hacer con ${video ? 'este video' : it.kind === 'audio' ? 'este audio' : 'esta imagen'}</label>
      <input id="mvDT" class="mv-campo" type="text" maxlength="300" autocomplete="off" autocapitalize="sentences" enterkeyhint="send" placeholder="Úsala en el post del viernes" aria-describedby="mvDE">
      <p class="mv-err" id="mvDE" role="alert" hidden></p>`,
    acciones: [{ texto: 'Cancelar', alTocar: x => x.cerrar() }, { texto: 'Crear la tarea', tipo: 'primario', alTocar: (_, b) => enviar(b) }] });
  const campo = h.cuerpo.querySelector('#mvDT'), err = h.cuerpo.querySelector('#mvDE');
  async function enviar(b) {
    const text = campo.value.trim(), dept = h.cuerpo.querySelector('#mvDP').value;
    if (!text) { err.hidden = false; err.textContent = 'Escribe en una línea qué hacer.'; campo.setAttribute('aria-invalid', 'true'); campo.focus(); return; }
    try { localStorage.setItem(RECUERDA, dept); } catch { /* sin almacenamiento */ }
    const r = await conEstado(b, () => ctx.api('/api/media/to-dept', { method: 'POST', body: { file: it.file, dept, text } }), { ocupado: 'Creando…', hecho: 'Creada', ms: 200 });
    if (r.ok) { h.cerrar(); ctx.toast(`Tarea creada en ${DEPTS[dept] || dept}.`); }
  }
  campo.addEventListener('input', () => { err.hidden = true; campo.removeAttribute('aria-invalid'); });
  return h;
}
