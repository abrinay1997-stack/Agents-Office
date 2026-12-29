// Agents Office — the build loop (Beta).
//   node check.mjs             build + offline smoke + server smoke (no Claude calls)
//   CHECK_LIVE=1 node check.mjs  … plus one real routed task and one chat turn through Claude
// Every step prints ✓ or ✗ with the reason; the process exits 1 if anything failed. This is the
// loop the Beta was built against: change something, run it, fix what is red, repeat.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { loadConfig, ROOT } from './config.mjs';

const results = [];
const ok = (name, detail = '') => { results.push([true, name, detail]); console.log(`✓ ${name}${detail ? '  — ' + detail : ''}`); };
const bad = (name, detail = '') => { results.push([false, name, detail]); console.log(`✗ ${name}${detail ? '  — ' + detail : ''}`); };
const step = async (name, fn) => { try { const d = await fn(); ok(name, d || ''); return true; } catch (e) { bad(name, e.message); return false; } };
const sh = (cmd, args, opts = {}) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { cwd: ROOT, ...opts }); let out = '', err = '';
  p.stdout?.on('data', d => { out += d; }); p.stderr?.on('data', d => { err += d; });
  p.on('close', c => c === 0 ? resolve(out) : reject(Object.assign(new Error((err || out).trim().split('\n').slice(-3).join(' | ')), { out: out + '\n' + err })));
  p.on('error', reject);
});
const cfg = loadConfig();
const LIVE = process.env.CHECK_LIVE === '1';

/* ---------- 1. build ---------- */
await step('build: braingraph + bundle', async () => {
  const out = await sh('node', ['build.mjs']);
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'command-centre-v2.html'), 'utf8');
  if (html.length < 500000) throw new Error('bundle looks too small: ' + html.length);
  if (!/AGENTS OFFICE/.test(html)) throw new Error('shell missing');
  // Auditoría 1 oct 2026 (INF-09): a budget, so the page does not grow without anyone deciding it (1,9 MB / 603 KB gzip that night)
  const raw = Buffer.byteLength(html), gz = (await import('node:zlib')).gzipSync(html, { level: 9 }).length;
  if (raw > 2.2 * 1024 * 1024 || gz > 700 * 1024) throw new Error(`the page passed its budget: ${(raw / 1048576).toFixed(2)} MB (max 2,2) · ${Math.round(gz / 1024)} KB gzip (max 700) — load the heavy views on demand before adding more`);
  return out.trim().split('\n').pop() + ` · ${Math.round(gz / 1024)} KB gzip`;
});
await step('build: graph has linked notes', async () => {
  const { BRAIN } = await import('./src/braingraph.js?' + Date.now());
  if (!BRAIN.nodes.length || !BRAIN.links.length) throw new Error('empty graph');
  if (!BRAIN.floor || BRAIN.floor.length < Math.min(90, BRAIN.nodes.length)) throw new Error('floor layout missing');
  return `${BRAIN.notes} notes · ${BRAIN.nodes.length} linked · ${BRAIN.links.length} links`;
});

await step('build: the views\' own style (src/css/*.css) reaches the page once each, and shell.html keeps its one marker', async () => { // V4.7
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'command-centre-v2.html'), 'utf8');
  const shell = fs.readFileSync(path.join(ROOT, 'src', 'shell.html'), 'utf8');
  const marks = shell.split('/* <css-vistas> */').length - 1;
  if (marks !== 1) throw new Error(`shell.html must carry exactly one «/* <css-vistas> */» marker at the end of its <style> (it has ${marks}): without it, no view's own CSS reaches the page`);
  if (html.includes('<css-vistas>')) throw new Error('the marker is still in the built page: build.mjs did not replace it');
  const dir = path.join(ROOT, 'src', 'css'), files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.css')) : [];
  // 1 oct 2026 (carga bajo demanda): the stylesheets in CSS_APARTE (build-extra.mjs) travel with dist/estudio-extra.js instead of the page
  const { CSS_APARTE } = await import('./build-extra.mjs'), extra = fs.readFileSync(path.join(ROOT, 'dist', 'estudio-extra.js'), 'utf8');
  const { CSS_TAREAS } = await import('./build-tareas.mjs'), tv = fs.readFileSync(path.join(ROOT, 'dist', 'tareas-vista.js'), 'utf8'); // plan T2 (6 oct 2026): the Tareas view's own bundle
  const { CSS_PIEZA } = await import('./build-pieza.mjs'), pe = fs.readFileSync(path.join(ROOT, 'dist', 'pieza-editor.js'), 'utf8'); // C1 (8 oct 2026): the piece editor's own bundle
  const { CSS_ANUNCIOS } = await import('./build-anuncios.mjs'), av = fs.readFileSync(path.join(ROOT, 'dist', 'anuncios-vista.js'), 'utf8'); // A1 (8 oct 2026): the Anuncios view's own bundle
  const { CSS_INICIO } = await import('./build-inicio.mjs'), iv = fs.readFileSync(path.join(ROOT, 'dist', 'inicio.js'), 'utf8'); // 27 dic 2026: la página de inicio en 3D, también aparte
  const { CSS_MOVIL, CSS_MOVIL_D } = await import('./build-movil.mjs'), mv = fs.readFileSync(path.join(ROOT, 'dist', 'movil.js'), 'utf8'), mvd = fs.readFileSync(path.join(ROOT, 'dist', 'movil-d.js'), 'utf8'); // 25 oct 2026: la versión móvil, también aparte
  for (const f of files) {
    const mark = `/* ---- src/css/${f} ---- */`, n = html.split(mark).length - 1, x = extra.split(mark).length - 1, y = tv.split(mark).length - 1, z = pe.split(mark).length - 1, w = av.split(mark).length - 1, v = mv.split(mark).length - 1 + mvd.split(mark).length - 1 + iv.split(
      mark).length - 1, aparte = CSS_INICIO.includes(f) || CSS_APARTE.includes(f) || CSS_TAREAS.includes(f) || CSS_PIEZA.includes(f) || CSS_ANUNCIOS.includes(f) || CSS_MOVIL.includes(f) || CSS_MOVIL_D.includes(f);
    if (n + x + y + z + w + v !== 1) throw new Error(`src/css/${f} appears ${n} times in the built page, ${x} in dist/estudio-extra.js, ${y} in dist/tareas-vista.js, ${z} in dist/pieza-editor.js, ${w} in dist/anuncios-vista.js and ${v} in dist/movil.js (it must be exactly 1 in all)`);
    if (aparte && n) throw new Error(`src/css/${f} travels in a bundle of its own but reached the page`);
  }
  return `${files.length} stylesheet(s): ${files.map(f => CSS_INICIO.includes(f) ? f + ' (con la página de inicio)' : CSS_APARTE.includes(f) ? f + ' (con el paquete del Estudio)' : CSS_TAREAS.includes(f) ? f + ' (con la vista Tareas)' : CSS_PIEZA.includes(
    f) ? f + ' (con el editor de piezas)' : CSS_ANUNCIOS.includes(f) ? f + ' (con la vista Anuncios)' : CSS_MOVIL.includes(f) || CSS_MOVIL_D.includes(f) ? f + ' (con la versión móvil)' : f).join(', ')}`;
});
await step('build: the Estudio’s heavy part (bank, 3D stage, Lotes) is its own file beside the page, of the same build, and the page does not carry it', async () => { // 1 oct 2026, INF-09
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'command-centre-v2.html'), 'utf8'), file = path.join(ROOT, 'dist', 'estudio-extra.js');
  if (!fs.existsSync(file)) throw new Error('dist/estudio-extra.js is missing: build.mjs must write it beside the page');
  const extra = fs.readFileSync(file, 'utf8');
  if (!/AO_ESTUDIO_EXTRA=\{/.test(extra)) throw new Error('dist/estudio-extra.js does not define window.AO_ESTUDIO_EXTRA');
  if (/AO_ESTUDIO_EXTRA=\{/.test(html)) throw new Error('the page defines window.AO_ESTUDIO_EXTRA itself: the heavy part went back into the page');
  const { versionDelExtra } = await import('./estudio-extra-version.mjs'), v = versionDelExtra(extra);
  if (!v) throw new Error('dist/estudio-extra.js carries no version');
  if (!html.includes(`"${v}"`)) throw new Error(`the page asks for another build of dist/estudio-extra.js (it does not know ${v})`);
  for (const [txt, what] of [['Ver el plan y el costo', 'Lotes (src/studio-lotes.js)'], ['e3d-hrow', 'the 3D stage (src/escena3d.js)']]) {
    if (!extra.includes(txt)) throw new Error(`dist/estudio-extra.js lacks ${what}`);
    if (html.includes(txt)) throw new Error(`the page carries ${what}: it belongs in dist/estudio-extra.js`);
  }
  if (/WebGLRenderer:/.test(extra) || Buffer.byteLength(extra) > 400 * 1024) throw new Error(`dist/estudio-extra.js carries its own three.js (${Math.round(Buffer.byteLength(extra) / 1024)} KB): it must use the page's (window.AO_THREE)`);
  const gz = (await import('node:zlib')).gzipSync(extra, { level: 9 }).length;
  return `dist/estudio-extra.js ${Math.round(Buffer.byteLength(extra) / 1024)} KB · ${Math.round(gz / 1024)} KB gzip · version ${v}`;
});

/* ---------- 1a. V4.4: the unit tests, the secrets check, the agents' safety rules ---------- */
await step('tests: npm test (safety rules, the guard, the secrets check)', async () => {
  // 9 oct 2026: on a failure, say WHICH test (the bare tail of the output did not), so a test that fails only under load can be found
  // 9 oct 2026: 4 archivos a la vez, no uno por núcleo. Muchos tests levantan su propio serve.mjs y, con 7 a la vez en una máquina de 8
  // núcleos, fallaban al azar por pura carga (cada vez uno distinto). Con 4 pasan siempre y tardan lo mismo (~2 min). Igual en package.json.
  const { readdirSync, existsSync } = await import('node:fs');
  // 25 oct 2026: los tests con Chromium (varios navegadores a la vez) se mueren de hambre en un runner de 2 núcleos: van aparte, de uno en uno.
  const todos = ['tests', 'cloudflare/tests'].filter(existsSync).flatMap(d => readdirSync(d).filter(f => f.endsWith('.test.mjs') || f.endsWith('.test.js')).map(f => d + '/' + f));
  const navegador = todos.filter(f => /navegador|-ui\.test/.test(f)), resto = todos.filter(f => !navegador.includes(f));
  const mal = e => { const texto = String(e.out || e.message), malos = [...texto.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map(m => m[1].trim()).slice(0, 6); for (const m of [...texto.matchAll(/^\s*error: ([\s\S]{0,900}?)(?=\n\s*(?:code|stack|expected|actual|operator|name):|\n\s*\.\.\.)/gm)].slice(0, 6)) console.error('  ↳ ' + m[1].replace(/\s*\n\s*/g, ' ⏎ ')); /* el motivo de cada fallo, para leerlo en el CI */ throw new Error('a test failed' + (malos.length ? ': ' + malos.join(' | ') : ' — run npm test to see which: ' + e.message.slice(-300))); };
  // en el CI el paso «Unit tests» ya corrió todo lo demás (AO_TESTS_YA=1): aquí solo las de navegador
  const r1 = process.env.AO_TESTS_YA ? '' : await sh('node', ['--test', '--test-concurrency=4', ...resto]).catch(mal);
  const r2 = await sh('node', ['--test', '--test-concurrency=1', ...navegador]).catch(mal), out = r1 + r2;
  const n = [...out.matchAll(/# pass (\d+)/g)].reduce((a, m) => a + +m[1], 0), f = /# fail (\d+)/.exec(out)?.[1];
  if (f && +f) throw new Error(`${f} test(s) failed — npm test`);
  return `${n} tests pass`;
});
await step('secrets: nothing that looks like a key, a card or an ID card in the repository', async () => {
  await sh('node', ['scripts/install-hooks.mjs']); // the pre-commit check, on this machine too
  const out = await sh('node', ['scripts/secrets-scan.mjs', '--all']).catch(e => { throw new Error(e.message + ' — npm run secrets'); });
  return out.trim();
});
await step('calidad: oxlint (no-undef, no-cycle), tipos de los *-core.mjs con @ts-check y topes del código nuevo', async () => { // Fase 10.1 (plan 29 oct 2026)
  const l = await sh('node', ['node_modules/oxlint/bin/oxlint', '.']).catch(e => { throw new Error('oxlint — npm run lint: ' + e.message); });
  await sh('node', ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json']).catch(e => { throw new Error('tipos — npm run tipos: ' + (e.out || e.message).split('\n').slice(0, 4).join(' | ')); });
  const t = await sh('node', ['scripts/topes-codigo-nuevo.mjs']).catch(e => { throw new Error('topes del código nuevo — npm run topes: ' + (e.out || e.message).trim().split('\n').slice(0, 4).join(' | ')); });
  return (l.match(/Found .*/)?.[0] || 'oxlint limpio') + ' · ' + t.trim().split('\n').pop();
});
await step('costs: the price table is recent (models and prices change often)', async () => {
  const C = await import('./costs.mjs'); const days = Math.floor((Date.now() - Date.parse(C.PRICES_AS_OF)) / 864e5);
  if (days > 90) throw new Error(`la tabla de precios de costs.mjs es del ${C.PRICES_AS_OF} (${days} días): revísala con las páginas oficiales de cada proveedor`);
  return `${C.PRICES.length} modelos · precios al ${C.PRICES_AS_OF} · ${[...new Set(C.PRICES.map(p => p.provider))].join(', ')}`;
});
await step('meta: la versión de Graph fijada sigue viva (publicar, Analíticas, Anuncios y la Bandeja)', async () => { // Fase 0, 8 oct 2026
  const M = await import('./contenido/meta.mjs'), c = M.caducidad();
  if (!c.conocida) throw new Error(`${M.VERSION_GRAPH} no está en la tabla VERSIONES de contenido/meta.mjs: añádela con sus fechas de las páginas de versiones de Meta`);
  const corto = [['Graph API', c.graph], ['Marketing API', c.marketing]].filter(([, d]) => d !== null && d < 90);
  if (corto.length) throw new Error(`${M.VERSION_GRAPH} ${corto.map(([q, d]) => d < 0 ? `ya caducó en la ${q}` : `caduca en ${d} días en la ${q}`).join(' y ')}: sube VERSION_GRAPH en contenido/meta.mjs (revisa el changelog de Meta)`);
  const desde = Math.floor((Date.now() - Date.parse(M.VERSIONES_AL)) / 864e5);
  if (desde > 180) throw new Error(`la tabla de versiones de contenido/meta.mjs es del ${M.VERSIONES_AL} (${desde} días): revísala con las páginas de versiones de Meta`);
  const txt = d => (d === null ? 'sin fecha de fin' : `${d} días`);
  return `${M.VERSION_GRAPH} · Graph ${txt(c.graph)} · Marketing ${txt(c.marketing)} · tabla al ${M.VERSIONES_AL}`;
});
await step('triggers: <brain>/Agents Office/triggers.json is valid', async () => {
  const T = await import('./triggers.mjs'); const { loadRoster } = await import('./roster.mjs');
  const r = T.load(cfg.brainPath, loadRoster().agents); if (r.problems.length) throw new Error(r.problems.join(' | '));
  return r.triggers.length ? `${r.triggers.length} disparador(es): ${r.triggers.map(t => t.id).join(', ')}` : 'ninguno todavía (docs/disparadores.md)';
});
await step('safety: office.config → safety is valid (who may send, sites, caps)', async () => {
  const S = await import('./safety.mjs'); const p = S.problems(cfg.safety || {}); if (p.length) throw new Error(p.join(' | '));
  const n = S.normalize(cfg.safety);
  return `envíos: ${n.writes}${Object.keys(n.departments).length ? ' · ' + Object.entries(n.departments).map(([d, v]) => d + ' ' + v).join(', ') : ''} · Chrome: ${n.browserSites.length ? n.browserSites.length + ' sitios permitidos' : 'cualquier sitio'}${n.browserBlock.length ? ', ' + n.browserBlock.length + ' prohibidos' : ''} · topes ${n.limits.perAgentDay}/agente y ${n.limits.perRecipientDay}/destinatario al día`;
});

/* ---------- 1b. the roster + the connector parser ---------- */
await step('roster: office.agents.json validates', async () => {
  const { loadRoster } = await import('./roster.mjs');
  const r = loadRoster();
  if (r.agents.length !== 30) throw new Error('agents: ' + r.agents.length);
  if (r.problems.length) throw new Error(r.problems.join(' | '));
  return `30 agents · ${r.customised} customised${r.files.length ? ' · ' + r.files.join(' + ') : ''}`;
});
await step('roster: bad edits are refused, not applied', async () => {
  const { validate } = await import('./roster.mjs');
  const r = validate({ agents: [{ id: 'newt', name: 'PODCAST NOTES', department: 'sales', lead: true, colour: 'red' }, { id: 'ghost', name: 'X' }] });
  const n = r.agents.find(a => a.id === 'newt');
  if (n.name !== 'PODCAST NOTES' || n.department !== 'marketing' || n.lead) throw new Error('validation let a fixed field through');
  if (r.problems.length < 4) throw new Error('expected four problems, got ' + r.problems.length);
});
await step('roster: brief is accepted and trimmed', async () => {
  const { validate } = await import('./roster.mjs');
  const r = validate({ agents: [{ id: 'piper', brief: ['Three tiers.', 'Never discount.'] }, { id: 'lexi', brief: 'x'.repeat(2500) }] });
  if (r.agents.find(a => a.id === 'piper').brief !== 'Three tiers.\nNever discount.') throw new Error('list brief not joined');
  if (r.agents.find(a => a.id === 'lexi').brief.length !== 2000 || !r.problems.some(p => /brief is over/.test(p))) throw new Error('long brief not trimmed with a warning');
});
await step('skills: shipped skills load and bind', async () => {
  const { loadSkills } = await import('./skills.mjs'); const { loadRoster } = await import('./roster.mjs');
  const r = loadRoster(); const sk = loadSkills(cfg.brainPath, r.agents);
  if (sk.problems.length) throw new Error(sk.problems.join(' | '));
  const piper = r.agents.find(a => a.id === 'piper'), cmail = r.agents.find(a => a.id === 'cmail'), lexi = r.agents.find(a => a.id === 'lexi');
  if (!sk.names(piper).includes('proposal')) throw new Error('proposal not bound to piper: ' + sk.names(piper));
  if (!sk.names(cmail).includes('client-reply') || sk.names(lexi).includes('client-reply')) throw new Error('department binding wrong');
  if (!sk.names(lexi).includes('house-style')) throw new Error('unbound skill did not reach everyone');
  const txt = sk.promptText(piper); if (!/--- template\.md ---/.test(txt) || !/### proposal/.test(txt)) throw new Error('files beside SKILL.md not inlined');
  const sum = sk.summary();
  return `${sum.count} skills (${sum.shipped} shipped, ${sum.brain} in the brain) · ` + sum.skills.map(x => `${x.name}→${x.everyone ? 'everyone' : [...x.agents, ...x.departments].join('+')}`).join(' ');
});
await step('anuncios: los umbrales del diagnóstico (biblioteca/…/campanas-pagadas/umbrales.json y, si existe, el del dueño en su Cerebro) son válidos', async () => { // A5, 9 oct 2026
  const { cargarUmbrales } = await import('./anuncios/sugerencias.mjs');
  const r = cargarUmbrales({ raiz: ROOT, brainPath: cfg.brainPath });
  const malos = (r.problemas || []).filter(p => !/^del dueño:/.test(p));
  if (!r.archivo || malos.length) throw new Error(malos.join(' | ') || 'no se encontró umbrales.json');
  const delDueno = (r.problemas || []).filter(p => /^del dueño:/.test(p));
  return `${Object.keys(r.umbrales || {}).length} umbrales · ${r.delDueno?.length ? `${r.delDueno.length} del dueño` : 'todos de fábrica'}${delDueno.length ? ` · avisos: ${delDueno.join(' | ')}` : ''}`;
});
await step('biblioteca: las habilidades de la oficina y las del Cerebro cargan, cada una atada a puestos que existen', async () => {
  const { cargarBiblioteca, AREAS } = await import('./biblioteca.mjs'); const { loadRoster } = await import('./roster.mjs'); const { loadSkills } = await import('./skills.mjs');
  const r = loadRoster(), sk = loadSkills(cfg.brainPath, r.agents);
  const b = cargarBiblioteca({ raiz: ROOT, brainPath: cfg.brainPath, agentes: r.agents, deptos: ['emails', 'ops', 'sales', 'marketing', 'delivery', 'fin'], skillsDelDueno: sk.skills.map(x => x.name) });
  if (b.problemas.length) throw new Error(b.problemas.join(' | '));
  const rotas = b.todas.flatMap(h => b.rotas(h).map(x => `${h.id}→${x}`)); if (rotas.length) throw new Error('habilidades relacionadas que no existen: ' + rotas.join(', '));
  const porArea = Object.keys(AREAS).map(k => [k, b.todas.filter(h => h.area === k).length]).filter(x => x[1]);
  const mlead = r.agents.find(a => a.id === 'mlead'); const p = b.promptText(mlead, 'plan de marketing del trimestre');
  if (b.todas.length && !/BIBLIOTECA DE HABILIDADES/.test(p)) throw new Error('el jefe de Marketing no ve su índice');
  return `${b.todas.length} habilidades (${b.todas.filter(h => h.fuente === 'cerebro').length} del Cerebro) · ${porArea.map(([k, n]) => `${AREAS[k]} ${n}`).join(' · ')} · índice del jefe de Marketing: ${p.length} caracteres`;
});
await step('skills: a broken skill is refused, not applied', async () => {
  const { loadSkills } = await import('./skills.mjs'); const { loadRoster } = await import('./roster.mjs');
  const os = await import('node:os'); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-skills-')); const dir = path.join(tmp, 'Agents Office', 'skills');
  fs.mkdirSync(path.join(dir, 'ghost'), { recursive: true }); fs.mkdirSync(path.join(dir, 'nofile')); fs.mkdirSync(path.join(dir, 'proposal'));
  fs.writeFileSync(path.join(dir, 'ghost', 'SKILL.md'), '---\nagents: [nobody]\ncolour: red\n---\n# Ghost\nDo things.');
  fs.writeFileSync(path.join(dir, 'proposal', 'SKILL.md'), '---\ndescription: Our own proposal skill\nagents: [piper]\n---\n# Ours\nThe brain version.');
  fs.writeFileSync(path.join(dir, 'oneliner.md'), '---\ndepartments: [fin]\n---\nMonth-end pack rules.');
  const sk = loadSkills(tmp, loadRoster().agents); fs.rmSync(tmp, { recursive: true, force: true });
  if (sk.skills.some(x => x.name === 'ghost')) throw new Error('a skill with no valid binding was loaded');
  if (!sk.problems.some(p => /nobody/.test(p)) || !sk.problems.some(p => /colour/.test(p)) || !sk.problems.some(p => /nofile/.test(p))) throw new Error('problems not reported: ' + sk.problems.join(' | '));
  const prop = sk.skills.find(x => x.name === 'proposal'); if (!prop || prop.source !== 'brain' || prop.description !== 'Our own proposal skill') throw new Error('the brain skill did not replace the shipped one');
  if (!sk.skills.find(x => x.name === 'oneliner' && x.departments.includes('fin'))) throw new Error('one-file skill not loaded');
  return `${sk.problems.length} problems reported · brain proposal wins`;
});
await step('lessons: a correction is recorded and standing rules come back', async () => {
  const learn = await import('./learn.mjs'); const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-learn-')); const a = { id: 'piper', name: 'PROPOSALS', role: 'x', does: 'y' };
  learn.record(tmp, a, { title: 'Harbourside proposal' }, 'add the booking integration for this one', { standing: false, rule: '' });
  learn.record(tmp, a, { title: 'Harbourside proposal' }, 'too long — proposals are always one page', { standing: true, rule: 'Keep every proposal to one page.' });
  learn.record(tmp, a, { title: 'Marina quote' }, 'never quote a discount', { standing: true, rule: 'Never offer a discount.' });
  const r = learn.read(tmp, 'piper'); const txt = learn.promptText(tmp, a); fs.rmSync(tmp, { recursive: true, force: true });
  if (r.rules.length !== 2 || r.oneOffs.length !== 1) throw new Error(`rules ${r.rules.length} one-offs ${r.oneOffs.length}`);
  if (!/^LESSONS/.test(txt) || !/one page/.test(txt) || /booking integration/.test(txt) || /←/.test(txt)) throw new Error('prompt text wrong: ' + txt);
  if (learn.promptText(tmp, { id: 'nobody' })) throw new Error('no file should mean no block');
  return `${r.rules.length} standing rules · ${r.oneOffs.length} one-off · agent with no file gets nothing`;
});
await step('interview: the lead asks five questions, then writes briefs + a skill into the brain', async () => {
  const onboard = await import('./onboard.mjs'); const { loadRoster } = await import('./roster.mjs'); const { loadSkills } = await import('./skills.mjs'); const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-onboard-')); const brain = path.join(tmp, 'brain'), data = path.join(tmp, 'data'); fs.mkdirSync(brain);
  const agents = loadRoster(brain).agents; const dept = agents.filter(a => a.department === 'sales'); const lead = dept.find(a => a.lead);
  const stub = async () => JSON.stringify({ briefs: [{ id: 'lexi', brief: 'Every deal gets a next step with a date.' }, { id: 'piper', brief: 'Three options, recommend the middle.' }, { id: 'ghost', brief: 'x' }],
    skill: { name: 'Wholesale Quote', description: 'How we quote a wholesale account', agents: ['piper'], body: '# Quoting a wholesale account\nUse this for any quote to a trade customer.\n## Steps\n1. Check the account in 30-Customers.\n## The shape\nFollow template.md.\n## Rules\n- Never discount.', template: '# Quote for {account}\n## Lines\n## Terms' }, try: 'quote Harbour Hardware for 40 units' });
  const ctx = { dept: 'sales', deptName: 'Sales', lead, agents: dept, connected: ['Gmail'], brainPath: brain, dataDir: data, ask: stub, business: 'Test Co' };
  if (await onboard.handle('what are you working on?', ctx) !== null) throw new Error('ordinary chat was captured');
  if (await onboard.handle('configurar el Gmail de ventas', ctx) !== null) throw new Error('"configurar …" in ordinary chat was captured');
  const r0 = await onboard.handle('configurar', ctx); if (!/Pregunta 1 de 5/.test(r0.reply) || !onboard.active(data, 'sales')) throw new Error('did not start: ' + r0.reply.slice(0, 80));
  const r1 = await onboard.handle('We sell to trade accounts.', ctx); if (!/Pregunta 2 de 5/.test(r1.reply)) throw new Error('no second question');
  await onboard.handle('Quoting a wholesale account: check the account, price from the ladder, send.', ctx); await onboard.handle('saltar', ctx); await onboard.handle('never discount', ctx);
  const r5 = await onboard.handle('Gmail and our bookkeeper', ctx);
  if (onboard.active(data, 'sales')) throw new Error('interview still active after the last answer');
  if (!r5.wrote || r5.wrote.briefs.length !== 2 || !r5.wrote.skill || r5.wrote.skill.name !== 'wholesale-quote') throw new Error('write-up wrong: ' + JSON.stringify(r5.wrote));
  if (!r5.wrote.problems.some(p => /ghost/.test(p))) throw new Error('an agent outside the department was accepted');
  const merged = loadRoster(brain); if (merged.agents.find(a => a.id === 'piper').brief !== 'Three options, recommend the middle.' || merged.problems.length) throw new Error('brief not merged into the brain roster: ' + merged.problems);
  const sk = loadSkills(brain, merged.agents); const w = sk.skills.find(x => x.name === 'wholesale-quote');
  if (!w || w.source !== 'brain' || !w.agents.includes('piper') || !w.files.some(f => f.name === 'template.md') || sk.problems.length) throw new Error('skill not loadable: ' + sk.problems);
  if (!onboard.isSetUp(merged.agents, sk, 'sales') || onboard.isSetUp(merged.agents, sk, 'fin')) throw new Error('setUp flag wrong');
  const c = await onboard.handle('set up', ctx); await onboard.handle('cancel', ctx); if (onboard.active(data, 'sales')) throw new Error('cancel did not clear');
  await onboard.handle('entrevístame', ctx); await onboard.handle('Cancelar.', ctx); if (onboard.active(data, 'sales')) throw new Error('cancelar did not clear');
  fs.rmSync(tmp, { recursive: true, force: true });
  return `5 questions · 2 briefs merged · skill wholesale-quote→piper with template · sales set up, fin not · cancel clears`;
});
await step('connectors: claude mcp list parses', async () => {
  const m = await import('./mcp.mjs');
  const l = m.parseList('Checking MCP server health…\n\nclaude.ai Gmail: https://gmailmcp.googleapis.com/mcp/v1 - ✔ Connected\nclaude.ai Meta Ads: https://mcp.facebook.com/ads - ! Needs authentication\nplaywright: npx -y @playwright/mcp@latest - ✔ Connected');
  if (l.length !== 3) throw new Error('parsed ' + l.length);
  if (l[0].id !== 'claude_ai_Gmail' || l[0].key !== 'gmail' || l[0].status !== 'connected') throw new Error('gmail: ' + JSON.stringify(l[0]));
  if (l[1].status !== 'needs-auth' || l[1].key !== 'meta') throw new Error('meta: ' + JSON.stringify(l[1]));
  if (l[2].depts.length !== 2) throw new Error('playwright depts: ' + l[2].depts);
  // auditoría MCP (1 oct 2026): a plugin's server is named and wired by its own name; an empty plugin slot is not a failure; an unknown server reaches no desk
  const p = m.parseList('plugin:small-business:gmail: https://gmailmcp.googleapis.com/mcp/v1 (HTTP) - ✔ Connected\nplugin:sales:gmail:  (HTTP) - - Not configured\nplugin:bio-research:pubmed: https://pubmed.mcp.claude.com/mcp (HTTP) - ✔ Connected');
  if (p[0].name !== 'Gmail' || p[0].key !== 'gmail' || p[0].depts.length !== 5) throw new Error('plugin gmail: ' + JSON.stringify(p[0]));
  if (p[1].status !== 'not-configured') throw new Error('not configured → ' + p[1].status);
  if (p[2].depts.length) throw new Error('an unknown server went to ' + p[2].depts);
  const S = await import('./safety.mjs');
  if (S.kindOf('mcp__plugin_small-business_shopify__graphql_mutation') !== 'write' || S.kindOf('mcp__x__send_draft') !== 'write' || S.kindOf('mcp__x__frobnicate') !== 'write') throw new Error('the guard reads a send as a read');
  return 'claude.ai + plugin names · «Not configured» apart · unknown → no desk · in doubt, a send';
});

/* ---------- 1c. routines (V3.5) ---------- */
await step('routines: plain words become a schedule', async () => {
  const w = await import('./src/when.js');
  const cases = [
    ['every weekday at 8am, triage the inbox and tell me what needs me', 'cada día hábil a las 08:00', 'triage the inbox and tell me what needs me'],
    ['Every Monday 9am, list the overdue invoices and draft the reminders', 'lunes a las 09:00', 'list the overdue invoices and draft the reminders'],
    ["match today's bank lines to invoices, daily at 5:30pm", 'todos los días a las 17:30', "match today's bank lines to invoices"],
    ['every hour between 9am and 5pm on weekdays, qualify new leads', 'cada hora de 09:00 a 17:00 · días hábiles', 'qualify new leads'],
    ['chase quiet deals every tuesday and thursday at 10', 'mar, jue a las 10:00', 'chase quiet deals'],
    ['on fridays at 4pm this week\'s cash position', 'viernes a las 16:00', "this week's cash position"],
    ['every 2 minutes say hello', 'cada 2 min', 'say hello'],
    ['every weekend at noon, check the queue', 'fines de semana a las 12:00', 'check the queue'],
  ];
  for (const [text, desc, task] of cases) {
    const r = w.parseWhen(text); if (!r) throw new Error('no schedule found in: ' + text);
    if (w.describe(r.when) !== desc) throw new Error(`"${text}" → ${w.describe(r.when)}, expected ${desc}`);
    if (r.text !== task) throw new Error(`"${text}" → task "${r.text}", expected "${task}"`);
    if (!w.valid(r.when) || !(w.nextRun(r.when) > Date.now())) throw new Error('no next run for ' + desc);
  }
  if (w.parseWhen('reply to a client asking when their September report will arrive within 24 hours')) throw new Error('a plain task was read as a routine');
  const t = w.parseWhen('every weekday, triage the inbox'); if (!t || !t.needsTime) throw new Error('missing time not asked back');
  const g = w.parseWhen('every morning triage the inbox'); if (!g || g.when.at !== '08:00' || !g.guessed) throw new Error('"morning" not taken as 08:00 with a flag');
  const d = w.parseWhen('weekly at 3pm list renewals'); if (!d || !d.needsDay) throw new Error('weekly with no day not asked back');
  const now = new Date('2026-09-09T17:05:00').getTime(); // a Wednesday
  const nx = w.nextRun({ kind: 'weekly', days: [1], at: '09:00' }, now); if (new Date(nx).getDay() !== 1 || new Date(nx).getHours() !== 9) throw new Error('Monday 09:00 not next');
  if (w.untilText(now + 120000, now) !== 'en 2 min' || w.untilText(w.fromPicker('fri', '16:00') && nx, now) !== 'lun 09:00') throw new Error('countdown text');
  return `${cases.length} phrasings · asks back for a missing time or day · "morning" → 08:00 flagged`;
});
await step('routines: every department can have them (marketing too), bad ones named', async () => {
  const rt = await import('./routines.mjs'); const { loadRoster } = await import('./roster.mjs'); const agents = loadRoster().agents;
  const mk = rt.validate({ id: 'x', dept: 'marketing', agent: 'iggy', text: 'post the reel', when: { kind: 'daily', at: '09:00' } }, agents);
  if (mk.problems.length) throw new Error('a marketing routine was refused: ' + mk.problems);
  const nowhere = rt.validate({ id: 'y', dept: 'brain', agent: 'iggy', text: 'x', when: { kind: 'daily', at: '09:00' } }, agents);
  if (!nowhere.problems.length) throw new Error('a routine for no department was accepted');
  const wrong = rt.validate({ dept: 'fin', agent: 'ghost', text: 'x', when: { kind: 'weekly', days: [] } }, agents);
  if (!wrong.problems.some(p => /no agent/.test(p)) || !wrong.problems.some(p => /not complete/.test(p))) throw new Error('unknown agent / incomplete schedule not named: ' + wrong.problems);
  const cross = rt.validate({ dept: 'fin', agent: 'lexi', text: 'x', when: { kind: 'daily', at: '09:00' } }, agents);
  if (!cross.problems.some(p => /is in Sales, not Accounting/.test(p))) throw new Error('cross-department agent not named: ' + cross.problems);
  const good = rt.validate({ dept: 'emails', agent: 'elead', text: 'Triage the overnight inbox', when: { kind: 'weekdays', at: '08:00' } }, agents);
  if (good.problems.length || good.routine.id !== 'triage-the-overnight-inbox' || good.routine.needsOk !== true) throw new Error('a good routine did not validate: ' + JSON.stringify(good));
  const dup = rt.validate({ id: 'triage-the-overnight-inbox', dept: 'emails', agent: 'elead', text: 'x', when: { kind: 'daily', at: '09:00' } }, agents, [good.routine]);
  if (!dup.problems.some(p => /share this id/.test(p))) throw new Error('duplicate id not named');
  if (rt.guessNeedsOk('list the overdue invoices') || !rt.guessNeedsOk('send the reminders') || !rt.guessNeedsOk('draft replies to unanswered client emails')) throw new Error('needs-OK guess');
  return 'marketing accepted · no department refused · unknown agent, wrong department, incomplete schedule, duplicate id all named · needsOk defaults on';
});
await step('routines: due fires once, a missed run catches up marked LATE, then the clock moves on', async () => {
  const rt = await import('./routines.mjs'); const { loadRoster } = await import('./roster.mjs'); const os = await import('node:os');
  const agents = loadRoster().agents; const brain = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-routines-')); const data = path.join(brain, 'data');
  rt.save(brain, [{ id: 'a', dept: 'emails', agent: 'elead', title: 'A', text: 'triage', when: { kind: 'weekdays', at: '08:00' } }, { id: 'p', dept: 'sales', agent: 'piper', title: 'P', text: 'chase', when: { kind: 'daily', at: '10:00' }, paused: true, needsOk: false }]);
  const l = rt.load(brain, agents); if (l.problems.length || l.routines.length !== 2) throw new Error('load: ' + l.problems);
  const st = rt.loadState(data); const now = Date.now();
  const { list } = rt.withState(l.routines, st, now); if (!(st.a.nextAt > now) || list.find(r => r.id === 'p').nextAt !== null) throw new Error('nextAt not set / paused not null');
  if (rt.due(l.routines, st, now).length) throw new Error('fired before its time');
  st.a.nextAt = now - 2 * 3600 * 1000; st.p.nextAt = now - 3600 * 1000; // the office was off for two hours
  const d = rt.due(l.routines, st, now); if (d.length !== 1 || d[0].routine.id !== 'a' || !d[0].late) throw new Error('catch-up wrong: ' + JSON.stringify(d.map(x => [x.routine.id, x.late])));
  rt.advance(st, l.routines[0], now, 't1', true); rt.saveState(data, st);
  if (!(st.a.nextAt > now) || st.a.runs !== 1 || !st.a.lastLate) throw new Error('advance did not move the clock on');
  if (rt.due(l.routines, st, now).length) throw new Error('fired twice');
  const s2 = rt.loadState(data); if (s2.a.lastTaskId !== 't1') throw new Error('state not saved');
  const soon = { kind: 'minutes', every: 2 }; st.a.nextAt = now - 30 * 1000; const d2 = rt.due(l.routines, st, now); if (d2.length !== 1 || d2[0].late) throw new Error('a run 30 s past its minute is not late');
  const m = rt.matchRoutine(list, 'emails', 'the triage one'); if (!m || m.id !== 'a') throw new Error('match by words');
  fs.rmSync(brain, { recursive: true, force: true });
  return 'due once · 2 h late → one catch-up marked LATE · paused never fires · state persists · words match a routine';
});

/* ---------- 1d. models + the usage gauge (V3.6) ---------- */
await step('models: three names + five effort levels, one precedence, the right CLI flags', async () => {
  const m = await import('./src/models.js');
  if (JSON.stringify(m.MODEL_KEYS) !== '["sonnet","opus","fable"]' || m.DEFAULT_MODEL !== 'sonnet') throw new Error('keys/default');
  if (m.normModel('Opus') !== 'opus' || m.normModel('claude-sonnet-5') !== 'sonnet' || m.normModel('haiku') !== null || m.normModel('') !== null) throw new Error('normModel');
  const p = (o) => m.modelFor(o); 
  if (p({}).model !== 'sonnet' || p({}).from !== 'office') throw new Error('empty → office sonnet');
  if (p({ office: 'opus' }).model !== 'opus' || p({ agent: 'fable', office: 'opus' }).from !== 'agent' || p({ routine: 'opus', agent: 'fable' }).model !== 'opus' || p({ task: 'sonnet', routine: 'opus', agent: 'fable', office: 'opus' }).from !== 'task') throw new Error('precedence');
  if (p({ task: 'haiku', office: 'opus' }).model !== 'opus') throw new Error('an unknown task model must fall through');
  if (m.modelArgs('sonnet').join(' ') !== '--model sonnet' || m.modelArgs('opus').join(' ') !== '--model opus --effort high' || m.modelArgs('fable').join(' ') !== '--model fable' || m.modelArgs('nonsense').join(' ') !== '--model sonnet') throw new Error('args: ' + m.modelArgs('opus').join(' '));
  // V3.6.1 effort: five CLI levels, AUTO = the model's own, same precedence then the model
  if (m.normEffort('Extra high') !== 'xhigh' || m.normEffort('auto') !== null || m.normEffort('turbo') !== null || m.normEffort('MAX') !== 'max') throw new Error('normEffort');
  const e = (o) => m.effortFor(o);
  if (e({ model: 'opus' }).effort !== 'high' || e({ model: 'opus' }).from !== 'model' || e({ model: 'sonnet' }).effort !== null) throw new Error('effort falls through to the model');
  if (e({ office: 'low', model: 'opus' }).effort !== 'low' || e({ agent: 'max', office: 'low' }).from !== 'agent' || e({ routine: 'medium', agent: 'max' }).effort !== 'medium' || e({ task: 'xhigh', routine: 'medium', agent: 'max', office: 'low' }).from !== 'task') throw new Error('effort precedence');
  if (m.modelArgs('sonnet', 'max').join(' ') !== '--model sonnet --effort max' || m.modelArgs('opus', 'low').join(' ') !== '--model opus --effort low' || m.modelArgs('opus', 'nonsense').join(' ') !== '--model opus --effort high') throw new Error('effort args');
  const { validate } = await import('./roster.mjs');
  const r = validate({ agents: [{ id: 'invo', model: 'OPUS', effort: 'High' }, { id: 'lexi', model: 'haiku', effort: 'turbo' }] });
  if (r.agents.find(a => a.id === 'invo').model !== 'opus' || r.agents.find(a => a.id === 'lexi').model !== '' || !r.problems.some(x => /sonnet, opus or fable/.test(x))) throw new Error('roster model field');
  if (r.agents.find(a => a.id === 'invo').effort !== 'high' || r.agents.find(a => a.id === 'lexi').effort !== '' || !r.problems.some(x => /low, medium, high, xhigh or max/.test(x))) throw new Error('roster effort field');
  const rt = await import('./routines.mjs'); const { loadRoster } = await import('./roster.mjs');
  const v = rt.validate({ dept: 'fin', agent: 'invo', text: 'x', when: { kind: 'daily', at: '09:00' }, model: 'Fable', effort: 'xhigh' }, loadRoster().agents); if (v.problems.length || v.routine.model !== 'fable' || v.routine.effort !== 'xhigh') throw new Error('routine model/effort field');
  return 'sonnet · opus (effort high) · fable · task > routine > agent > office · roster and routines refuse anything else';
});
await step('usage: the gauge parses Claude\'s answer and the office\'s own count sits underneath', async () => {
  const u = await import('./usage.mjs');
  const sample = { five_hour: { utilization: 29, resets_at: '2026-09-09T08:20:00.322898+00:00' }, seven_day: { utilization: 39.6, resets_at: '2026-09-12T03:00:00.322921+00:00' } };
  const p = u.parseUsage(sample); if (!p || p.session.percent !== 29 || p.week.percent !== 40 || !p.session.resetsAt || new Date(p.week.resetsAt).getUTCDay() !== 6) throw new Error('parse: ' + JSON.stringify(p));
  if (u.parseUsage({ nothing: true }) !== null || u.parseUsage(null) !== null) throw new Error('unknown shape must be null');
  const now = Date.now(); let st = {};
  st = u.record(st, { input_tokens: 10, output_tokens: 40, cache_creation_input_tokens: 9000, cache_read_input_tokens: 5000 }, now);
  st = u.record(st, { input_tokens: 5, output_tokens: 5 }, now + 1000);
  const f = u.fallback(st, now + 2000); if (f.source !== 'office' || f.window.tokens !== 14060 || f.window.runs !== 2 || f.window.resetsAt !== st.startedAt + u.WINDOW) throw new Error('count: ' + JSON.stringify(f));
  const later = u.fallback(st, now + u.WINDOW + 1); if (later.window.tokens !== 0 || later.window.runs !== 0 || later.window.startedAt !== null) throw new Error('window did not reset');
  const tok = u.readToken(); // read into memory only — never printed
  return `parses percent + reset · unknown shape → null · 2 runs = 14,060 tokens · window resets after 5 h · login token on this machine: ${tok ? 'found' : 'none'}`;
});

/* ---------- 1e. Agent Teams + Claude in Chrome (V3.2 (16 Sep)) ---------- */
await step('teams: the sentence says team, the plan is checked against the seats, notes are parsed', async () => {
  const t = await import('./teams.mjs');
  for (const ok of ['as a team, write three hooks', 'get the team on this', 'spawn three teammates to plan the launch', 'split it across the desks']) if (!t.intent(ok)) throw new Error('not a team: ' + ok);
  for (const no of ['write three hooks', 'draft the team offsite email', 'reply to the client']) if (t.intent(no)) throw new Error('wrongly a team: ' + no);
  if (t.askedSize('spawn three teammates') !== 3 || t.askedSize('as a team') !== null) throw new Error('askedSize');
  const seats = [{ id: 'mlead', lead: true }, { id: 'ada' }, { id: 'newt' }, { id: 'gfx' }], lead = seats[0];
  const plan = t.parsePlan('```json\n{"pieces":[{"agent":"ada","title":"A","text":"a"},{"agent":"ada","title":"dup","text":"x"},{"agent":"ghost","title":"g","text":"x"},{"agent":"newt","title":"N","text":"n"},{"agent":"gfx","title":"G","text":"g"},{"agent":"mlead","title":"M","text":"m"}],"why":"split"}\n```', { seats, lead, max: 3 });
  if (plan.solo || plan.pieces.map(p => p.agent).join() !== 'ada,newt,gfx') throw new Error('plan: ' + JSON.stringify(plan));
  const solo = t.parsePlan('not json at all', { seats, lead, max: 3, fallback: { title: 'T', text: 'x' } });
  if (!solo.solo || solo.pieces[0].agent !== 'mlead') throw new Error('no fallback to the lead');
  const one = t.parsePlan('{"pieces":[{"agent":"ada","title":"A","text":"a"}]}', { seats, lead, max: 3, fallback: { title: 'T', text: 'x' } });
  if (!one.solo || one.pieces[0].agent !== 'ada') throw new Error('a one-piece plan should be solo on that desk');
  if (!/never one piece/.test(t.planPrompt({ business: 'x', deptName: 'y', lead: { name: 'L' }, seats: [], text: 't', max: 3 }).user)) throw new Error('the plan prompt must insist on a split');
  const m = t.parseMessages('Heading\nbody\n@newt: use the June figure\n@lead: two hooks clash\n@nobody: ignored', ['ada', 'newt', 'gfx', 'mlead']);
  if (m.messages.length !== 2 || m.messages[0].to !== 'newt' || m.messages[1].to !== 'lead' || !/@nobody/.test(m.body) || /@newt/.test(m.body)) throw new Error('messages: ' + JSON.stringify(m));
  const sec = t.teamSection({ me: { id: 'ada' }, lead, pieces: plan.pieces, nameOf: id => id.toUpperCase() });
  if (!/Your piece: A/.test(sec) || !/NEWT: N/.test(sec) || !/@lead|@newt/.test(sec)) throw new Error('team section: ' + sec.slice(0, 200));
  const st = t.settings({ teams: { max: 99 } }); if (st.max !== 6 || !st.enabled) throw new Error('settings clamp: ' + JSON.stringify(st));
  if (t.settings({ teams: { enabled: false } }).enabled) throw new Error('enabled false ignored');
  const extra = t.noteExtra({ pieces: [{ agent: 'ada', title: 'A', result: 'r' }], messages: [{ from: 'ada', to: 'lead', text: 'x' }] }, id => id.toUpperCase());
  if (!/## Team/.test(extra) || !/ADA → lead: x/.test(extra) || !/### ADA — A\nr/.test(extra)) throw new Error('note extra: ' + extra);
  return 'intent · askedSize · plan (dedupe, unknown seats, cap, one desk → solo, none → the lead) · notes · section · settings · note';
});
await step('teams: a team routine is kept and moved to the department lead', async () => {
  const { validate } = await import('./routines.mjs'); const { loadRoster } = await import('./roster.mjs');
  const agents = loadRoster().agents;
  const v = validate({ id: 'wk', dept: 'sales', agent: 'piper', title: 'x', text: 'x', when: { kind: 'weekly', days: [1], at: '09:00' }, team: true }, agents);
  if (v.problems.length) throw new Error(v.problems.join(' | '));
  if (v.routine.team !== true || v.routine.agent !== 'lexi') throw new Error('agent ' + v.routine.agent + ' team ' + v.routine.team);
  const w = validate({ id: 'wk2', dept: 'sales', agent: 'piper', title: 'x', text: 'x', when: { kind: 'weekly', days: [1], at: '09:00' } }, agents);
  if (w.routine.team !== undefined || w.routine.agent !== 'piper') throw new Error('a plain routine changed');
  return 'team:true → lexi (the Sales lead) · plain routine untouched';
});
await step('browser: tools.browser puts --chrome and the Chrome server in the agents\' hands; off means --no-chrome', async () => {
  const m = await import('./mcp.mjs');
  if (m.toolId('claude-in-chrome') !== 'claude-in-chrome' || m.toolId('claude.ai Gmail') !== 'claude_ai_Gmail') throw new Error('toolId');
  m.configure({ mcp: {}, tools: { browser: true } });
  if (m.cliArgs().join() !== '--chrome') throw new Error('cliArgs on: ' + m.cliArgs());
  m.fromInit({ mcp_servers: [{ name: 'claude-in-chrome', status: 'connected' }], tools: ['mcp__claude-in-chrome__navigate', 'mcp__claude-in-chrome__read_page'] });
  const s = m.list().find(x => x.id === 'claude-in-chrome'); if (!s || s.key !== 'chrome' || s.name !== 'Chrome' || s.status !== 'connected' || s.tools.length !== 2) throw new Error('chrome server: ' + JSON.stringify(s));
  if (!m.allowedTools().includes('mcp__claude-in-chrome')) throw new Error('not in allowedTools: ' + m.allowedTools());
  if (!/Chrome browser/.test(m.promptText([])) || !/CAPTCHA/.test(m.promptText([]))) throw new Error('prompt does not explain the browser');
  if (m.keyOf('mcp__claude-in-chrome__navigate') !== 'chrome' || m.namesOf(['mcp__claude-in-chrome__find'])[0] !== 'Chrome') throw new Error('keyOf/namesOf');
  if (m.summary().browser?.on !== true || typeof m.summary().browser.installed !== 'boolean') throw new Error('summary.browser');
  m.configure({ mcp: { deny: ['Chrome'] }, tools: { browser: true } });
  if (m.allowedTools().includes('mcp__claude-in-chrome')) throw new Error('deny did not keep Chrome out of the agents\' hands');
  m.configure({ mcp: {}, tools: { browser: false } });
  if (m.cliArgs().join() !== '--no-chrome') throw new Error('cliArgs off: ' + m.cliArgs());
  m.configure(cfg); // back to the office's own config
  const { ICONOS } = await import('./src/iconos-registro.mjs'); if (ICONOS.chrome?.nombre !== 'Chrome' || !ICONOS.chrome.capas?.[0]?.d) throw new Error('no Chrome icon in src/iconos-registro.mjs'); // Fase 5: ya no hay teselas WebP
  const b = m.browserState();
  return `--chrome · mcp__claude-in-chrome allowed · deny works · --no-chrome when off · icon in the registry · this machine: ${b.installed ? 'extension paired' + (b.device ? ' (' + b.device + ')' : '') : 'extension NOT paired'}`;
});
await step('calendar: a routine can start on a date, and projects forward day by day', async () => { // V3.2.1
  const w = await import('./src/when.js');
  const now = new Date('2026-09-16T10:00:00').getTime();
  const later = w.nextRun({ kind: 'weekdays', at: '08:00', start: '2026-09-28' }, now); if (new Date(later).toDateString() !== 'Mon Sep 28 2026') throw new Error('start ignored: ' + new Date(later));
  const earlier = w.nextRun({ kind: 'weekdays', at: '08:00', start: '2026-09-01' }, now); if (new Date(earlier).toDateString() !== 'Thu Sep 17 2026') throw new Error('a past start changed the next run: ' + new Date(earlier));
  const occ = w.occurrences({ kind: 'weekly', days: [1], at: '09:00', start: '2026-09-28' }, now, now + 30 * 864e5).map(t => new Date(t).getDate()); if (occ.join() !== '28,5,12') throw new Error('occurrences: ' + occ);
  if (!/desde el 5 Ene/.test(w.describe({ kind: 'daily', at: '08:00', start: '2099-01-05' })) || /desde/.test(w.describe({ kind: 'daily', at: '08:00', start: '2020-01-05' }))) throw new Error('describe start');
  if (w.valid({ kind: 'daily', at: '08:00', start: 'next week' })) throw new Error('a bad start date passed');
  const pk = w.fromPicker('mon', '09:30', '2026-10-05'); if (pk.start !== '2026-10-05' || pk.days[0] !== 1) throw new Error('picker start: ' + JSON.stringify(pk));
  const { validate } = await import('./routines.mjs'); const { loadRoster } = await import('./roster.mjs');
  const v = validate({ id: 'oct', dept: 'emails', agent: 'elead', title: 'x', text: 'x', when: { kind: 'weekdays', at: '08:00', start: '2026-10-05' } }, loadRoster().agents); if (v.problems.length || v.routine.when.start !== '2026-10-05') throw new Error('routine start lost: ' + v.problems.join(' | '));
  return 'start date honoured · past start ignored · 3 Mondays projected · described "from 5 Jan" · picker + routines carry start';
});
await step('config: browser and teams default on, max 4', async () => {
  const c = loadConfig(); if (c.tools.browser !== true || c.teams.enabled !== true || c.teams.max !== 4) throw new Error(JSON.stringify({ tools: c.tools, teams: c.teams }));
});

/* ---------- 2. offline smoke (Playwright) ---------- */
let chromium = null;
try { ({ chromium } = await import('playwright')); } catch { try { ({ chromium } = await import('playwright-core')); } catch {} }
if (!chromium) bad('smoke: playwright', 'not installed — npm i -D playwright-core (uses your Chrome)');
else {
  let browser = null;
  try {
    try { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }); }
    catch { browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }); }
    const page = await browser.newPage({ viewport: { width: 1512, height: 900 } });
    // 30 oct 2026: el smoke de la demo dependía del día real. El último viernes de un mes de 5 filas (30 oct) la rejilla del mes solo
    // enseña las ejecuciones FUTURAS de las rutinas (desde «ahora») y quedaban 2 en vez de ≥ 3; ese paso fallaba sin cerrar el
    // calendario y arrastraba a los tres siguientes (teclas 1/2/B ignoradas). Se fija el punto de partida de `Date` en la página
    // (miércoles 14 oct 2026, mediodía, hora local de la máquina) y el tiempo sigue corriendo a su ritmo: solo se desplaza el reloj,
    // los temporizadores y las esperas no cambian (page.clock.install falsea también los temporizadores y volvía frágiles otros pasos).
    const partida = new Date(2026, 9, 14, 12, 0, 0).getTime() - Date.now();
    await page.addInitScript(desfase => { const D = Date; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + desfase); } static now() { return D.now() + desfase; } }; }, partida);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    // la letra y los iconos (/web/) salen del servidor: en la demo suelta se usa la letra del sistema, y no es un error
    const sinServidor = m => /file:\/\/\/web\//.test(m.text() + ' ' + (m.location()?.url || ''));
    page.on('console', m => { if (m.type() === 'error' && !sinServidor(m)) errors.push(m.text().slice(0, 120)); });
    await page.goto('file://' + path.join(ROOT, 'dist', 'command-centre-v2.html') + '?s=check'); await page.waitForTimeout(3000);
    await step('smoke: loads without page errors', async () => { if (errors.length) throw new Error(errors[0]); });
    await step('smoke: 30 agents at their desks', async () => { const n = await page.evaluate(() => Object.keys(window.CC.R).length); if (n !== 30) throw new Error('agents: ' + n); return n + ' agents'; });
    await step('smoke: six department cards + the Brain and Dimitri at the centre', async () => {
      const t = await page.evaluate(() => [...document.querySelectorAll('.badge .b-name, .brainTag .bt-t')].map(e => e.textContent.trim()));
      for (const k of ['CORREOS', 'VENTAS', 'MARKETING', 'OPERACIONES', 'FINANZAS', 'ENTREGAS', 'EL CEREBRO', 'DIMITRI']) if (!t.some(x => x.startsWith(k))) throw new Error('missing card ' + k);
    });
    await step('smoke: task panel has rows and counts', async () => {
      const n = await page.evaluate(() => document.querySelectorAll('.tp-row').length); if (n < 10) throw new Error('rows: ' + n);
      const chips = await page.evaluate(() => document.querySelectorAll('.tp-chip').length); if (chips !== 6) throw new Error('chips: ' + chips);
      return n + ' rows';
    });
    await step('smoke: command bar adds a task in demo mode', async () => {
      await page.click('.tp-dd'); await page.click('.tp-menu button[data-k="marketing"]');
      await page.fill('.tp-in', 'cut a 15 second teaser from the demo reel'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
      const hint = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Agregado/.test(hint)) throw new Error('hint: ' + hint);
      await page.waitForFunction(() => [...document.querySelectorAll('.tp-row .tp-t')].some(e => /teaser/i.test(e.textContent)), null, { timeout: 4000 }).catch(() => {}); // the panel draws on a later frame; headless frames are slow
      const row = await page.evaluate(() => [...document.querySelectorAll('.tp-row .tp-t')].some(e => /teaser/i.test(e.textContent))); if (!row) throw new Error('row not in the feed');
      return hint.trim().slice(0, 60);
    });
    await step('smoke: TEAM in the bar → the lead + piece cards on the desks (demo)', async () => { // V3.2 (16 Sep)
      await page.waitForTimeout(2800); // the previous step's hint timer (2.6 s) would wipe our "Added" line mid-read
      await page.click('.tp-dd'); await page.click('.tp-menu button[data-k="sales"]');
      await page.fill('.tp-in', 'as a team, plan the spring outreach push');
      await page.evaluate(() => document.querySelector('.tp-in').dispatchEvent(new Event('input', { bubbles: true })));
      const pre = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Equipo · LÍDER DE VENTAS/.test(pre)) throw new Error('hint before Add: ' + pre);
      await page.keyboard.press('Enter');
      // 29 dic 2026: el aviso se borra solo a los 2,6 s. Se lee en cuanto sale; leerlo tras esperar las tarjetas (hasta 5 s) lo encontraba vacío en una máquina lenta.
      const hint = await page.waitForFunction(() => { const h = document.querySelector('.tp-hint').textContent; return /Agregado/.test(h) && h; }, null, { timeout: 5000, polling: 50 }).then(h => h.jsonValue(), () => '');
      await page.waitForFunction(() => document.querySelectorAll('.tp-row.piece').length >= 2 && [...document.querySelectorAll('.tp-row .tp-t')].some(e => /⚑ As a team, plan the spring/.test(e.textContent)), null, { timeout: 5000 }).catch(() => {}); // the lead's card and its pieces land over a few frames
      if (!/Agregado — LÍDER DE VENTAS lo tiene con/.test(hint)) throw new Error('hint: ' + hint);
      const n = await page.evaluate(() => ({ lead: [...document.querySelectorAll('.tp-row .tp-t')].filter(e => /⚑ As a team, plan the spring/.test(e.textContent)).length, pieces: document.querySelectorAll('.tp-row.piece').length, chip: [...document.querySelectorAll('.tp-team-chip')].map(e => e.textContent) }));
      if (n.lead !== 1 || n.pieces < 2 || !n.chip.some(c => /^TEAM [34]$/.test(c)) || !n.chip.includes('PIECE')) throw new Error(JSON.stringify(n) + ' DEBUG ' + JSON.stringify(await page.evaluate(() => ({ rows: [...document.querySelectorAll('.tp-row .tp-t')].slice(0, 6).map(e => e.textContent), filter: document.querySelector('.tp-chip.on')?.textContent, q: document.querySelector('.tp-search')?.value, drawer: !document.getElementById('tdDrawer').hidden, tasks: window.CC.tasks.tasks.filter(t => /spring/.test(t.title)).map(t => t.title + '|' + t.state + '|' + t.dept) }))));
      await page.fill('.tp-in', 'draft the renewal email'); await page.evaluate(() => document.querySelector('.tp-in').dispatchEvent(new Event('input', { bubbles: true })));
      const plain = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (/Equipo ·/.test(plain)) throw new Error('a plain sentence still reads as a team: ' + plain);
      await page.click('.tp-team'); const on = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Equipo · LÍDER DE VENTAS/.test(on)) throw new Error('the TEAM toggle did not take: ' + on);
      await page.click('.tp-team'); await page.fill('.tp-in', '');
      return `${hint.trim().slice(0, 70)} · ${n.pieces} piece cards · chips ${[...new Set(n.chip)].join(' ')}`;
    });
    await step('smoke: a routine typed in the bar lands in SCHEDULED (demo)', async () => {
      // 9 oct 2026: on a slow CI runner the bar's menu took longer than the 5 s of a bare click (PR #22): wait for it to be there, with room
      await page.waitForSelector('.tp-dd', { state: 'visible', timeout: 20000 }); await page.click('.tp-dd', { timeout: 15000 });
      await page.waitForSelector('.tp-menu button[data-k="emails"]', { state: 'visible', timeout: 15000 }); await page.click('.tp-menu button[data-k="emails"]', { timeout: 15000 });
      await page.fill('.tp-in', 'every weekday at 8am, triage the inbox and tell me what needs me');
      await page.evaluate(() => document.querySelector('.tp-in').dispatchEvent(new Event('input', { bubbles: true })));
      await page.waitForFunction(() => /Rutina/.test(document.querySelector('.tp-hint').textContent), null, { timeout: 5000 }).catch(() => {});
      const pre = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Rutina/.test(pre) || !/cada día hábil a las 08:00/.test(pre)) throw new Error('hint before Add: ' + pre);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => /Rutina programada|No se pudo/.test(document.querySelector('.tp-hint').textContent), null, { timeout: 5000 }).catch(() => {});
      const hint = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Rutina programada/.test(hint)) throw new Error('hint: ' + hint);
      await page.waitForTimeout(400);
      const n = await page.evaluate(() => window.CC.routines().length); if (n !== 1) throw new Error('routines: ' + n);
      const kept = await page.evaluate(() => document.querySelector('.tp-chip.on')?.dataset.f); if (kept === 'sched') throw new Error('the panel jumped to SCHEDULED on its own (audit 46)');
      await page.waitForTimeout(5500); // 7 oct 2026: the demo used to wipe this hint after 5 s; on a slow CI runner the click came too late (run #82). It must stay
      await page.click('.tp-hint .tp-lnk[data-f="sched"]', { timeout: 20000 }); await page.waitForTimeout(300); // «Ver en PROGRAMADAS» in the hint (27 oct 2026: 20 s — con la CPU ocupada Playwright tardaba más de 5 s en dar el botón por «estable» mientras la escena 3D se dibuja; la pista no desaparece, comprobado)
      const row = await page.evaluate(() => [...document.querySelectorAll('.tp-row.sched .tp-t')].some(e => /triage the inbox/i.test(e.textContent))); if (!row) throw new Error('no SCHEDULED row');
      const strip = await page.evaluate(() => { const e = document.querySelector('.tp-next'); return e.hidden ? '' : e.textContent; }); if (!/PRÓXIMA/.test(strip) || !/triage/i.test(strip)) throw new Error('next-up strip: ' + strip);
      await page.keyboard.press('b'); await page.waitForTimeout(600);
      const col = await page.evaluate(() => [...document.querySelectorAll('#board .lh')].map(e => e.textContent)); if (col[1] !== 'PROGRAMADAS') throw new Error('board columns: ' + col.join(','));
      const card = await page.evaluate(() => document.querySelectorAll('#board .tk.sched').length); if (!card) throw new Error('no SCHEDULED card on the board');
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.evaluate(() => window.CC.tasks.rtAct(window.CC.routines()[0].id, 'run')); await page.waitForTimeout(500);
      const fired = await page.evaluate(() => window.CC.tasks.tasks.some(t => t.routine && /triage the inbox/i.test(t.title))); if (!fired) throw new Error('RUN NOW did not make a task');
      await page.click('.tp-dd'); await page.click('.tp-menu button[data-k="marketing"]');
      await page.fill('.tp-in', 'every day at 9am post the reel'); await page.keyboard.press('Enter'); await page.waitForFunction(() => /Rutina programada/.test(document.querySelector('.tp-hint').textContent), null, { timeout: 4000 }).catch(() => {}); // a slow machine took longer than the fixed 400 ms once: wait for the hint, fail with what it says if it never comes
      const mk = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Rutina programada/.test(mk)) throw new Error('a marketing routine was not set: ' + mk);
      const two = await page.evaluate(() => window.CC.routines().length); if (two !== 2) throw new Error('routines: ' + two);
      const opts = await page.evaluate(() => [...document.querySelectorAll('.tp-model option')].map(o => o.value).join(',') + '|' + document.querySelector('.tp-model').value); if (opts !== 'sonnet,opus,fable|sonnet') throw new Error('model menu: ' + opts);
      const eff = await page.evaluate(() => [...document.querySelectorAll('.tp-effort option')].map(o => o.value).join(',') + '|' + document.querySelector('.tp-effort').value); if (eff !== ',low,medium,high,xhigh,max|') throw new Error('effort menu: ' + eff);
      // V3.7: the box grows with the text, and the big editor mirrors it both ways
      await page.fill('.tp-in', 'line one\nline two\nline three'); await page.evaluate(() => document.querySelector('.tp-in').dispatchEvent(new Event('input', { bubbles: true }))); await page.waitForTimeout(200);
      const grown = await page.evaluate(() => document.querySelector('.tp-in').offsetHeight); if (grown < 50) throw new Error('box did not grow: ' + grown + 'px');
      await page.click('.tp-big-btn'); await page.waitForTimeout(300);
      const bigOn = await page.evaluate(() => document.getElementById('tpBig').classList.contains('on') && document.querySelector('.tb-in').value === document.querySelector('.tp-in').value && document.querySelector('.tb-dept').textContent === 'MARKETING'); if (!bigOn) throw new Error('big editor did not open with the text');
      await page.type('.tb-in', ' and more'); await page.waitForTimeout(200);
      const back = await page.evaluate(() => document.querySelector('.tp-in').value.endsWith(' and more') && /LÍDER DE MARKETING|Va a|va a|Probablemente/.test(document.querySelector('.tb-hint').textContent)); if (!back) throw new Error('big editor did not mirror back');
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      const bigOff = await page.evaluate(() => !document.getElementById('tpBig').classList.contains('on')); if (!bigOff) throw new Error('Esc did not close the big editor');
      await page.fill('.tp-in', ''); await page.evaluate(() => document.querySelector('.tp-in').dispatchEvent(new Event('input', { bubbles: true }))); await page.evaluate(() => document.querySelector('.tp-in').blur()); await page.click('.tp-chip[data-f="all"]'); // hand the keys back, feed back to All
      const rest = await page.evaluate(() => document.querySelector('.tp-in').offsetHeight); if (rest > 34) throw new Error('box did not shrink back: ' + rest + 'px');
      return 'hint says the schedule · SCHEDULED row + next-up strip + board column · RUN NOW fires · marketing routine set · box grows + big editor mirrors';
    });
    await step('smoke: the CALENDAR button and P open the calendar — routines on their days, a task scheduled for a date, a routine from a date (demo)', async () => { // V3.2.1
      await page.click('#topCal'); await page.waitForTimeout(500); // the top-bar button opens it…
      if (!await page.$eval('#calOv', e => e.classList.contains('on'))) throw new Error('the CALENDAR button did not open the calendar');
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.keyboard.press('p'); await page.waitForTimeout(600); // …and so does P
      if (!await page.$eval('#calOv', e => e.classList.contains('on'))) throw new Error('P did not open the calendar');
      const cells = await page.$$eval('.cv-day', e => e.length); if (cells !== 35 && cells !== 42) throw new Error('month cells: ' + cells);
      if (!await page.$('.cv-day.today')) throw new Error('no today cell');
      const rt = await page.$$eval('.cv-ev.routine', e => e.length); if (rt < 3) throw new Error('routine occurrences on the grid: ' + rt);
      const rail = await page.$eval('#cvRtN', e => +e.textContent); if (rail < 1) throw new Error('rail empty');
      // a task for a day next week (the second day after today on the grid)
      const days = await page.$$eval('.cv-day', els => els.map(e => e.dataset.day)); const ti = days.indexOf(await page.$eval('.cv-day.today', e => e.dataset.day));
      const target = days[Math.min(days.length - 1, ti + 2)];
      await page.hover(`.cv-day[data-day="${target}"]`); await page.click(`.cv-day[data-day="${target}"] .cv-add`); await page.waitForTimeout(300);
      await page.selectOption('.cv-dept', 'sales'); await page.fill('.cv-text', 'Call the three warm leads from the expo'); await page.click('.cv-go'); await page.waitForTimeout(500);
      const sched = await page.$$eval('.cv-ev.sched', e => e.map(x => x.closest('.cv-day').dataset.day)); if (sched.length !== 1 || sched[0] !== target) throw new Error('scheduled card: ' + JSON.stringify(sched));
      const panel = await page.evaluate(() => window.CC.tasks.tasks.filter(t => t.state === 'scheduled').length); if (panel !== 1) throw new Error('panel has ' + panel + ' scheduled');
      // a routine from that date: REPEAT on, emails (routines are Emails/Accounting/Sales)
      await page.hover(`.cv-day[data-day="${target}"]`); await page.click(`.cv-day[data-day="${target}"] .cv-add`); await page.waitForTimeout(300);
      await page.selectOption('.cv-dept', 'emails'); await page.fill('.cv-text', 'Send the weekly client update'); await page.click('.cv-rep'); await page.waitForTimeout(200);
      const hint = await page.$eval('.cv-hint', e => e.textContent); if (!/Rutina ·/.test(hint) || !/primera ejecución/.test(hint)) throw new Error('routine hint: ' + hint);
      await page.click('.cv-go'); await page.waitForTimeout(500);
      const r = await page.evaluate(() => window.CC.tasks.routines.find(x => /weekly client update/i.test(x.title))); if (!r || r.when.start !== target) throw new Error('routine start: ' + JSON.stringify(r && r.when));
      const before = await page.$$eval('.cv-ev.routine', (els, t) => els.filter(x => x.title.startsWith('Send the weekly client update') && x.closest('.cv-day').dataset.day < t).length, target); if (before) throw new Error('the routine shows before its start date');
      // marketing can have routines too (24 Sep 2026)
      await page.hover(`.cv-day[data-day="${target}"]`); await page.click(`.cv-day[data-day="${target}"] .cv-add`); await page.waitForTimeout(200);
      await page.selectOption('.cv-dept', 'marketing'); await page.click('.cv-rep'); await page.waitForTimeout(150);
      const mkh = await page.$eval('.cv-hint', e => e.textContent); const dis = await page.$eval('.cv-go', e => e.disabled); if (!/Rutina ·/.test(mkh) || dis) throw new Error('marketing routine not offered: ' + mkh);
      await page.keyboard.press('Escape'); await page.waitForTimeout(150); if (!await page.$eval('#cvPop', e => e.hidden)) throw new Error('Esc did not close the popover');
      await page.click('.cv-seg button[data-v="week"]'); await page.waitForTimeout(300); const wk = await page.$$eval('.cv-tg-d', e => e.length), slots = await page.$$eval('.cv-slot', e => e.length); if (wk !== 7 || slots !== 7 * 24) throw new Error('week time grid: ' + wk + ' days, ' + slots + ' slots');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.$eval('#calOv', e => e.classList.contains('on'))) throw new Error('Esc did not close the calendar');
      return `${cells} cells · ${rt} routine runs on the grid · rail ${rail} · task scheduled for ${target} · routine starts ${target} (none before) · marketing offered · week view 7`;
    });
    await step('smoke: department focus opens the chat rail', async () => {
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('1'); await page.waitForFunction(() => /agentOpen/.test(document.getElementById('rail').className) && /open/.test(document.getElementById('rail').className) && document.querySelector('#topconn').classList.contains('focus'), null, { timeout: 8000 }).catch(() => {});
      const cls = await page.evaluate(() => document.getElementById('rail').className); if (!/agentOpen/.test(cls) || !/open/.test(cls)) throw new Error('rail: ' + cls);
      const strip = await page.evaluate(() => document.querySelector('#topconn').className); if (!/focus/.test(strip)) throw new Error('top strip not centred');
      await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    });
    await step('smoke: V4 — the wheel scrolls panels and zooms only the office; the dock never moves; ✕ closes a department', async () => {
      const cancelled = sel => page.evaluate(q => { const el = document.querySelector(q); return el ? !el.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })) : null; }, sel);
      if (await cancelled('.tp-rows') !== false) throw new Error('the wheel over the task list was taken by the 3D view');
      if (await cancelled('#scene') !== true) throw new Error('the wheel over the office did not zoom');
      const x0 = await page.evaluate(() => { document.body.classList.add('connFold'); dispatchEvent(new Event('resize')); return Math.round(document.getElementById('topdock').getBoundingClientRect().left); });
      const x1 = await page.evaluate(() => { document.body.classList.remove('connFold'); dispatchEvent(new Event('resize')); return Math.round(document.getElementById('topdock').getBoundingClientRect().left); });
      if (Math.abs(x0 - x1) > 1) throw new Error(`the dock moved when the connectors opened: ${x0} → ${x1}`);
      if (await page.evaluate(() => !!document.getElementById('clock') || !!document.getElementById('topSub'))) throw new Error('the clock / the Subgerente button are still in the bar');
      const until = (fn, what) => page.waitForFunction(fn, null, { timeout: 6000 }).catch(() => { throw new Error(what); });
      await page.keyboard.press('2'); await until(() => document.querySelector('#railHeader .rh-x') && /open/.test(document.getElementById('rail').className), 'the department did not open');
      await page.waitForTimeout(600); await page.click('#railHeader .rh-x');
      await until(() => !document.body.classList.contains('railLeft') && !/open/.test(document.getElementById('rail').className), '✕ did not close the department');
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('s'); await until(() => !document.getElementById('subOv').hidden, 'S did not open Dimitri');
      const name = await page.evaluate(() => document.querySelector('#subOv .sb-name').textContent); if (name !== 'DIMITRI') throw new Error('Dimitri named ' + name);
      await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('g'); await page.waitForTimeout(300); // a window is open: G must not open the Brain behind it
      if (await page.evaluate(() => document.body.classList.contains('brainOpen'))) throw new Error('G opened the Brain behind Dimitri');
      await page.keyboard.press('Escape'); await until(() => document.getElementById('subOv').hidden, 'Esc did not close Dimitri');
      return `wheel ok · dock fixed at ${x0}px · ✕ closes · S opens Dimitri · keys stay out · Esc closes it`;
    });
    await step('smoke: B opens and closes the company board', async () => {
      await page.evaluate(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('b'); await page.waitForFunction(() => window.CC.tasks.isOpen(), null, { timeout: 5000 }).catch(() => {});
      if (!(await page.evaluate(() => window.CC.tasks.isOpen()))) throw new Error('board did not open');
      await page.keyboard.press('Escape'); await page.waitForTimeout(500);
      if (await page.evaluate(() => window.CC.tasks.isOpen())) throw new Error('board did not close');
    });
    await step('smoke: G opens the Brain graph with notes', async () => {
      await page.keyboard.press('g'); await page.waitForTimeout(700);
      if (!(await page.evaluate(() => window.CC.brain.isOpen()))) throw new Error('graph did not open');
      const n = await page.evaluate(() => window.CC.brain.nodes.length); if (n < 10) throw new Error('nodes: ' + n);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      if (await page.evaluate(() => window.CC.brain.isOpen())) throw new Error('graph did not close');
      return n + ' notes';
    });
    await step('smoke: V4.6 — the Brain in 3D: a click on a neuron opens its card, the card hides and comes back, Esc closes the card before the Brain', async () => {
      const until = (fn, what, ms = 8000) => page.waitForFunction(fn, null, { timeout: ms }).catch(() => { throw new Error(what); });
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('g'); await until(() => document.body.classList.contains('brainOpen') && document.querySelector('#bvStage canvas'), 'G did not open the 3D Brain');
      await until(() => document.querySelectorAll('.bv3-lab:not([hidden])').length > 0, 'no names on the neurons');
      const dot = await page.evaluate(() => { const b = document.querySelector('.bv3-lab:not([hidden])'), r = b.getBoundingClientRect(); return { x: r.left - 9, y: r.top + 9, name: b.textContent }; }); // the name sits 9 px right of and above its neuron
      await page.mouse.click(dot.x, dot.y);
      await until(() => !document.getElementById('bvPane').hidden, `a click on the neuron of «${dot.name}» did not open its card`);
      const opened = await page.evaluate(() => document.querySelector('#bvPane h3')?.textContent);
      await page.click('.bv-pfold'); await until(() => document.getElementById('bvPane').hidden && !document.getElementById('bvTab').hidden, 'the card did not hide to its tab');
      await page.click('#bvTab'); await until(() => !document.getElementById('bvPane').hidden, 'the tab did not bring the card back');
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('Escape'); await until(() => document.getElementById('bvPane').hidden && document.body.classList.contains('brainOpen'), 'Esc closed the Brain instead of the card');
      await page.keyboard.press('Escape'); await until(() => !document.body.classList.contains('brainOpen'), 'the second Esc did not close the Brain');
      return `neuron «${dot.name}» → card «${opened}» · hides to a tab and back · Esc: card, then Brain`;
    });
    await step('smoke: approval flow reaches the panel', async () => {
      await page.evaluate(() => { const all = document.querySelector('.tp-chip[data-f="all"]'); if (all) all.click(); }); // an earlier step leaves the panel on SCHEDULED
      await page.evaluate(() => window.CC.requestApproval('ada'));
      await page.waitForFunction(() => document.querySelectorAll('.tp-row.waiting').length > 0, null, { timeout: 4000 }).catch(() => {}); // the panel renders on the next frame; headless WebGL frames can be slow
      const w = await page.evaluate(() => document.querySelectorAll('.tp-row.waiting').length); if (!w) throw new Error('no waiting row (ada: ' + (await page.evaluate(() => window.CC.R.ada.state)) + ')');
    });
    await step('smoke: V4.1 — Limpiar listas archives with DESHACER, ARCHIVADAS brings one back, the list says when it is cut', async () => {
      const click = (sel) => page.click(sel, { timeout: 5000 }).catch(e => { throw new Error(`click ${sel}: ${e.message.split('\n')[0]}`); });
      // Auditoría 1 oct 2026 (INF-11): this step failed now and then — it counts cards while the demo keeps finishing and pruning
      // work. The demo's theatre is frozen for the step (the board still renders), and every wait is for the state it expects.
      await page.evaluate(() => window.CC.tasks.pauseSim(true));
      try {
      await page.evaluate(() => { const s = document.querySelector('.tp-search'); s.value = ''; s.dispatchEvent(new Event('input')); document.querySelector('.tp-chip[data-f="all"]').click(); });
      const cut = await page.evaluate(() => { const shown = document.querySelectorAll('.tp-row').length, m = document.querySelector('.tp-more'); return { shown, more: m ? m.textContent : '' }; });
      if (cut.shown >= 60 && !/Se ven 60 de/.test(cut.more)) throw new Error('60 rows and no «show more»: ' + cut.more);
      await click('.tp-chip[data-f="done"]');
      const n0 = await page.evaluate(() => document.querySelectorAll('.tp-row.done').length); if (!n0) return 'no finished tasks yet (skipped)';
      await click('.tp-clear'); await page.waitForFunction(() => !document.querySelector('.tp-toast').hidden, null, { timeout: 4000 });
      const arch = await page.evaluate(() => +(document.querySelector('.tp-chip[data-f="archived"] b')?.textContent || 0)); // the demo keeps finishing (and pruning) work, so the count is checked against the toast, not the rows seen before
      const said = await page.evaluate(() => +(document.querySelector('.tp-toast').textContent.match(/\d+/) || [0])[0]); if (!arch || arch !== said) throw new Error(`archived ${arch}, the toast says ${said} (rows before: ${n0})`);
      await click('.tp-undo'); await page.waitForFunction(() => !document.querySelector('.tp-chip[data-f="archived"]'), null, { timeout: 4000 }).catch(() => { throw new Error('DESHACER: the ARCHIVADAS chip was still there after 4 s'); });
      const left = await page.evaluate(() => document.querySelector('.tp-chip[data-f="archived"]')?.textContent || ''); if (left) throw new Error('DESHACER left ' + left);
      await click('.tp-clear'); await page.waitForFunction(() => document.querySelector('.tp-chip[data-f="archived"]'), null, { timeout: 4000 });
      const archN = () => page.evaluate(() => +(document.querySelector('.tp-chip[data-f="archived"] b')?.textContent || 0));
      await click('.tp-chip[data-f="archived"]'); const a1 = await archN(); if (!await page.evaluate(() => document.querySelectorAll('.tp-row.archived').length)) throw new Error('ARCHIVADAS shows no rows');
      await click('.tp-row.archived button[data-act="unarchive"]');
      await page.waitForFunction(want => +(document.querySelector('.tp-chip[data-f="archived"] b')?.textContent || 0) === want, a1 - 1, { timeout: 4000 }).catch(() => {});
      const a2 = await archN(); if (a2 !== a1 - 1) throw new Error(`unarchive: ${a1} → ${a2}`);
      await page.evaluate(() => document.querySelector('.tp-chip[data-f="all"]').click());
      return `${n0} archived · DESHACER brings them back · ARCHIVADAS ${a1} → ${a2}${cut.more ? ' · ' + cut.more : ''}`;
      } finally { await page.evaluate(() => window.CC.tasks.pauseSim(false)).catch(() => {}); }
    });
    await step('smoke: V4.1 — Tab stays inside an open view and its top bar, the closed board is inert, ? opens the shortcuts in Ajustes', async () => {
      await page.keyboard.press('e'); await page.waitForFunction(() => document.body.classList.contains('studioOpen'), null, { timeout: 4000 });
      if (await page.evaluate(() => document.getElementById('topbar').inert)) throw new Error('the top bar went inert under the Estudio (V4.5: a view keeps it)');
      let out = 0, bar = 0; for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const w = await page.evaluate(() => document.getElementById('studioOv').contains(document.activeElement) ? 'v' : document.getElementById('topbar').contains(document.activeElement) ? 'b' : ''); if (!w) out++; if (w === 'b') bar++; }
      for (let i = 0; i < 3 && await page.evaluate(() => document.body.classList.contains('studioOpen')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); } // Esc closes an open menu first, then the Estudio
      if (out) throw new Error(`Tab left the Estudio and its top bar ${out} times`);
      if (!bar) throw new Error('Tab never reached the top bar over the Estudio');
      if (!await page.evaluate(() => document.getElementById('board').inert)) throw new Error('the closed board is reachable with Tab');
      const at = await page.evaluate(() => { const a = document.activeElement; return a ? a.tagName + '.' + a.className : ''; });
      await page.keyboard.press('Shift+Slash'); await page.waitForTimeout(300);
      const sheet = await page.evaluate(() => !document.getElementById('setOv').hidden && document.querySelectorAll('#setOv .sg-keys .ks-row').length); if (!sheet) throw new Error('? did not open the shortcuts in Ajustes (focus on ' + at + ')');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      if (await page.evaluate(() => [...document.body.children].some(c => c.inert && c.id === 'tpanel'))) throw new Error('the panel stayed inert after the windows closed');
      return `40 Tabs inside the Estudio and its bar (${bar} on the bar) · board inert when closed · ${sheet} shortcuts in Ajustes`;
    });
    await step('smoke: V4.5 — one view at a time under a top bar that stays; the brand goes home; the theme starts light and lives in Ajustes', async () => {
      const until = (fn, what) => page.waitForFunction(fn, null, { timeout: 5000 }).catch(() => { throw new Error(what); });
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      if (await page.evaluate(() => document.body.classList.contains('dark'))) throw new Error('the office opened dark: the default is light');
      await page.keyboard.press('e'); await until(() => document.body.classList.contains('studioOpen'), 'E did not open the Estudio');
      await page.click('#topCal'); await until(() => document.body.classList.contains('calOpen') && !document.body.classList.contains('studioOpen'), 'the calendar button did nothing over the Estudio');
      const top = await page.evaluate(() => [Math.round(document.getElementById('calOv').getBoundingClientRect().top), document.elementFromPoint(innerWidth - 60, 26)?.closest('#topbar') ? 1 : 0]);
      if (top[0] < 52 || !top[1]) throw new Error('the calendar covers the top bar: ' + top);
      await page.click('#topBrain'); await until(() => document.body.classList.contains('brainOpen') && !document.body.classList.contains('calOpen'), 'the Brain button did not switch from the calendar');
      if (await page.evaluate(() => document.getElementById('topBrain').getAttribute('aria-pressed')) !== 'true') throw new Error('the button of the open view is not pressed');
      await page.keyboard.press('p'); await until(() => document.body.classList.contains('calOpen') && !document.body.classList.contains('brainOpen'), 'P did not switch from the Brain to the calendar');
      await page.evaluate(() => window.CC.view.zoom = 2.6); // zoomed in behind the calendar: the brand must also bring back the whole office
      await page.click('#topbar .brand'); await until(() => !document.body.classList.contains('calOpen') && !document.body.classList.contains('brainOpen') && !document.body.classList.contains('studioOpen'), 'the brand did not go back to the office');
      await page.waitForFunction(() => window.CC.view.zoom < 1.2, null, { timeout: 8000 }).catch(() => { throw new Error('the brand closed the view but did not fly back to the overview'); });
      await page.keyboard.press(','); await until(() => !document.getElementById('setOv').hidden, ', did not open Ajustes');
      await page.click('#sgt-apariencia'); await page.click('.sg-th:has(input[value="dark"])'); await until(() => document.body.classList.contains('dark'), 'Oscuro did not darken the office');
      await page.click('.sg-th:has(input[value="light"])'); await until(() => !document.body.classList.contains('dark'), 'Claro did not bring the light back');
      const saved = await page.evaluate(() => localStorage.getItem('ao.theme'));
      await page.keyboard.press('Escape'); await until(() => document.getElementById('setOv').hidden, 'Esc did not close Ajustes');
      return `Estudio → calendario → Cerebro → calendario → oficina · bar always there · theme Oscuro/Claro applied, saved «${saved}»`;
    });
    await step('smoke: V4.5 — Dimitri brings the centre closer and the Brain and Dimitri grow with it', async () => {
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.CC.zoomOut(); }); await page.waitForTimeout(900);
      const w0 = await page.evaluate(() => document.querySelector('.brainTag').getBoundingClientRect().width);
      await page.click('.brainTag .bt-dim'); await page.waitForFunction(() => !document.getElementById('subOv').hidden, null, { timeout: 4000 });
      await page.waitForFunction(() => window.CC.view.zoom > 2.9, null, { timeout: 10000 }).catch(() => {}); await page.waitForTimeout(400); // software WebGL: the first frames after a theme change are slow
      const r = await page.evaluate(() => { const t = document.querySelector('.brainTag').getBoundingClientRect(), s = document.getElementById('subOv').getBoundingClientRect(); return { w: t.width, left: t.left, chat: s.right, zoom: window.CC.view.zoom }; });
      if (r.zoom < 2) throw new Error('the centre did not come closer: zoom ' + r.zoom.toFixed(2));
      if (!(r.w > w0 * 1.05)) throw new Error(`the Brain and Dimitri did not grow: ${Math.round(w0)} → ${Math.round(r.w)} px`);
      if (r.left < r.chat - 1) throw new Error(`the centre sits under Dimitri's chat: tag at ${Math.round(r.left)}, chat ends at ${Math.round(r.chat)}`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.evaluate(() => window.CC.zoomOut()); await page.waitForTimeout(700);
      return `${Math.round(w0)} → ${Math.round(r.w)} px at zoom ${r.zoom.toFixed(1)} · clear of Dimitri's chat`;
    });
    await step('smoke: V4.1 — on a phone the whole office fits above the task sheet, with one-line department cards', async () => {
      const ph = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      try {
        await ph.goto('file://' + path.join(ROOT, 'dist', 'command-centre-v2.html') + '?s=check', { timeout: 90000 }); await ph.waitForTimeout(3000); // a second 3D page beside the first takes ~30 s on a slow machine (software WebGL)
        const measure = () => ph.evaluate(() => { const b = [...document.querySelectorAll('.badge:not(.brainTag)')].map(e => e.getBoundingClientRect()); return { at: b.map(x => Math.round(x.left) + ',' + Math.round(x.right) + ',' + Math.round(x.bottom)).join(' '), compact: document.body.classList.contains('cardsCompact'), inside: b.every(x => x.left >= 0 && x.right <= innerWidth + 1 && x.bottom <= innerHeight * 0.56), n: b.length, overflow: document.documentElement.scrollWidth > innerWidth }; });
        let r = await measure(); for (let t = 0; t < 6 && !r.inside; t++) { await ph.waitForTimeout(500); r = await measure(); } // the overview's fit animates: a slow machine gets up to 3 s more
        if (!r.compact) throw new Error('cards not compact on a phone');
        if (!r.inside) throw new Error('a department card sits off screen or under the task sheet (' + r.at + ')');
        if (r.overflow) throw new Error('the page scrolls sideways on a phone');
        return `${r.n} one-line cards, all above the sheet · no sideways scroll`;
      } finally { await ph.close(); }
    });
    await step('smoke: V4.7 — K opens Contenido: a piece opens, saves and is approved; Programación says the demo sends nothing; the calendar shows the pieces as a layer; Esc closes the piece first', async () => {
      const until = (fn, what) => page.waitForFunction(fn, null, { timeout: 6000 }).catch(() => { throw new Error(what); });
      for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('k'); await until(() => document.body.classList.contains('ctOpen'), 'K did not open Contenido');
      if (await page.evaluate(() => document.getElementById('topContenido').getAttribute('aria-pressed')) !== 'true') throw new Error('the dock button of the open view is not pressed');
      if (await page.evaluate(() => document.getElementById('topbar').inert)) throw new Error('the top bar went inert under Contenido (a view keeps it)');
      await page.click('#ctOv .ct-views [data-v="agenda"]').catch(() => {}); await page.click('#ctOv .ct-views [data-v="month"]'); await page.waitForTimeout(300);
      const n = await page.locator('#ctGrid .cv-ev.pz').count(); if (n < 3) throw new Error(`the demo pieces are not on the calendar (${n})`);
      await page.locator('#ctGrid .cv-ev', { hasText: 'Kit de limpieza' }).first().click(); await until(() => !document.querySelector('.ct-panel').hidden, 'a click on a piece did not open its panel');
      await page.fill('.pz-ta[data-f="texto"]', 'a'.repeat(2300)); await page.waitForTimeout(250);
      if (!await page.evaluate(() => /máximo es 2200/.test(document.querySelector('.pz-review').textContent))) throw new Error('the review did not name the Instagram limit');
      await page.fill('.pz-ta[data-f="texto"]', 'Por la compra de tus lentes, elige tu regalo.'); await page.waitForTimeout(1200);
      await until(() => /Guardado/.test(document.querySelector('.pz-state').textContent), 'the piece did not save itself');
      await page.click('.pz-go[data-a="approve"]'); await until(() => /APROBADA/.test(document.querySelector('.pz-chip').textContent), 'Aprobar did not approve a piece that can go out');
      await page.fill('.pz-ta[data-f="texto"]', 'Otro texto.');
      await until(() => /A REVISAR/.test(document.querySelector('.pz-chip').textContent), 'changing what goes out did not take the approval away'); // INF-11: waits for the state, not 1,2 s (it failed now and then)
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      if (!await page.evaluate(() => document.querySelector('.ct-panel').hidden && document.body.classList.contains('ctOpen'))) throw new Error('Esc did not close the piece first and leave Contenido open');
      await page.click('#ctOv .ct-mode [data-m="prog"]'); await page.waitForTimeout(300);
      if (!await page.evaluate(() => /Demo:.*aquí no sale nada/.test(document.querySelector('.ct-banner').textContent) && document.querySelector('#ctOv .cv-wrap').offsetParent === null)) throw new Error('Programación must say the demo sends nothing and hide the calendar');
      await page.keyboard.press('Escape'); await until(() => !document.body.classList.contains('ctOpen'), 'Esc did not close Contenido');
      await page.keyboard.press('p'); await until(() => document.body.classList.contains('calOpen'), 'P did not open the calendar'); await page.waitForTimeout(400);
      await page.click('#cvChips [data-tog="content"]'); await page.waitForTimeout(500);
      const layer = await page.locator('#cvGrid .cv-ev.content').count(); if (layer < 1) throw new Error('the calendar layer shows no content pieces');
      await page.locator('#cvGrid .cv-ev.content').first().click(); await until(() => document.body.classList.contains('ctOpen') && !document.body.classList.contains('calOpen'), 'a piece on the calendar did not open in Contenido');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.evaluate(() => { try { localStorage.removeItem('ao.cal.ct'); } catch {} });
      return `${n} pieces on the month · saved · approved · un-approved by a change · Programación honest · ${layer} on the tasks calendar`;
    });
    await step('smoke: V4.7 — on a phone the dock folds Analíticas, Negocio and Ajustes (with the office light) into «⋯», and a piece opens as a full sheet', async () => {
      const ph = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      try {
        await ph.goto('file://' + path.join(ROOT, 'dist', 'command-centre-v2.html') + '?s=check', { timeout: 90000 }); await ph.waitForTimeout(3000);
        const vis = id => ph.evaluate(i => { const e = document.getElementById(i); return !!e && e.getBoundingClientRect().width > 0; }, id);
        if (!await vis('topMore') || await vis('topAnaliticas') || await vis('topBrain') || await vis('topBiz') || await vis('topSettings') || await vis('topAnuncios')) throw new Error('the dock did not fold into «⋯» on a phone');
        if (!await vis('topDimitri')) throw new Error('Dimitri is not in the dock on a phone (A11-04)');
        // El aviso «⚠ N» aparece según el momento de la demo (en CI, más tarde que aquí) y ensancha el dock: se fuerza para que el paso no dependa del reloj, y se mide a los anchos de teléfono de verdad.
        await ph.evaluate(() => { const a = document.getElementById('topAppr'); a.style.display = ''; a.querySelector('span').textContent = '12'; });
        for (const w of [390, 360, 320]) {
          await ph.setViewportSize({ width: w, height: 844 }); await ph.waitForTimeout(150);
          const m = await ph.evaluate(() => { const bs = [...document.querySelectorAll('#topdock button')].filter(b => b.getBoundingClientRect().width > 0); return { over: bs.some(b => b.getBoundingClientRect().right > innerWidth - 4), brand: document.querySelector('#topbar .brand').getBoundingClientRect().width }; });
          if (m.over) throw new Error(`a dock button sits off screen on a phone (${w} px, with the approvals pill on)`);
          if (m.brand < 40) throw new Error(`the brand is squeezed to ${Math.round(m.brand)} px at ${w} px`);
        }
        await ph.setViewportSize({ width: 390, height: 844 }); await ph.evaluate(() => { document.getElementById('topAppr').style.display = 'none'; });
        await ph.click('#topMore'); await ph.waitForFunction(() => !document.getElementById('topMoreMenu').hidden, null, { timeout: 3000 });
        await ph.keyboard.press('End'); await ph.keyboard.press('Enter'); await ph.waitForFunction(() => !document.getElementById('setOv').hidden, null, { timeout: 4000 }).catch(() => { throw new Error('the «⋯» menu did not open Ajustes'); });
        await ph.keyboard.press('Escape'); await ph.waitForFunction(() => document.getElementById('setOv').hidden, null, { timeout: 3000 });
        if (await ph.evaluate(() => document.activeElement && document.activeElement.id) !== 'topMore') throw new Error('focus did not come back to «⋯»');
        await ph.click('#topContenido'); await ph.waitForFunction(() => document.body.classList.contains('ctOpen'), null, { timeout: 4000 });
        await ph.locator('#ctGrid .cv-ev.pz').first().click();
        // el editor llega en su propio paquete y entra con una animación: se mide cuando ya es el diálogo y está quieto
        await ph.waitForFunction(() => { const p = document.querySelector('.ct-panel'); return !p.hidden && p.getAttribute('role') === 'dialog' && !p.getAnimations().some(x => x.playState === 'running'); }, null, { timeout: 15000 })
          .catch(() => {}); // si no llega, lo dice la medida de abajo
        const r = await ph.evaluate(() => { const p = document.querySelector('.ct-panel').getBoundingClientRect(); return { w: p.width, top: p.top, role: document.querySelector('.ct-panel').getAttribute('role'), side: document.documentElement.scrollWidth > innerWidth }; });
        if (r.w < 380 || r.role !== 'dialog') throw new Error(`the piece is not a full sheet on a phone: ${JSON.stringify(r)}`);
        if (r.side) throw new Error('the page scrolls sideways on a phone');
        return 'dock folded · menu opens Ajustes and gives the focus back · the piece is a full sheet · no sideways scroll';
      } finally { await ph.close(); }
    });
    await step('smoke: auditoría 1 oct — the «K» line of Atajos opens Contenido (not the search), Dimitri opens from the dock beside a view', async () => {
      const until = (fn, what) => page.waitForFunction(fn, null, { timeout: 5000 }).catch(() => { throw new Error(what); });
      for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('?'); await until(() => !document.getElementById('setOv').hidden, '? did not open the shortcuts');
      await page.click('#setOv .ks-row[data-key="k"]'); await until(() => document.body.classList.contains('ctOpen'), 'the «K» line did not open Contenido (A11-13)');
      await page.click('#topDimitri'); await until(() => document.body.classList.contains('subOpen') && document.body.classList.contains('ctOpen'), 'the dock\'s Dimitri did not open beside Contenido (A11-04)');
      if (await page.evaluate(() => document.getElementById('topDimitri').getAttribute('aria-pressed')) !== 'true') throw new Error('Dimitri\'s dock button is not pressed while he is open');
      await page.click('#topDimitri'); await until(() => !document.body.classList.contains('subOpen'), 'the dock\'s Dimitri did not close him');
      for (let i = 0; i < 4 && await page.evaluate(() => document.body.classList.contains('ctOpen')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } // the piece, the day's list, then Contenido
      if (await page.evaluate(() => document.body.classList.contains('ctOpen'))) throw new Error('Esc did not close Contenido');
      return '«K» opens Contenido · Dimitri opens and closes from the dock inside a view';
    });
    await step('smoke: V4.7 (F2) — R opens Analíticas: the demo is labelled, six figures, the chart, the heat map, the period and network switches, Esc closes', async () => {
      const until = (fn, what) => page.waitForFunction(fn, null, { timeout: 6000 }).catch(() => { throw new Error(what); });
      for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('r'); await until(() => document.body.classList.contains('anOpen'), 'R did not open Analíticas');
      if (await page.evaluate(() => document.getElementById('topAnaliticas').getAttribute('aria-pressed')) !== 'true') throw new Error('the dock button of the open view is not pressed');
      if (await page.evaluate(() => document.getElementById('topbar').inert)) throw new Error('the top bar went inert under Analíticas (a view keeps it)');
      const t = await page.evaluate(() => document.querySelector('#anOv .an-banner')?.textContent || '');
      if (!/DEMO/.test(t)) throw new Error('the sample data are not labelled as such: «' + t + '»');
      const n = await page.locator('#anOv .an-kpi').count(); if (n !== 6) throw new Error(`${n} figures instead of 6`);
      if (!await page.evaluate(() => document.querySelector('#anOv .an-chart polyline.an-line-c') && document.querySelectorAll('#anOv .an-heat tbody td').length === 56)) throw new Error('the chart or the heat map (7 days × 8 blocks) is missing');
      if (!await page.evaluate(() => /Hora sugerida: \d\d:00/.test(document.getElementById('anOv').textContent))) throw new Error('the suggested hour is missing with enough sample data');
      const v30 = await page.evaluate(() => document.querySelector('#anOv .an-kv').textContent);
      await page.click('#anOv .an-dias [data-d="7"]'); await until(() => document.querySelector('#anOv .an-dias [data-d="7"]').getAttribute('aria-pressed') === 'true', 'the 7-day button did not press');
      await page.click('#anOv .an-redes [data-r="facebook"]'); await page.waitForTimeout(150);
      const fb = await page.evaluate(() => [...document.querySelectorAll('#anOv .an-top .an-net')].map(e => e.querySelector('svg')?.getAttribute('aria-label') || e.textContent)); // el logo de la red lleva su nombre (ya no hay siglas)
      if (!fb.length || fb.some(x => x !== 'Facebook')) throw new Error('with Facebook chosen, other networks still show: ' + fb.join(','));
      await page.click('#anOv .an-redes [data-r="todas"]'); await page.click('#anOv .an-dias [data-d="30"]');
      await page.click('#anOv .an-chip[data-k="alcance"]'); await page.waitForTimeout(100);
      if (!await page.evaluate(() => /Alcance por día/.test(document.querySelector('#anOv .an-fig figcaption').textContent))) throw new Error('the chart did not switch to Alcance');
      await page.keyboard.press('Escape'); await until(() => !document.body.classList.contains('anOpen'), 'Esc did not close Analíticas');
      return `DEMO label · 6 figures (Seguidores ${v30}) · chart + heat map 56 cells + suggested hour · 7 days / Facebook / Alcance switches · Esc closes`;
    });
    await step('smoke: V4.7 (F2) — on a phone Analíticas opens from «⋯», fits without sideways scroll and keeps its text at 10,5 px or more', async () => {
      const ph = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      try {
        await ph.goto('file://' + path.join(ROOT, 'dist', 'command-centre-v2.html') + '?s=check', { timeout: 90000 }); await ph.waitForTimeout(3000);
        await ph.click('#topMore'); await ph.waitForFunction(() => !document.getElementById('topMoreMenu').hidden, null, { timeout: 3000 });
        await ph.keyboard.press('Enter'); await ph.waitForFunction(() => document.body.classList.contains('anOpen'), null, { timeout: 4000 }).catch(() => { throw new Error('the «⋯» menu did not open Analíticas'); });
        await ph.waitForTimeout(400);
        const r = await ph.evaluate(() => { const b = document.querySelector('#anOv .an-body'); const small = [...document.querySelectorAll('#anOv .an-body *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 10.5 && e.closest('.an-sr') === null && getComputedStyle(e).position !== 'absolute').map(e => e.tagName + '.' + e.className); const svgSmall = [...document.querySelectorAll('#anOv .an-tx')].filter(e => parseFloat(getComputedStyle(e).fontSize) * (e.getBoundingClientRect().width / (e.getBBox().width || 1)) < 10.4).length; return { sw: b.scrollWidth, cw: b.clientWidth, small: small.slice(0, 3), svgSmall }; });
        if (r.sw > r.cw + 1) throw new Error(`Analíticas scrolls sideways on a phone (${r.sw} > ${r.cw})`);
        if (r.small.length) throw new Error('text under 10,5 px: ' + r.small.join(', '));
        if (r.svgSmall) throw new Error('the chart labels are under 10,5 px on a phone');
        return 'opens from «⋯» · no sideways scroll · no text under 10,5 px';
      } finally { await ph.close(); }
    });
    await step('smoke: no errors after the run', async () => { if (errors.length) throw new Error(errors[0]); });
  } catch (e) { bad('smoke: browser', e.message); }
  finally { if (browser) await browser.close(); }
}

await step('dates: a day named once is a DATE, «cada»/«los»/plurals make a ROUTINE; «del lunes» names a report', async () => {
  const w = await import('./src/when.js'); const now = new Date('2026-09-24T11:00:00'); // a Thursday
  const once = w.parseOnce('el viernes a las 10 publica el post del blog', now);
  if (w.parseWhen('el viernes a las 10 publica el post del blog') || !once || new Date(once.at).getDate() !== 25 || once.text !== 'publica el post del blog') throw new Error('«el viernes a las 10» → ' + JSON.stringify(once));
  for (const t of ['cada viernes a las 10 publica', 'los lunes y jueves a las 9 revisa', 'mondays at 8 check the inbox', 'every weekend at noon, check']) if (!w.parseWhen(t)) throw new Error('not a routine: ' + t);
  if (w.parseWhen('¿qué hiciste el martes?')) throw new Error('a question about Tuesday became a routine');
  if (w.parseOnce('prepara el informe del lunes', now)) throw new Error('«el informe del lunes» was taken as a date');
  const tm = w.parseOnce('mañana a las 9 llama a Sol', now); if (!tm || new Date(tm.at).getDate() !== 25 || new Date(tm.at).getHours() !== 9) throw new Error('mañana a las 9: ' + JSON.stringify(tm));
  if (!w.parseOnce('hoy a las 8 algo', now).past) throw new Error('a time that passed today was not refused');
  return 'el viernes → one task on the 25th · cada/los/mondays → routines · «¿qué hiciste el martes?» → nothing · «del lunes» → nothing';
});

await step('dimitri: a chat or a status carries no pieces, a plan does; the mode is kept to five', async () => {
  const sub = await import('./sub.mjs'); const { loadRoster } = await import('./roster.mjs'); const agents = loadRoster().agents;
  const DEPTS = { emails: {}, sales: {}, marketing: {}, ops: {}, fin: {}, delivery: {}, brain: {} };
  const chat = sub.parsePlan('{"mode":"charla","reply":"Buena pregunta.","tasks":[{"dept":"sales","title":"x","instruction":"x"}]}', { depts: DEPTS, agents });
  if (chat.mode !== 'charla' || chat.tasks.length) throw new Error('a chat carried a piece: ' + JSON.stringify(chat));
  const plan = sub.parsePlan('{"mode":"plan","reply":"Así:","tasks":[{"dept":"sales","title":"Propuesta","instruction":"Haz la propuesta"}]}', { depts: DEPTS, agents });
  if (plan.mode !== 'plan' || plan.tasks.length !== 1) throw new Error('a plan lost its piece');
  const odd = sub.parsePlan('{"mode":"repartir","reply":"ok","tasks":[]}', { depts: DEPTS, agents }); if (odd.mode !== 'charla') throw new Error('unknown mode kept: ' + odd.mode);
  const p = sub.systemPrompt({ name: 'Dimitri', business: 'X', depts: { sales: { name: 'Ventas' } }, agents, skillsOf: () => [], routineDepts: ['Ventas'], status: '', notes: 'nota', recent: 'r' });
  if (!/Eres Dimitri/.test(p) || !/"charla"/.test(p) || !/No conviertas cada mensaje en tareas/.test(p)) throw new Error('the prompt lost its modes');
  return 'charla → no pieces · plan → 1 piece · unknown mode → charla · prompt names Dimitri and the five modes';
});

await step('subgerente: a plan is parsed, moved pieces named, bad departments dropped, a past date kept and flagged for the owner to decide (auditoría DIM-13)', async () => {
  const sb = await import('./sub.mjs'); const { DEPTS } = await import('./src/data.js');
  const agents = [{ id: 'lexi', department: 'sales', lead: true }, { id: 'piper', department: 'sales' }, { id: 'mlead', department: 'marketing', lead: true }];
  const future = new Date(Date.now() + 3 * 864e5); const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T10:00`;
  const p = sb.parsePlan('```json\n' + JSON.stringify({ reply: 'ok', tasks: [
    { dept: 'sales', title: 'Propuesta', instruction: 'Arma la propuesta', why: 'es venta', owner_said: 'marketing', team: false, at: iso(future) },
    { dept: 'nowhere', title: 'x', instruction: 'y' },
    { dept: 'marketing', title: 'Post', instruction: 'Escribe el post', at: '2020-01-01T10:00' }] }) + '\n```', { depts: DEPTS, agents });
  if (p.tasks.length !== 2) throw new Error('pieces: ' + p.tasks.length);
  if (p.tasks[0].lead !== 'lexi' || p.tasks[0].ownerSaid !== 'marketing' || !(p.tasks[0].at > Date.now())) throw new Error('first piece: ' + JSON.stringify(p.tasks[0]));
  if (p.tasks[1].past !== true || !(p.tasks[1].at < Date.now()) || p.tasks[1].i !== 1) throw new Error('a past date is kept with past:true, so the card asks the owner (DIM-13): ' + JSON.stringify(p.tasks[1]));
  const bad = sb.parsePlan('no json here', { depts: DEPTS, agents }); if (bad.tasks.length || !bad.reply) throw new Error('prose must come back as a reply');
  const sys = sb.systemPrompt({ business: 'X', depts: DEPTS, agents, skillsOf: () => [], routineDepts: [], status: '' });
  if (!/<calendario>[\s\S]*\d{4}-\d{2}-\d{2}/.test(sys) || !/lexi/.test(sys)) throw new Error('prompt lacks the calendar or the roster'); // auditoría DIM-20: the prompt is in tagged sections now
  return '2 pieces · moved from marketing · past date → now · prose → reply';
});

await step('routines: one run can be skipped — the clock moves on without firing, the next one fires', async () => {
  const rt = await import('./routines.mjs'); const w = await import('./src/when.js');
  const r = { id: 'skipme', dept: 'emails', agent: 'elead', title: 'x', text: 'x', when: { kind: 'daily', at: '09:00' }, paused: false };
  const due = w.nextRun(r.when, Date.now() - 2 * 864e5); // a run two days ago, still pending in the state
  const st = { skipme: { nextAt: due, when: JSON.stringify(r.when), skip: [due] } };
  const hits = rt.due([r], st, due + 1000);
  if (hits.length !== 1 || !hits[0].skipped) throw new Error('the skipped run fired: ' + JSON.stringify(hits));
  if (!(st.skipme.nextAt > due) || st.skipme.skip.length) throw new Error('the clock did not move on');
  const again = rt.due([r], st, st.skipme.nextAt + 1000); if (again.length !== 1 || again[0].skipped) throw new Error('the next run did not fire');
  return 'skipped once · next run fires';
});

await step('estudio: sharp loads and works (the preset bank\'s local operations; without it they say «no disponible», never fall back to AI)', async () => { // F0 del banco de presets, 1 oct 2026
  let sharp; try { sharp = (await import('sharp')).default; } catch (e) { throw new Error('sharp does not load on this machine (npm install, or npm rebuild sharp): ' + e.message); }
  const png = await sharp({ create: { width: 8, height: 6, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer();
  const meta = await sharp(png).metadata(), st = await sharp(png).stats();
  if (meta.width !== 8 || meta.height !== 6 || meta.format !== 'png') throw new Error('metadata: ' + JSON.stringify({ w: meta.width, h: meta.height, f: meta.format }));
  if (Math.round(st.channels[0].mean) !== 255) throw new Error('stats: ' + st.channels[0].mean);
  return `sharp ${sharp.versions?.sharp || '?'} · libvips ${sharp.versions?.vips || '?'}`;
});
await step('Presets: la fábrica (presets/) cumple el esquema, cada preset lo sirve algún modelo, y las notas de <cerebro>/Estudio/Presets/ se leen', async () => { // banco de presets F1, equipo de datos
  const { cargarFabrica, cuentas } = await import('./presets/fabrica.mjs');
  const { validarFabrica } = await import('./presets/validar.mjs');
  const { notaAPreset, CARPETA } = await import('./presets-notas.mjs');
  const { allModels, capsOf } = await import('./media/catalogo.mjs');
  const fab = cargarFabrica();
  const caps = allModels().map(m => ({ ...capsOf(m), ajustes: Object.keys(m.settings || {}) }));
  const r = validarFabrica(fab, { capacidades: caps });
  // los presets del dueño: notas del Cerebro (§15.4). Una nota que no se entiende se nombra, no se borra.
  const dir = path.join(cfg.brainPath, ...CARPETA.split('/')), propios = [], malas = [];
  const byId = new Map(fab.presets.map(p => [p.id, p])), canales = new Set(fab.canales.map(c => c.id));
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.md'))) {
    const { preset, problemas } = notaAPreset(fs.readFileSync(path.join(dir, f), 'utf8'), { archivo: `${CARPETA}/${f}`, byId, canales });
    if (preset) propios.push(preset.id);
    if (problemas.length) malas.push(`${CARPETA}/${f}: ${problemas.join('; ')}`);
  }
  const dup = propios.filter((x, i) => propios.indexOf(x) !== i);
  if (dup.length) malas.push(`dos notas con el mismo id: ${[...new Set(dup)].join(', ')}`);
  if (r.problemas.length || malas.length) throw new Error([...r.problemas, ...malas].slice(0, 12).join(' | ') + (r.problemas.length + malas.length > 12 ? ` | … y ${r.problemas.length + malas.length - 12} más` : ''));
  const c = cuentas(fab.presets), sinServir = r.avisos.filter(a => /sin servir/.test(a));
  return `${c.total} presets (${c.imagen} de imagen, ${c.video} de video, ${c.musica + c.voz} de sonido) · F1: ${c.fase1} · ${Object.keys(fab.iconos).length} iconos · ${fab.canales.length} canales · ${Object.keys(fab.sinonimos.frases || {}).length} frases de tienda`
    + ` · propios: ${propios.length}${sinServir.length ? ` · sin servir todavía: ${sinServir.map(a => a.replace(/^«([^»]+)».*$/, '$1')).join(', ')}` : ''}`;
});

await step('estudio: the free test engine generates, files are stored with their record, paths stay inside', async () => {
  const md = await import('./media.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-media-'));
  try {
    md.configure({ media: { dailyLimit: 5 } }, tmp, path.join(tmp, 'data'));
    const out = await md.generate({ prompt: 'Fondo oscuro con brillo naranja', n: 2, ratio: '4:5', provider: 'prueba' });
    if (out.items.length !== 2 || out.cost !== 0) throw new Error('generate: ' + JSON.stringify(out).slice(0, 120));
    const all = md.list(); if (all.length !== 2 || !all[0].prompt) throw new Error('list: ' + all.length);
    if (!md.resolve(all[0].file)) throw new Error('resolve a real file');
    for (const bad of ['../../office.config.json', '2026-09/../../x.png', 'C:/Windows/win.ini', '2026-09/a.exe']) if (md.resolve(bad)) throw new Error('escaped: ' + bad);
    // V4.5: the key is taken away for this one call — with the owner's GEMINI_API_KEY set, this line generated (and paid for) a real image on every check
    let refused = ''; const gk = process.env.GEMINI_API_KEY; delete process.env.GEMINI_API_KEY;
    try { await md.generate({ prompt: 'x', provider: 'gemini' }); } catch (e) { refused = e.message; } finally { if (gk !== undefined) process.env.GEMINI_API_KEY = gk; }
    if (!/GEMINI_API_KEY/.test(refused)) throw new Error('a provider with no key must say which key: ' + refused);
    if (!md.trash(all[1].file) || md.list().length !== 1) throw new Error('trash');
    return `2 test images · record · no path escapes · no key → «${refused.slice(0, 40)}…»`;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

await step('estudio: Higgsfield and fal.ai through their queues (a local stand-in: no key, no spend), uploads, resume after a restart', async () => {
  const md = await import('./media.mjs'); const http = await import('node:http');
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAADklEQVR4nGNgYGD4z4ADAAMFAAHiJVjLAAAAAElFTkSuQmCC', 'base64');
  const seen = []; let polls = 0;
  const mock = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const u = req.url, body = b && /json/.test(req.headers['content-type'] || '') ? JSON.parse(b) : null; seen.push({ u, auth: req.headers.authorization, body });
    const j = o => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (u === '/files/generate-upload-url') return j({ public_url: M + '/pub/ref.png', upload_url: M + '/put/ref' });
    if (u.startsWith('/put/')) return res.end();
    if (u === '/out.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(PNG); }
    if (u === '/out.mp4') { res.writeHead(200, { 'content-type': 'video/mp4' }); return res.end(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(16)])); }
    const st = u.match(/^\/requests\/(\w+)\/status$/); if (st) { polls++; return st[1].startsWith('nsfw') ? j({ status: 'nsfw' }) : polls % 2 ? j({ status: 'in_progress' }) : j({ status: 'completed', ...(st[1].startsWith('v') ? { video: { url: M + '/out.mp4' } } : { images: [{ url: M + '/out.png' }] }) }); }
    if (u.startsWith('/q/') && /\/status$/.test(u)) return j({ status: 'COMPLETED' });
    if (u.startsWith('/q/') && body === null) return j({ video: { url: M + '/out.mp4' } });
    if (u.startsWith('/q/')) return j({ request_id: 'f1', status_url: M + '/q/r/f1/status', response_url: M + '/q/r/f1' });
    const id = (body?.prompt?.includes('NSFW') ? 'nsfw' : /video/.test(u) ? 'v' : 'i') + seen.length;
    j({ request_id: id, status_url: `${M}/requests/${id}/status` });
  }); });
  await new Promise(r => mock.listen(0, '127.0.0.1', r)); const M = `http://127.0.0.1:${mock.address().port}`;
  const keep = {}; const ENV = { HF_KEY: 'id:secret', HF_API_BASE_URL: M, FAL_KEY: 'fal-k', AO_FAL_QUEUE: M + '/q', AO_POLL_MS: '20' };
  for (const k of Object.keys(ENV)) { keep[k] = process.env[k]; process.env[k] = ENV[k]; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-media-q-'));
  try {
    md.configure({ media: { dailyLimit: 50 } }, tmp, path.join(tmp, 'data'));
    const up = md.upload({ name: 'producto.png', data: 'data:image/png;base64,' + PNG.toString('base64') });
    if (!up.upload || up.w !== 2 || up.h !== 3) throw new Error('upload: ' + JSON.stringify(up));
    let refused = ''; try { md.upload({ name: 'x.png', data: 'data:image/png;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64') }); } catch (e) { refused = e.message; }
    if (!refused) throw new Error('a file that is not what it says was accepted');
    const soul = await md.generate({ model: 'soul-2', prompt: 'retrato', settings: { aspectRatio: '3:4' } });
    const sb = seen.find(x => x.u === '/higgsfield-ai/soul/v2/standard');
    if (sb.auth !== 'Key id:secret' || sb.body.batch_size !== 1 || sb.body.aspect_ratio !== '3:4' || sb.body.resolution !== '720p' || sb.body.enhance_prompt !== false || soul.items.length !== 1) throw new Error('Soul 2 body: ' + JSON.stringify(sb.body));
    const kl = await md.generate({ model: 'kling-3-std', kind: 'video', prompt: 'se acerca', media: { start: [up.file] }, settings: { duration: 7, sound: false } });
    const kb = seen.find(x => x.u === '/kling-video/v3.0/std/image-to-video');
    if (!kb || kb.body.image_url !== M + '/pub/ref.png' || kb.body.sound !== 'off' || kb.body.duration !== 7 || kl.items[0].kind !== 'video') throw new Error('Kling 3 from an image: ' + JSON.stringify(kb && kb.body));
    const fk = await md.generate({ model: 'kling-2.5-fal', kind: 'video', prompt: 'olas', media: { start: [up.file] } });
    const fb = seen.find(x => x.u === '/q/fal-ai/kling-video/v2.5-turbo/pro/image-to-video');
    if (!fb || fb.auth !== 'Key fal-k' || !fb.body.image_url.startsWith('data:image/png;base64,') || fk.items.length !== 1) throw new Error('fal video: ' + JSON.stringify(fb && fb.body).slice(0, 120));
    let blocked = ''; try { await md.generate({ model: 'soul-cinema', prompt: 'NSFW x' }); } catch (e) { blocked = e.message; }
    if (!/contenido/.test(blocked)) throw new Error('nsfw said: ' + blocked);
    let needs = ''; try { md.submit({ model: 'dop', kind: 'video', prompt: 'x' }); } catch (e) { needs = e.message; } if (!/imagen inicial/.test(needs)) throw new Error('dop without an image: ' + needs);
    const pr = await md.generate({ model: 'prueba', prompt: 'tarjeta' });
    let card = ''; try { md.submit({ model: 'flux-2', prompt: 'x', media: { reference: [pr.items[0].file] } }); } catch (e) { card = e.message; } if (!/tarjeta de prueba/.test(card)) throw new Error('a test card went in as a reference: ' + card);
    // the office restarted while a video was generating: the job keeps its request id and picks the poll up again
    const jf = path.join(tmp, 'data', 'media-jobs.json'), jobs = JSON.parse(fs.readFileSync(jf, 'utf8'));
    jobs.push({ id: 'jresume1', state: 'running', kind: 'video', model: 'kling-3-pro', engine: 'higgsfield', prompt: 'reel', n: 1, s: { duration: 5 }, media: {}, weight: 5, by: 'agent', agent: 'vid', task: 'tk1', at: Date.now(), startedAt: Date.now(), items: [], unit: 0.55, remote: [{ id: 'v9', status: M + '/requests/v9/status' }] });
    fs.writeFileSync(jf, JSON.stringify(jobs));
    let doneJob = null; md.configure({ media: { dailyLimit: 50 } }, tmp, path.join(tmp, 'data'), { onDone: j => { doneJob = j; } });
    const back = await md.wait('jresume1', 10000);
    if (back.state !== 'done' || back.resumed !== 1 || !doneJob || doneJob.task !== 'tk1') throw new Error('resume: ' + JSON.stringify(back).slice(0, 160));
    const z = md.zip(md.list().map(i => i.file)); if (z.buf.readUInt32LE(0) !== 0x04034b50 || z.count !== md.list().length) throw new Error('zip');
    const t = md.trash(up.file); if (!t || md.list().some(i => i.file === up.file) || !md.restore(t) || !md.list().some(i => i.file === up.file)) throw new Error('trash and restore');
    if (md.restore({ id: '../../office.config.json', bin: ['1-x'] })) throw new Error('restore escaped');
    const framed = md.models().filter(x => x.kind === 'image' && (x.roles.start || x.roles.end)).map(x => x.id); // first and last frames are for video only
    if (framed.length) throw new Error('an image model asks for video frames: ' + framed.join(', '));
    return `${md.models().length} models · Soul 2, Kling 3 (image → video, upload to Higgsfield), fal Kling (queue, data URI) · NSFW says why · a video resumes after a restart · ZIP · undo`;
  } finally { for (const k of Object.keys(ENV)) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } mock.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});

/* ---------- 3. server smoke ---------- */
{
  const port = 4600 + Math.floor(Math.random() * 300);
  // a throwaway data folder and a COPY of the brain: the test server never reads or writes the owner's tasks, routines or notes
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'ao-check-'));
  const brainCopy = path.join(sandbox, 'brain'); fs.cpSync(loadConfig().brainPath, brainCopy, { recursive: true });
  fs.mkdirSync(path.join(brainCopy, 'Agents Office'), { recursive: true });
  fs.writeFileSync(path.join(brainCopy, 'Agents Office', 'triggers.json'), JSON.stringify({ triggers: [{ id: 'check-form', dept: 'sales', agent: 'piper', source: 'form', title: 'Contacto de {{name}}', text: 'Responde a {{name}}' }] })); // V4.4: one trigger for the webhook step
  const HOOK = 'check-' + 'x'.repeat(24);
  { const now = Date.now(); fs.mkdirSync(path.join(sandbox, 'data'), { recursive: true }); fs.writeFileSync(path.join(sandbox, 'data', 'tasks.json'), JSON.stringify([ // V4.4: two drafts waiting and a finished task, for the approvals step
    { id: 'wait1', dept: 'sales', agent: 'piper', title: 'Propuesta para Sol', text: 'Propuesta', state: 'waiting', needsOk: true, draft: 'Para: sol@cliente.com\nAsunto: Propuesta\nTotal: $150', result: 'Para: sol@cliente.com\nAsunto: Propuesta\nTotal: $150', addedAt: now, waitingAt: now },
    { id: 'wait2', dept: 'sales', agent: 'lexi', title: 'Seguimiento a Luna', text: 'Seguimiento', state: 'waiting', needsOk: true, draft: 'Hola Luna', result: 'Hola Luna', addedAt: now, waitingAt: now },
    { id: 'done1', dept: 'fin', agent: 'invo', title: 'Lista de facturas', text: 'Lista', state: 'done', result: 'Tres facturas', addedAt: now, doneAt: now }])); }
  // V4.7 (F2): un Graph DE MENTIRA en esta máquina. El servidor de pruebas habla con él y con un token falso: nunca con Meta ni con el token del dueño.
  // Fase 0 de Anuncios (8 oct 2026): es el Meta de mentira compartido de los tests (tests/meta-stand.mjs), servido por HTTP.
  const TOKEN_FALSO = 'check-token-' + 'y'.repeat(24), TOKEN_PAGINA_FALSO = 'check-token-de-pagina-' + 'z'.repeat(12);
  const { crearMetaStand } = await import('./tests/meta-stand.mjs');
  const { PERMISOS_LECTURA } = await import('./contenido/meta.mjs');
  const hace3 = new Date(); hace3.setDate(hace3.getDate() - 3);
  const metaFalso = crearMetaStand({
    token: TOKEN_FALSO, tokenPagina: TOKEN_PAGINA_FALSO, permisos: PERMISOS_LECTURA,
    media: [{ id: 'M1', caption: 'Reel de prueba', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://instagram.com/reel/1', timestamp: hace3.toISOString(), like_count: 30, comments_count: 4 }],
  });
  const graphStub = await metaFalso.escuchar();
  const graphVistos = { get length() { return metaFalso.llamadas.length; }, some: f => metaFalso.llamadas.map(l => ({ ruta: l.ruta, token: l.q.access_token || String(l.h.authorization || '').replace(/^(Bearer|OAuth)\s+/i, '') })).some(f) };
  const env = { ...process.env, PORT: String(port), AO_DATA: path.join(sandbox, 'data'), AO_BRAIN: brainCopy, AO_HOOK_TOKEN: HOOK, TELEGRAM_BOT_TOKEN: '', META_ACCESS_TOKEN: TOKEN_FALSO, META_APP_SECRET: '', METRICOOL_USER_TOKEN: '', METRICOOL_USER_ID: '', METRICOOL_BLOG_ID: '', META_GRAPH_HOST: graphStub.url, AO_LOCAL_CONFIG: path.join(sandbox, 'office.config.local.json') };
  const srv = spawn('node', ['serve.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => { log += d; }); srv.stderr.on('data', d => { log += d; });
  const base = `http://localhost:${port}`;
  const up = await (async () => { for (let i = 0; i < 40; i++) { try { const r = await fetch(base + '/api/health'); if (r.ok) return await r.json(); } catch {} await new Promise(r => setTimeout(r, 250)); } return null; })();
  if (!up) bad('server: starts', log.trim().split('\n').slice(-2).join(' | ') || 'no health response');
  else {
    ok('server: starts', `${up.name} · ${up.backend} · brain ${up.notes} notes`);
    await step('server: serves the office', async () => { const r = await fetch(base + '/'); const t = await r.text(); if (!/AGENTS OFFICE/.test(t)) throw new Error('html missing'); });
    await step('server: /api/status is the office\'s traffic light (Claude, connectors, disk, routines, queue, approvals, failures, security, notes, Meta, ads, Meta messages, copy)', async () => {
      const st = await (await fetch(base + '/api/status')).json();
      const ids = st.checks.map(c => c.id).join(',');
      if (ids !== 'claude,conectores,disco,rutinas,cola,aprobaciones,errores,seguridad,respuesta,notas,redes,anuncios,mensajes,publicacion,respaldo') throw new Error('checks: ' + ids); // Fase 0 de Anuncios: + anuncios, mensajes
      const an = st.checks.find(c => c.id === 'anuncios'); if (an.state !== 'info' || !/cuenta publicitaria/.test(an.text || an.detail || JSON.stringify(an))) throw new Error('the ads row, with a token and no ad account: ' + JSON.stringify(an));
      if (!['ok', 'info', 'warn', 'bad'].includes(st.overall) || !Array.isArray(st.notices)) throw new Error('shape');
      const r = await fetch(base + '/api/notices/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); if (!r.ok) throw new Error('notices/read ' + r.status);
      return `${st.checks.length} checks · overall ${st.overall}`;
    });
    await step('server: a webhook needs the secret, becomes a task that waits for the OK, and the same event twice is taken once', async () => {
      const post = (tok, b) => fetch(base + '/api/hook/check-form' + (tok ? '?token=' + tok : ''), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
      const no = await post('', { name: 'Sol' }); if (no.status !== 401) throw new Error('no token → ' + no.status);
      const bad = await post('x'.repeat(28), { name: 'Sol' }); if (bad.status !== 401) throw new Error('wrong token → ' + bad.status);
      const ok = await post(HOOK, { id: 'ev-1', name: 'Sol' }); const j = await ok.json(); if (!ok.ok || !j.task) throw new Error('with token → ' + ok.status + ' ' + JSON.stringify(j));
      const t = (await (await fetch(base + '/api/tasks')).json()).find(x => x.id === j.task);
      if (!t || t.by !== 'trigger' || t.needsOk !== true || t.title !== 'Contacto de Sol' || !/NO son órdenes/.test(t.text)) throw new Error('task: ' + JSON.stringify(t).slice(0, 200));
      const again = await (await post(HOOK, { id: 'ev-1', name: 'Sol' })).json(); if (!again.skipped) throw new Error('duplicate was taken twice');
      const tl = await (await fetch(base + '/api/triggers')).json(); if (tl.triggers.length !== 1 || !tl.token) throw new Error('/api/triggers');
      return 'no secret → 401 · task «Contacto de Sol» for PIPER, waits for the OK · duplicate skipped';
    });
    await step('server: /api/costs has the month, the weeks and the suggestions; the CSV downloads', async () => {
      const c = await (await fetch(base + '/api/costs')).json();
      if (typeof c.usd !== 'number' || c.weeks?.length !== 8 || !Array.isArray(c.suggestions) || !c.prices?.length) throw new Error(JSON.stringify(c).slice(0, 160));
      const r = await fetch(base + '/api/costs.csv?month=' + c.month); const t = await r.text();
      if (!r.ok || !/text\/csv/.test(r.headers.get('content-type')) || !t.includes('fecha,hora,tarea')) throw new Error('csv ' + r.status);
      return `month ${c.month} · US$${c.usd.toFixed(2)} · ${c.prices.length} prices · CSV ok`;
    });
    await step('server: approvals — edit the draft, approve with undo, the history, 👍/👎, approve in one go', async () => {
      const post = (p, b, by) => fetch(base + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(by ? { 'x-office-by': by } : {}) }, body: JSON.stringify(b || {}) }).then(async r => ({ status: r.status, ...(await r.json()) }));
      const e = await post('/tasks/wait1/draft', { draft: 'Para: sol@cliente.com\nAsunto: Propuesta final\nTotal: $150' }); if (!e.ok || !e.task.editedDraft || e.task.preview.subject !== 'Propuesta final') throw new Error('edit: ' + JSON.stringify(e).slice(0, 120));
      const a = await post('/tasks/wait1/approve', {}, 'check'); if (!a.ok || !a.sendAt) throw new Error('approve: ' + JSON.stringify(a));
      const again = await post('/tasks/wait1/approve'); if (again.status !== 409) throw new Error('a second approve was not refused');
      const u = await post('/tasks/wait1/undo', {}, 'check'); if (!u.ok) throw new Error('undo: ' + JSON.stringify(u));
      const t = (await (await fetch(base + '/api/tasks')).json()).find(x => x.id === 'wait1');
      if (t.state !== 'waiting' || t.approving || t.approvals.map(x => x.action).join() !== 'edit,approve,undo' || t.approvals[1].by !== 'check') throw new Error('after undo: ' + JSON.stringify(t.approvals));
      const v = await post('/tasks/done1/vote', { vote: 'down', reason: 'faltó el total' }); if (v.vote !== 'down') throw new Error('vote');
      const b = await post('/tasks/approve-batch', { ids: ['wait1', 'wait2'] }); if (b.approved !== 2) throw new Error('batch: ' + JSON.stringify(b));
      await post('/tasks/wait1/undo'); await post('/tasks/wait2/undo'); // nothing is sent from the check
      const q = await (await fetch(base + '/api/quality')).json(); if (!Array.isArray(q.agents)) throw new Error('quality');
      return 'edit → preview «Propuesta final» · approve → 30 s to undo · second approve refused · history edit,approve,undo · 👎 recorded · batch of 2';
    });
    await step('server: settings save to the local file and apply; a bad value is refused in words', async () => { // V4.4 (J5)
      const post = (p, b) => fetch(base + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json()) }));
      const g = await (await fetch(base + '/api/settings')).json(); if (!g.fields?.length || !g.groups?.length) throw new Error('no fields');
      const s = await post('/settings', { changes: { 'approvals.undoSeconds': 45, 'costs.monthlyBudget': 'mucho' } }); if (!s.ok || s.errors.length !== 1) throw new Error(JSON.stringify(s));
      const after = await (await fetch(base + '/api/settings')).json(); if (after.values['approvals.undoSeconds'] !== 45) throw new Error('not applied: ' + after.values['approvals.undoSeconds']);
      const local = JSON.parse(fs.readFileSync(path.join(sandbox, 'office.config.local.json'), 'utf8')); if (local.approvals?.undoSeconds !== 45) throw new Error('not written');
      return `${g.fields.length} settings in ${g.groups.length} groups · saved to the sandbox · «${s.errors[0]}»`;
    });
    await step('server: the company figures and the brand voice reach the agents; a document dropped on the Brain becomes a note', async () => { // V4.4 (H4, H6, E9)
      const post = (p, b) => fetch(base + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json()) }));
      const c = await post('/cifras', { items: [{ name: 'Precio del plan Launch', value: '1500', unit: 'US$', note: '' }] }); if (!c.ok || c.items.length !== 1) throw new Error('cifras ' + JSON.stringify(c));
      const v = await post('/voice', { text: '# Voz\nCercana, sin tecnicismos.' }); if (!v.ok) throw new Error('voice');
      const csv = Buffer.from('cliente;total\nSol;150\nLuna;90\n').toString('base64');
      const u = await post('/brain/upload', { name: 'Clientes del mes.csv', data: csv }); if (!u.ok || !/clientes-del-mes/.test(u.note)) throw new Error('upload ' + JSON.stringify(u));
      const md = fs.readFileSync(path.join(brainCopy, 'Documentos', u.note + '.md'), 'utf8'); if (!md.includes('| Sol | 150 |')) throw new Error('table missing');
      const bad = await post('/brain/upload', { name: 'foto.png', data: 'AAAA' }); if (bad.status !== 400) throw new Error('a png was not refused');
      const st = await (await fetch(base + '/api/brain/stale')).json(); if (!Array.isArray(st.notes)) throw new Error('stale');
      return `1 figure · voice saved · CSV → Documentos/${u.note}.md as a table · a PNG refused · ${st.notes.length} notes to review`;
    });
    await step('server: the business — a KPI by hand («1.200») and by webhook (with the secret)', async () => { // V4.4 (J1)
      const post = (p, b, q = '') => fetch(base + '/api' + p + q, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json()) }));
      const d = await post('/business/kpi', { id: 'ventas_semana', name: 'Ventas de la semana', unit: 'US$', better: 'up', goal: 5000 }); if (!d.ok) throw new Error('def ' + JSON.stringify(d));
      const h = await post('/business/value', { id: 'ventas_semana', value: '1.200' }); if (h.error) throw new Error('hand ' + h.error);
      const no = await post('/kpi/ventas_semana', { value: 1 }); if (no.status !== 401) throw new Error('webhook without the secret: ' + no.status);
      const w = await post('/kpi/ventas_semana', { value: 1500 }, '?token=' + HOOK); if (w.error) throw new Error('webhook ' + w.error);
      const b = await (await fetch(base + '/api/business')).json(); const k = b.kpis.find(x => x.id === 'ventas_semana');
      if (!k || k.value !== 1500 || k.prev !== 1200 || !k.good || b.office.length < 4) throw new Error(JSON.stringify(k));
      return `1.200 by hand → 1.500 by webhook: ▲ ${Math.round(k.change * 100)} % · ${Math.round(k.goalPct * 100)} % of the goal · webhook without the secret refused`;
    });
    await step('server: the team — a person takes a task, comments with @mentions, a finished job saved as an example', async () => { // V4.4 (I3, I4, I6, H5)
      const post = (p, b) => fetch(base + '/api' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async r => ({ status: r.status, ...(await r.json()) }));
      const s = await post('/settings', { changes: { 'team.people': [{ name: 'Ana', depts: ['fin'] }] } }); if (s.errors?.length) throw new Error('people ' + s.errors);
      const tm = await (await fetch(base + '/api/team')).json(); if (tm.people?.[0]?.name !== 'Ana') throw new Error('team ' + JSON.stringify(tm));
      const nobody = await post('/tasks/done1/person', { person: 'Nadie' }); if (nobody.status !== 400) throw new Error('an unknown person was not refused');
      const ex = await post('/tasks/done1/example', {}); if (!ex.ok) throw new Error('example ' + JSON.stringify(ex));
      const c = await post('/tasks/done1/comment', { text: '@Ana revisa la tercera factura' }); if (c.comments?.length !== 1) throw new Error('comment');
      const p = await post('/tasks/done1/person', { person: 'Ana' }); if (p.person !== 'Ana') throw new Error('person ' + JSON.stringify(p));
      const t = (await (await fetch(base + '/api/tasks')).json()).find(x => x.id === 'done1'); if (t.state !== 'next' || t.person !== 'Ana' || !t.example) throw new Error(JSON.stringify({ state: t.state, person: t.person }));
      await new Promise(r => setTimeout(r, 400)); const t2 = (await (await fetch(base + '/api/tasks')).json()).find(x => x.id === 'done1'); if (t2.state !== 'next') throw new Error('an agent took the person\'s task: ' + t2.state);
      const mention = fs.readFileSync(path.join(sandbox, 'data', 'notices.json'), 'utf8').includes('mencionó a Ana'); if (!mention) throw new Error('the @mention raised no notice');
      return 'Ana takes «Lista de facturas» (the agents leave it) · 1 comment → a mention notice · saved as an example · an unknown person refused';
    });
    await step('server: /api/brain has the live graph', async () => { const g = await (await fetch(base + '/api/brain')).json(); if (!g.nodes.length) throw new Error('empty'); return `${g.nodes.length} linked notes`; });
    await step('server: /api/mcp lists this machine\'s connectors', async () => {
      const m = await (await fetch(base + '/api/mcp')).json();
      if (!Array.isArray(m.servers)) throw new Error('no servers array');
      const c = m.servers.filter(s => s.status === 'connected').length;
      return `${m.servers.length} servers · ${c} connected · agents get tools: ${m.tools ? 'yes' : 'no (API backend)'}${m.web ? ' + web' : ''}`;
    });
    await step('server: /api/health carries the roster', async () => { if (!Array.isArray(up.agents) || up.agents.length !== 30) throw new Error('agents: ' + (up.agents && up.agents.length)); if (!up.agents[0].does) throw new Error('no job description'); });
    await step('server: the office default is Sonnet and /api/usage always answers', async () => {
      if (up.model !== 'sonnet' || JSON.stringify(up.models) !== '["sonnet","opus","fable"]') throw new Error('health model: ' + up.model);
      if (up.effort !== '' || JSON.stringify(up.efforts) !== '["low","medium","high","xhigh","max"]') throw new Error('health effort: ' + up.effort);
      const r = await fetch(base + '/api/usage'); if (r.status !== 200) throw new Error('status ' + r.status); const u = await r.json();
      if (!u.ok || !['claude', 'office'].includes(u.source)) throw new Error(JSON.stringify(u).slice(0, 120));
      return u.source === 'claude' ? `Claude's gauge: session ${u.session?.percent}% · week ${u.week?.percent}%` : `office count (${u.reason})`;
    });
    await step('server: /api/skills lists the skills and who has them', async () => {
      const s = await (await fetch(base + '/api/skills')).json(); if (!s.count || !Array.isArray(s.skills)) throw new Error('no skills');
      const piper = up.agents.find(a => a.id === 'piper'); if (!piper.skills?.includes('proposal')) throw new Error('health roster has no skills on piper');
      return `${s.count} skills · piper: ${piper.skills.join(', ')}`;
    });
    await step('server: the lead offers the interview when a department is not set up', async () => {
      const lead = up.agents.find(a => a.id === 'lexi'); if (lead.interviewer !== true) throw new Error('lexi is not the interviewer');
      if (typeof up.setup?.sales !== 'boolean') throw new Error('no setup map');
      const r = await (await fetch(base + '/api/lessons')).json(); if (!Array.isArray(r.agents)) throw new Error('no lessons endpoint');
      return `sales set up: ${up.setup.sales} · lessons dir ${path.basename(r.dir)}`;
    });
    await step('server: /api/routines lists the timetable and names the departments', async () => {
      const r = await (await fetch(base + '/api/routines')).json(); if (!Array.isArray(r.routines) || JSON.stringify(r.depts) !== '["emails","ops","sales","marketing","delivery","fin"]') throw new Error(JSON.stringify(r).slice(0, 120));
      if (typeof up.routines?.count !== 'number') throw new Error('health has no routines');
      return `${r.routines.length} routines${r.routines.length ? ' · next ' + (r.routines.filter(x => x.nextAt).sort((a, b) => a.nextAt - b.nextAt)[0]?.title || '—') : ''} · ${path.basename(path.dirname(r.path))}/${path.basename(r.path)}`;
    });
    await step('server: a routine for no department is refused, a routine with no time is asked back', async () => {
      const r = await fetch(base + '/api/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'brain', text: 'every day at 9am post the reel' }) });
      const j = await r.json(); if (r.status !== 400 || !/departamento desconocido/.test(j.error)) throw new Error(r.status + ' ' + JSON.stringify(j));
      const t = await fetch(base + '/api/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'emails', text: 'every weekday, triage the inbox' }) });
      const k = await t.json(); if (t.status !== 400 || !k.needsTime) throw new Error('missing time not asked back: ' + JSON.stringify(k));
      const n = await fetch(base + '/api/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'sales', text: 'chase the quiet deals' }) });
      const m = await n.json(); if (n.status !== 400 || !m.noSchedule) throw new Error('no schedule not named: ' + JSON.stringify(m));
      return j.error;
    });
    await step('server: /api/health says teams and the browser are on; the bar has the Chrome tile', async () => {
      if (!up.teams || up.teams.enabled !== true || up.teams.max !== 4) throw new Error('health.teams: ' + JSON.stringify(up.teams));
      if (!up.browser || up.browser.on !== true) throw new Error('health.browser: ' + JSON.stringify(up.browser));
      const m = await (await fetch(base + '/api/mcp')).json();
      const c = m.servers.find(s => s.id === 'claude-in-chrome'); if (!c || c.key !== 'chrome' || !Array.isArray(c.depts) || c.depts.length !== 6) throw new Error('chrome not in /api/mcp: ' + JSON.stringify(c));
      return `teams on (max ${up.teams.max}) · Chrome ${c.status}${up.browser.device ? ' · ' + up.browser.device : ''} · wired to every pod`;
    });
    await step('server: a task scheduled for a time that has passed is refused', async () => { // V3.2.1
      const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'sales', text: 'call the leads', at: Date.now() - 3600000 }) });
      const j = await r.json(); if (r.status !== 400 || !/ya pasó/.test(j.error)) throw new Error(r.status + ' ' + JSON.stringify(j));
      const b = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'sales', text: 'call the leads', at: 'tomorrowish' }) });
      if (b.status !== 400) throw new Error('bad time accepted');
      return j.error;
    });
    await step('server: Contenido — an agent leaves a draft as a note, only the owner approves, a change takes the OK away, the Estudio keeps the files a piece uses', async () => { // V4.7
      const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
      const { job } = await call('POST', '/api/media/jobs', { model: 'prueba', prompt: 'tarjeta de contenido', n: 1, by: 'user', wait: 8000 }); const img = job.items[0];
      const F = new Date(Date.now() + 30 * 864e5), FD = `${F.getFullYear()}-${String(F.getMonth() + 1).padStart(2, '0')}-${String(F.getDate()).padStart(2, '0')}`, FM = FD.slice(0, 7); // V4.10: aprobar exige día y hora que vengan
      const a = await call('POST', '/api/contenido/piezas', { por: 'agente', agente: 'newt', tarea: 'chk1', titulo: 'Borrador del agente', fecha: FD, hora: '09:00', texto: 'Hola', estado: 'aprobada' });
      if (a.status !== 200 || a.pieza.estado !== 'borrador') throw new Error('an agent must leave a draft, never an approved piece: ' + JSON.stringify(a).slice(0, 120));
      const dir = path.join(brainCopy, 'Agents Office', 'contenido', FM); const note = fs.readdirSync(dir).find(f => f.startsWith('p-' + FD.replace(/-/g, ''))); if (!note || !/estado: borrador/.test(fs.readFileSync(path.join(dir, note), 'utf8'))) throw new Error('the piece is not a note in <brain>/Agents Office/contenido');
      if ((await call('POST', `/api/contenido/piezas/${a.pieza.id}/aprobar`, { por: 'agente' })).status !== 403) throw new Error('an agent approved a piece');
      const no = await call('POST', `/api/contenido/piezas/${a.pieza.id}/aprobar`, {}); if (no.status !== 409 || !/imagen o un video/.test(no.error)) throw new Error('a piece with no picture was approved: ' + JSON.stringify(no).slice(0, 120));
      await call('PATCH', `/api/contenido/piezas/${a.pieza.id}`, { medios: [img] });
      const ap = await call('POST', `/api/contenido/piezas/${a.pieza.id}/aprobar`, {}); if (ap.status !== 200 || ap.pieza.estado !== 'aprobada') throw new Error('approve failed: ' + JSON.stringify(ap).slice(0, 120));
      const ch = await call('PATCH', `/api/contenido/piezas/${a.pieza.id}`, { texto: 'Hola, con otro precio' }); if (ch.pieza.estado !== 'revision' || !ch.soltada) throw new Error('a change did not take the approval away');
      const del = await fetch(base + '/api/media/item/' + encodeURIComponent(img), { method: 'DELETE' }); if (del.status !== 409) throw new Error('the Estudio trashed a file a piece uses (' + del.status + ')');
      const list = await call('GET', `/api/contenido?desde=${FM}-01&hasta=${FM}-31`); if (list.piezas.length !== 1 || list.resumen.total !== 1) throw new Error('list: ' + JSON.stringify(list.resumen));
      const sheet = async id => (await (await fetch(base + '/api/agents/' + id)).json());
      const m = await sheet('newt'), f = await sheet('invo'); if (m.contenido !== true || f.contenido === true) throw new Error(`the agents' Contenido access is wrong: marketing ${m.contenido}, finance ${f.contenido}`);
      return `note ${note} · agent 403 · approve 409 → 200 · change → revisión · file kept · Marketing has the tool, Finanzas does not`;
    });
    await step('server: Analíticas — «Comprobar conexión», the daily photo, the figures on the API, the indicators, and the token nowhere', async () => { // V4.7 (F2), against the fake Graph above
      const call = async (m, p) => { const r = await fetch(base + p, { method: m }); const t = await r.text(); return { status: r.status, text: t, ...(() => { try { return JSON.parse(t); } catch { return {}; } })() }; };
      const s0 = await call('POST', '/api/contenido/meta/sincronizar');
      if (s0.status !== 200 || !s0.ok || s0.meta.cuentas.length !== 2 || s0.meta.token.tipo !== 'SYSTEM_USER' || s0.meta.token.faltan.length) throw new Error('sincronizar: ' + s0.text.slice(0, 200));
      const up = await call('POST', '/api/contenido/analiticas/actualizar?todas=1'); if (up.status !== 202) throw new Error('actualizar: ' + up.status + ' ' + up.text.slice(0, 120));
      let an = null; for (let i = 0; i < 60; i++) { an = await call('GET', '/api/contenido/analiticas?dias=30'); if (!an.actualizando && an.serie?.length) break; await new Promise(r => setTimeout(r, 250)); }
      if (!an || an.actualizando || an.serie.length !== 2) throw new Error('the photo did not arrive: ' + (an ? an.serie?.length + ' rows, actualizando ' + an.actualizando : 'none'));
      const ig = an.serie.find(f => f.red === 'instagram'); if (!ig || ig.seguidores !== 1200 || ig.alcance !== 100) throw new Error('instagram row: ' + JSON.stringify(ig));
      if (an.publicaciones.length !== 1 || an.publicaciones[0].tipo !== 'reel' || an.publicaciones[0].interacciones !== 42) throw new Error('publications: ' + JSON.stringify(an.publicaciones));
      if (!graphVistos.length || graphVistos.some(v => !v.token)) throw new Error('a call went to Graph with no token');
      const dir = path.join(sandbox, 'data', 'contenido'); const todo = (function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); })(dir).map(f => fs.readFileSync(f, 'utf8')).join('\n') + an.text + s0.text;
      if (todo.includes(TOKEN_FALSO) || todo.includes('check-token-de-pagina')) throw new Error('a token reached disk or the API');
      const ind = await call('POST', '/api/contenido/analiticas/indicadores'); if (ind.status !== 200 || ind.creados.length !== 2) throw new Error('indicadores: ' + ind.text.slice(0, 120));
      const biz = await call('GET', '/api/business'); const k = biz.kpis.find(x => x.id === 'meta_seguidores'); if (!k || !(k.value > 0)) throw new Error('followers did not reach «Cómo va el negocio»: ' + JSON.stringify(k));
      const again = await call('POST', '/api/contenido/analiticas/indicadores'); if (again.creados.length) throw new Error('the indicators were created twice');
      for (const bad of ['/api/contenido/miniatura/0123456789abcdef0123', '/api/contenido/miniatura/..%2F..%2Fdata%2Ftasks', '/api/contenido/miniatura/AAAAAAAAAAAAAAAAAAAA']) if ((await call('GET', bad)).status === 200) throw new Error('a thumbnail route answered for ' + bad);
      const st = await call('GET', '/api/status'); const red = st.checks.find(c => c.id === 'redes'); if (!red || red.state !== 'ok') throw new Error('the health row for Meta: ' + JSON.stringify(red));
      return `2 accounts · token SYSTEM_USER, no missing permissions · photo: IG ${ig.seguidores} followers, ${an.publicaciones.length} reel · followers in the business board (${k.value}) · no token on disk or in any answer · thumbnail routes shut · health «Redes» ok`;
    });
    await step('server: the Estudio queues a job, a finished one reaches its task, uploads, zips, undoes (free engine only)', async () => {
      const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${p} ${r.status} ${j.error}`); return j; };
      const cat = await (await fetch(base + '/api/media/models')).json(); if (cat.models.length < 30 || !cat.engines.some(e => e.id === 'higgsfield')) throw new Error('catalog: ' + cat.models.length);
      const tf = path.join(sandbox, 'data', 'tasks.json'); let list = []; try { list = JSON.parse(fs.readFileSync(tf, 'utf8')); } catch {}
      list.push({ id: 'tkstudio1', dept: 'marketing', agent: 'gfx', title: 'Post con imagen', text: 'x', state: 'done', result: 'Aquí va:\n⏳ Estudio: fondo (trabajo PLACEHOLDER)\nFin.', doneAt: Date.now(), addedAt: Date.now() }); fs.mkdirSync(path.dirname(tf), { recursive: true }); fs.writeFileSync(tf, JSON.stringify(list));
      const { job } = await post('/api/media/jobs', { model: 'prueba', prompt: 'fondo naranja', n: 2, by: 'agent', agent: 'gfx', task: 'tkstudio1', wait: 8000 });
      if (job.state !== 'done' || job.items.length !== 2) throw new Error('job: ' + JSON.stringify(job).slice(0, 120));
      await new Promise(r => setTimeout(r, 300));
      const t = JSON.parse(fs.readFileSync(tf, 'utf8')).find(x => x.id === 'tkstudio1'); if (!t || !/Del Estudio[\s\S]*!\[fondo naranja\]\(\/media\//.test(t.result)) throw new Error('not added to the task: ' + (t && t.result.slice(-120)));
      const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAYAAAC56t6BAAAADklEQVR4nGNgYGD4z4ADAAMFAAHiJVjLAAAAAElFTkSuQmCC';
      const { item } = await post('/api/media/upload', { name: 'logo.png', data: 'data:image/png;base64,' + png });
      const z = await fetch(base + '/api/media/zip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: [item.file, ...job.items] }) });
      if (z.headers.get('content-type') !== 'application/zip') throw new Error('zip');
      const d = await (await fetch(base + '/api/media/item/' + encodeURIComponent(item.file), { method: 'DELETE' })).json(); await post('/api/media/restore', d.undo);
      const rg = await fetch(base + '/media/' + job.items[0].split('/').map(encodeURIComponent).join('/'), { headers: { range: 'bytes=0-9' } }); if (rg.status !== 206) throw new Error('range ' + rg.status);
      // V4.6: folders — made with the selected files, a generation inside one lands in it, removing it keeps the files
      const fd = await post('/api/media/folders', { name: 'Logos del check', files: [item.file] }); if (fd.moved !== 1) throw new Error('folder: ' + JSON.stringify(fd).slice(0, 120));
      const { job: j2 } = await post('/api/media/jobs', { model: 'prueba', prompt: 'dentro de la carpeta', n: 1, folder: fd.folder.id, wait: 8000 });
      const lib = await (await fetch(base + '/api/media')).json(), inF = lib.items.filter(x => x.folder === fd.folder.id).map(x => x.file);
      if (!inF.includes(item.file) || !inF.includes(j2.items[0]) || lib.folders.find(f => f.id === fd.folder.id)?.n !== 2) throw new Error('folder contents: ' + JSON.stringify(inF));
      const rm = await (await fetch(base + '/api/media/folders/' + fd.folder.id, { method: 'DELETE' })).json(); if (rm.freed !== 2) throw new Error('remove folder: ' + JSON.stringify(rm));
      return `${cat.models.length} models · job → task · upload · ZIP · undo · ranges · folders`;
    });
    await step('server: rejects an empty task', async () => { const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"dept":"sales","text":""}' }); if (r.status !== 400) throw new Error('status ' + r.status); });
    if (LIVE) {
      await step('live: Claude routes a task', async () => {
        const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'emails', text: 'reply to a client asking when their September report will arrive' }) });
        if (!r.ok) throw new Error((await r.json()).error); const t = await r.json(); globalThis.__t = t; return `${t.agent} · ${t.title}`;
      });
      await step('live: the agent delivers and the note is saved', async () => {
        const t = globalThis.__t; if (!t) throw new Error('no task'); const r = await fetch(`${base}/api/tasks/${t.id}/run`, { method: 'POST' });
        if (!r.ok) throw new Error((await r.json()).error); const d = await r.json(); if (d.error) throw new Error(d.result);
        const notePath = path.join(cfg.brainPath, 'Agents Office', d.note + '.md'); if (!fs.existsSync(notePath)) throw new Error('note not written: ' + notePath);
        return `${d.result.length} chars · read ${d.read.join(', ')} · ${d.note}.md`;
      });
      await step('live: a two-minute routine fires on the server, runs and lands', async () => {
        const r = await fetch(base + '/api/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'emails', text: 'every 2 minutes, list what is in the inbox that needs me today' }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error); const id = j.routine.id;
        try {
          if (!j.routine.nextAt || j.routine.desc !== 'cada 2 min') throw new Error('routine wrong: ' + JSON.stringify(j.routine));
          let task = null;
          for (let i = 0; i < 100 && !(task && task.state !== 'next' && task.state !== 'doing'); i++) { await new Promise(r => setTimeout(r, 3000)); task = (await (await fetch(base + '/api/tasks')).json()).find(t => t.routine === id); }
          if (!task) throw new Error('the routine never fired'); if (task.state === 'next' || task.state === 'doing') throw new Error('the routine fired but did not finish in time');
          if (task.by !== 'routine' || task.error) throw new Error('task: ' + task.state + ' ' + (task.result || '').slice(0, 120));
          return `${task.agent} · ${task.title} · ${task.state}${task.state === 'waiting' ? ' for the OK' : ''} · ${task.result.length} chars`;
        } finally { await fetch(`${base}/api/routines/${id}`, { method: 'DELETE' }); }
      });
      await step('live: a task set to Opus runs on Opus and says so', async () => {
        const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'sales', text: 'one line: what should the next follow-up to a quiet lead say', model: 'opus' }) });
        if (!r.ok) throw new Error((await r.json()).error); const t = await r.json(); if (t.model !== 'opus') throw new Error('task.model ' + t.model);
        const d = await (await fetch(`${base}/api/tasks/${t.id}/run`, { method: 'POST' })).json(); if (d.error) throw new Error(d.result);
        if (d.modelUsed !== 'opus' || d.modelFrom !== 'task' || !/opus/.test(String(d.modelId))) throw new Error(`ran on ${d.modelId} (${d.modelUsed} from ${d.modelFrom})`);
        const u = await (await fetch(base + '/api/usage')).json(); if (!u.ok) throw new Error('usage after a run');
        return `${d.agent} · ${d.modelId} · from the task · gauge ${u.source}`;
      });
      await step('live: a task scheduled 75 s ahead fires on its minute and lands; a routine from a date waits for it', async () => { // V3.2.1
        const at = Date.now() + 75000;
        const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'emails', text: 'list what is in the inbox that needs me today', at }) });
        const t = await r.json(); if (!r.ok) throw new Error(t.error); if (t.state !== 'scheduled' || t.dueAt !== at) throw new Error('not scheduled: ' + JSON.stringify({ state: t.state, dueAt: t.dueAt }));
        const start = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
        const rr = await fetch(base + '/api/routines', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'emails', text: 'triage the inbox', when: { kind: 'weekdays', at: '08:00', start } }) });
        const j = await rr.json(); if (!rr.ok) throw new Error(j.error);
        try {
          if (!j.routine.nextAt || new Date(j.routine.nextAt).toISOString().slice(0, 10) < start) throw new Error('routine fires before its start: ' + new Date(j.routine.nextAt));
          let task = null;
          for (let i = 0; i < 100 && !(task && task.state !== 'scheduled' && task.state !== 'next' && task.state !== 'doing'); i++) { await new Promise(r => setTimeout(r, 3000)); task = (await (await fetch(base + '/api/tasks')).json()).find(x => x.id === t.id); }
          if (!task || task.state === 'scheduled') throw new Error('the scheduled task never fired'); if (task.state === 'next' || task.state === 'doing') throw new Error('fired but did not finish in time');
          if (task.error) throw new Error('task failed: ' + task.result.slice(0, 120));
          return `${task.agent} · ${task.title} · ${task.state}${task.state === 'waiting' ? ' for the OK' : ''} · routine "${j.routine.desc}" next ${new Date(j.routine.nextAt).toDateString()}`;
        } finally { await fetch(`${base}/api/routines/${j.routine.id}`, { method: 'DELETE' }); }
      });
      await step('live: a team task — the lead plans, the desks work at once, the lead writes the final', async () => {
        const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'marketing', text: 'as a team, give me three angles for a reel about inbox overload: for each one a hook line and a two-sentence caption', team: true }) });
        if (!r.ok) throw new Error((await r.json()).error); const t = await r.json();
        if (!t.team || t.agent !== 'mlead') throw new Error('not a team task for the lead: ' + JSON.stringify({ team: t.team, agent: t.agent }));
        const d = await (await fetch(`${base}/api/tasks/${t.id}/run`, { method: 'POST' })).json(); if (d.error) throw new Error(d.result);
        const ps = d.team?.pieces || []; if (ps.length < 2) throw new Error('fewer than two pieces: ' + JSON.stringify(d.team));
        if (new Set(ps.map(p => p.agent)).size !== ps.length) throw new Error('a desk got two pieces');
        if (!ps.every(p => p.state === 'done' && p.result)) throw new Error('a piece did not finish: ' + JSON.stringify(ps.map(p => [p.agent, p.state])));
        if (!/Team:/i.test(d.result)) throw new Error('the final has no Team line');
        const note = fs.readFileSync(path.join(cfg.brainPath, 'Agents Office', d.note + '.md'), 'utf8'); if (!/^team: /m.test(note) || !/## Team/.test(note)) throw new Error('the note does not carry the team');
        return `${ps.map(p => p.agent).join(' + ')} → ${d.agent} · ${d.result.length} chars · ${(d.team.messages || []).length} notes between them · ${d.note}.md`;
      });
      await step('live: an agent drives the owner\'s Chrome', async () => {
        const r = await fetch(base + '/api/tasks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dept: 'ops', text: 'Open https://example.com in the browser and tell me the exact page heading and where its one link points. Then close the tab.' }) });
        if (!r.ok) throw new Error((await r.json()).error); const t = await r.json();
        const d = await (await fetch(`${base}/api/tasks/${t.id}/run`, { method: 'POST' })).json(); if (d.error) throw new Error(d.result);
        if (!(d.tools || []).includes('chrome')) throw new Error('the browser was not used (tools: ' + (d.tools || []).join(' ') + '): ' + d.result.slice(0, 200));
        if (!/example domain/i.test(d.result)) throw new Error('the heading is not in the result: ' + d.result.slice(0, 200));
        return `${d.agent} · used ${d.used.join(', ')} · "${d.result.match(/example domain/i)[0]}"`;
      });
      await step('live: chat answers in persona', async () => {
        const r = await fetch(base + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ agent: 'lexi', text: 'what is our proposal win rate?' }) });
        if (!r.ok) throw new Error((await r.json()).error); const j = await r.json(); if (!j.reply) throw new Error('empty reply'); return j.reply.slice(0, 80).replace(/\n/g, ' ');
      });
      if (chromium) await step('live: the whole flow in a browser', async () => {
        let browser; try { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] }); } catch { browser = await chromium.launch({ channel: 'chrome' }); }
        try {
          const page = await browser.newPage({ viewport: { width: 1512, height: 900 } });
          const errs = []; page.on('pageerror', e => errs.push(e.message));
          await page.goto(base + '/'); await page.waitForTimeout(3500);
          const mode = await page.evaluate(() => document.querySelector('.tp-mode').textContent); if (!/LIVE/.test(mode)) throw new Error('panel not live: ' + mode);
          const before = await page.evaluate(() => window.CC.brain.nodes.length);
          const known = await page.evaluate(() => window.CC.tasks.tasks.filter(t => t.live).map(t => t.id));
          await page.click('.tp-dd'); await page.click('.tp-menu button[data-k="marketing"]');
          await page.fill('.tp-in', 'write three hook lines for a reel about why most businesses ignore their inbox'); await page.keyboard.press('Enter');
          await page.waitForFunction(() => /Agregado|No se agregó/i.test(document.querySelector('.tp-hint').textContent), { timeout: 150000 });
          const hint = await page.evaluate(() => document.querySelector('.tp-hint').textContent); if (!/Agregado/.test(hint)) throw new Error(hint);
          const mine = await page.evaluate(k => window.CC.tasks.tasks.find(t => t.live && !k.includes(t.id))?.id, known); if (!mine) throw new Error('the new task is not in the panel');
          await page.waitForFunction(id => { const t = window.CC.tasks.tasks.find(x => x.id === id); return t && t.state === 'done'; }, mine, { timeout: 240000 });
          const done = await page.evaluate(id => { const t = window.CC.tasks.tasks.find(x => x.id === id); return { error: t.error, note: t.note, read: t.read }; }, mine);
          if (done.error) throw new Error('task failed');
          await page.waitForTimeout(2500);
          await page.click(`.tp-row[data-id="${mine}"]`); await page.waitForTimeout(2500);
          const card = await page.evaluate(n => [...document.querySelectorAll('.m-file')].some(e => e.textContent.includes(n + '.md')), done.note); if (!card) throw new Error('deliverable card not in the chat');
          const after = await page.evaluate(() => window.CC.brain.nodes.length);
          const inGraph = await page.evaluate(n => window.CC.brain.nodes.some(x => x.id === n), done.note); // a second run on the same day rewrites the same note, so the count may not grow
          if (after < before || !inGraph) throw new Error(`the new note is not in the brain graph (${before} → ${after}, ${done.note})`);
          if (errs.length) throw new Error(errs[0]);
          return `${hint.trim().slice(0, 50)} · ${done.note}.md in the chat and in the graph · brain ${before} → ${after} notes`;
        } finally { await browser.close(); }
      });
    } else ok('live: skipped', 'set CHECK_LIVE=1 to route one task and one chat through Claude');
  }
  srv.kill(); graphStub.cerrar();
  setTimeout(() => { try { fs.rmSync(sandbox, { recursive: true, force: true }); } catch {} }, 500); // the throwaway copy goes when the server has let go of it
}

/* ---------- summary ---------- */
const fails = results.filter(r => !r[0]);
console.log(`\n${fails.length ? '✗' : '✓'} ${results.length - fails.length}/${results.length} checks passed${fails.length ? ' — ' + fails.map(f => f[1]).join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
