// El agente que te necesita te lo dice él (29 dic 2026, pedido de Abrinay): levanta la mano, te mira y encima lleva su nombre y lo que necesita.
// Se ve desde lejos, sin entrar a su isla; un toque en él o en su aviso abre la conversación con lo que espera. Quién llama: src/atencion.js.
import { corta, larga, vista, marcarVista } from '../atencion.js';

export class Llamadas {
  constructor({ raiz, api, busca, abre, color }) { Object.assign(this, { api, busca, abre, color, L: [], mias: [], ult: '' }); this.caja = raiz.querySelector('.ini-lla'); }
  /** Las tareas del dueño, que la página de inicio lee cada pocos minutos (pagina.js). */
  deMias(l) { this.mias = l || []; this.revisa(); }
  revisa() {
    const l = this.api.llaman(this.mias).filter(x => this.busca(x.agente)), nombre = x => this.api.agente(x.agente).name;
    const h = JSON.stringify(l.map(x => [x.clave, x.mas, vista(x), nombre(x)])); if (h === this.ult) return; this.ult = h;
    for (const x of this.L) { x.g.llama = 0; x.e.remove(); }
    this.L = l.map(x => {
      const [k, g] = this.busca(x.agente), e = document.createElement('button'), b = document.createElement('b'), s = document.createElement('span'), ya = vista(x);
      e.type = 'button'; e.className = 'lla' + (ya ? ' ya' : ''); e.style.setProperty('--ac', this.color(k)); b.textContent = nombre(x); s.textContent = corta(x);
      e.append(b, s); e.setAttribute('aria-label', `${nombre(x)}: ${larga(x)} Abrir la conversación`); e.onclick = () => this.abre(x.agente); this.caja.append(e);
      g.llama = ya ? 0 : 1; return { ...x, k, g, e };
    });
  }
  de(id) { return this.L.find(x => x.agente === id) || null; }
  /** Se abrió su conversación: ya le hiciste caso. */
  atendida(id) { const x = this.de(id); if (x) { marcarVista(x); this.revisa(); } return x; }
  /** Cada cuadro: el aviso sigue al personaje. De cerca solo los de esa isla; mientras hablas con alguien, ninguno. */
  coloca(S, punto, W, H) {
    for (const x of this.L) {
      const on = !S.hab && (S.sel ? S.sel === x.k && S.m > .72 : S.m < .3 && S.intro > .5), p = on && punto(x.k, x.g, S.sel ? (x.g.jefe ? 1.76 : 1.5) : x.g.jefe ? 1.9 : 1.72), ve = !!p && p.v && p.x > 0 && p.x < W && p.y > 0 && p.y < H;
      if (ve !== x.on) { x.on = ve; x.e.classList.toggle('on', ve); x.e.tabIndex = ve ? 0 : -1; }
      if (x.cer !== !!S.sel) { x.cer = !!S.sel; x.e.classList.toggle('cer', x.cer); }
      if (ve) x.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
}
