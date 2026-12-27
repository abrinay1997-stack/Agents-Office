// De la escena a la oficina: cada isla es un departamento y cada personaje, un puesto. El nombre que se VE sale siempre de la oficina (el dueño los puede
// cambiar); aquí van por su id. (Los nombres tallados en las islas son parte del modelo: ver CLAUDE.md, «La página de inicio».)
export const DEPTO = { direccion: 'emails', clientes: 'ops', bukoflow: 'sales', panaclaw: 'marketing', atelier: 'delivery', patrimonio: 'fin' };
/** Nombre del personaje al modelarlo → id del puesto. */
export const ID = {
  'BRÚJULA': 'elead', CONCILIADOR: 'cmail', RADAR: 'imail', IDEAS: 'vmail', ACTA: 'kmail', LEGAL: 'comply',
  'TERMÓMETRO': 'olead', AUDITOR: 'scout', 'JUANCITO ADS': 'report',
  'METRÓNOMO': 'lexi', AFINADOR: 'enzo', EDITOR: 'ilm', CM: 'pros', AMPLIFICADOR: 'piper',
  DETECTIVE: 'mlead', NEGOCIADOR: 'riley', DEMO: 'newt', CREADOR: 'gfx', PUBLICIDAD: 'ada', EBOT: 'iggy', EXPLORADOR: 'vid',
  INTENDENTE: 'dlead', CALIDAD: 'qa', MATERIAL: 'cass', PROMPTER: 'dasst', ENTREGA: 'ona',
  CAPITAL: 'alead', COBROS: 'invo', 'INVERSIÓN': 'apay', CONSUMO: 'recon',
};
const PROPIOS = { PANACLAW: 'PanaClaw', BUKOFLOW: 'BukoFlow' };
/** «DIRECCIÓN» → «Dirección»; las marcas, como se escriben. */
export const bonito = n => { const t = String(n || ''); return PROPIOS[t.toUpperCase()] || t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); };

const DIA = { weekday: 'long', day: 'numeric', month: 'long' };
/** → { fecha: 'Domingo, 27 de diciembre', saludo: 'Buenas tardes, Abrinay' } */
export function saludo(ahora, nombre) {
  const h = ahora.getHours(), f = ahora.toLocaleDateString('es-PA', DIA), n = String(nombre || '').trim().split(/\s+/)[0];
  return { fecha: f.charAt(0).toUpperCase() + f.slice(1), saludo: (h < 5 || h >= 19 ? 'Buenas noches' : h < 12 ? 'Buenos días' : 'Buenas tardes') + (n ? ', ' + n : '') };
}
/** Lo tuyo de hoy en una línea: la primera tarea y cuántas más. null = nada que enseñar. */
export function resumenTareas(hoy) {
  const p = (hoy && hoy.pendientes) || []; if (!p.length) return null;
  return { titulo: String(p[0].title || p[0].titulo || p[0].text || 'Tarea sin título'), detalle: 'Para hoy' + (p.length > 1 ? ` · y ${p.length - 1} más` : '') };
}
