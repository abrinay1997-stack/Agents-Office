import test from 'node:test';
import assert from 'node:assert/strict';
import { respuestasLine } from '../agente-core.mjs';

test('la respuesta de una persona llega al agente; lo que no es respuesta, no', () => {
  assert.equal(respuestasLine({ text: 'x' }), '');
  const t = { bloqueadaPor: ['q1', 'q2', 'a1'], comments: [{ by: 'Tú', text: 'Usa el logo nuevo' }] };
  const r = respuestasLine(t, [{ id: 'q1', person: 'Tú', state: 'done', title: 'Para ti: precio', result: 'Hecha por ti.', comments: [{ by: 'ana', text: '1.250' }] },
    { id: 'q2', person: 'Tú', state: 'next', title: 'Para ti: fecha', comments: [{ by: 'Tú', text: 'todavía no' }] }, { id: 'a1', agent: 'gfx', state: 'done', result: 'trabajo de otro agente' }]);
  assert.match(r, /El dueño: Usa el logo nuevo/); assert.match(r, /«Para ti: precio»[\s\S]*ana: 1\.250/); assert.doesNotMatch(r, /Hecha por ti|todavía no|otro agente/);
});
