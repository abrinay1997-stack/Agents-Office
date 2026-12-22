// Los nombres de los seis departamentos en la versión móvil: un solo sitio. De fábrica los de siempre; si el dueño los cambió (GET /api/agents →
// `departamentos`, solo en la nube), se ponen aquí EN EL MISMO objeto que ya importaron las pantallas, así todas ven el nombre nuevo al pintar.
export const DEPTS = { emails: 'Correos', sales: 'Ventas', marketing: 'Marketing', ops: 'Operaciones', fin: 'Finanzas', delivery: 'Entregas' };
export function ponerNombres(mapa) {
  for (const k of Object.keys(DEPTS)) if (typeof mapa?.[k] === 'string' && mapa[k].trim()) DEPTS[k] = mapa[k].trim();
}
