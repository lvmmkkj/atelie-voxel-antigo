// node core.test.js
const assert = require('assert'), C = require('./core.js');
assert.deepStrictEqual(Object.values(C.CATEGORIES).flat().sort(), Object.keys(C.TEMPLATES).sort());
const model = { name: 'Teste Á', res: 2, cubes: [...Object.keys(C.TEMPLATES).filter(n => !C.CATEGORIES.Realistas.includes(n) && !C.CATEGORIES.HD.includes(n)).map(n => C.TEMPLATES[n]), ...Object.values(C.PRIMITIVES)].flatMap(f => f()) };
model.cubes.forEach(c => C.syncFaces(c, model.res));
const a = C.pack(model.cubes);
const used = new Set();
for (const faces of Object.values(a.uv)) for (const [x, y, w, h] of Object.values(faces)) {
  assert(x + w <= a.W && y + h <= a.H);
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { assert(!used.has(j * a.W + i), 'sobreposição no atlas'); used.add(j * a.W + i); }
}
const bb = JSON.parse(C.bbmodel(model, a, 'data:,'));
assert.strictEqual(bb.elements.length, model.cubes.length);
const geo = JSON.parse(C.bedrock(model, a))['minecraft:geometry'][0];
assert.strictEqual(geo.bones.reduce((s, b) => s + b.cubes.length, 0), model.cubes.length);
const names = geo.bones.map(b => b.name);
for (const b of Object.keys(JSON.parse(C.animation(model)).animations['animation.teste_a.idle'].bones)) assert(names.includes(b));
for (const e of JSON.parse(C.javaModel(model, a).json).elements) for (const v of [...e.from, ...e.to]) assert(v >= -16 && v <= 32);
assert(C.obj(model, a).includes('\nf '));
const back = C.parse(C.serialize(model));
assert.deepStrictEqual(back.cubes[0].faces.north.d, model.cubes[0].faces.north.d);
assert.throws(() => C.parse('{"cubes":1}'));
const m = C.mirror(model.cubes[0]);
assert.strictEqual(m.from[0], -(model.cubes[0].from[0] + model.cubes[0].size[0]));
require('fs').writeFileSync(process.argv[2] || require('os').tmpdir() + '/estudio.zip', C.zip({ 'a.txt': 'oi', 'pasta/b.bin': new Uint8Array([1, 2, 3]) }));
const two = [C.cube({ from: [0, 0, 0], size: [2, 2, 2] }), C.cube({ from: [2, 0, 0], size: [2, 2, 2] })];
C.scale(two, 2);
assert.deepStrictEqual([two[0].from[0], two[1].from[0], two[0].size[0]], [-2, 2, 4]);
const art = new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 255, 255]); // 2x2
assert.strictEqual(C.voxelize(art, 2, 2).length, 2);
// a importacao aceita ate 1000 cubos, e o catalogo inteiro junto passa disso
assert.throws(() => C.fromBbmodel({ ...bb, elements: Array(1001).fill(bb.elements[0]) }, []), /1000/);
const tex = { w: a.W, h: a.H, d: a.data }, imported = C.fromBbmodel({ ...bb, elements: bb.elements.slice(0, 1000) }, [tex]);
assert.strictEqual(imported.length, Math.min(1000, model.cubes.length));
assert.deepStrictEqual(imported[0].faces.north.d, model.cubes[0].faces.north.d);
assert.strictEqual(imported[0].part, model.cubes[0].part);
assert.throws(() => C.fromBbmodel({}, []));
const fxc = [C.cube({ fx: { type: 'rainbow', speed: 1 }, anim: { type: 'orbit', speed: 1 } })];
C.syncFaces(fxc[0], 1);
assert.strictEqual(C.atlasStrip(fxc).H, C.pack(fxc).W * C.FRAMES);
assert.notDeepStrictEqual(C.pack(fxc, 0).data, C.pack(fxc, 0.5).data);
for (const t of ['rainbow', 'glow', 'wave', 'shine', 'stars', 'blink', 'none']) assert.strictEqual(C.effect(fxc[0].faces.north.d, 4, 4, t, 0.7).length, 64);
const S = require('./scenes.js'), one = S.world();
one.set(0, 0, 0, 'stone'); assert.strictEqual(S.mesh(one).length, 6 * 6 * 6);
one.set(1, 0, 0, 'stone'); assert.strictEqual(S.mesh(one).length, 10 * 6 * 6);
for (const p of S.SCENES.filter(p => p.sky)) { const b = S.build(p); assert(b.vertices.length > 1000 && b.vertices.every(Number.isFinite), p.name); }
console.log('ok', model.cubes.length, 'peças, atlas', a.W);

// Os realistas têm muitas peças: cada um, sozinho, cabe no limite de importação e exporta.
for (const n of C.CATEGORIES.Realistas) {
  const m = { name: n, res: 2, cubes: C.TEMPLATES[n]() };
  assert(m.cubes.length <= 300, n + ': peças demais');
  m.cubes.forEach(c => C.syncFaces(c, m.res));
  const atlas = C.pack(m.cubes);
  for (const e of JSON.parse(C.javaModel(m, atlas).json).elements) for (const v of [...e.from, ...e.to]) assert(v >= -16 && v <= 32, n + ': fora do limite Java');
}

// todo modelo pronto cabe no limite de envio ao Yin Client (200 peças), menos os realistas, que já eram maiores
for (const n of Object.keys(C.TEMPLATES).filter(n => !C.CATEGORIES.Realistas.includes(n))) assert(C.TEMPLATES[n]().length <= 200, n + ': peças demais');

// HD: cabem no client, e o topo afinado chega nele e sobrevive ao salvar
for (const n of C.CATEGORIES.HD) {
  const m = { name: n, res: 2, cubes: C.TEMPLATES[n]() };
  m.cubes.forEach(c => C.syncFaces(c, m.res));
  C.pack(m.cubes);
  assert(C.yinPieces(m).flatMap(p => p.q.flat()).every(Number.isFinite), n);
  assert.deepStrictEqual(C.parse(C.serialize(m)).cubes[0].top, m.cubes[0].top);
}
{
  const c = C.cube({ part: 'head', from: [0, 0, 0], size: [2, 2, 2], top: [0, 0, 0, 0] });
  C.syncFaces(c, 1);
  const top = C.yinPieces({ cubes: [c] })[0].q.flatMap(q => [1, 4, 7, 10].map(i => q.slice(i, i + 3))).filter(p => p[1] === 22);
  assert.strictEqual(new Set(top.map(String)).size, 1, 'topo afinado chega no envio');
}

{ // construir: cubo colado na face e par espelhado
  const assert = require('assert'), p = C.cube({ from: [2, 10, 0], size: [2, 2, 2] });
  assert.deepStrictEqual(C.attach(p, 'east', 0.5, 0.5, 1).from, [4, 10.5, 0.5]);
  assert.deepStrictEqual(C.attach(p, 'up', 0.5, 0.5, 2).from, [2, 12, 0]);
  const t = C.mirror(p), id = t.id; p.from[0] = 6;
  C.reflect(p, t);
  assert.ok(t.id === id && t.twin === p.id && t.from[0] === -8);
}

// quadros-chave: interpolacao, repeticao, espelho, salvar e exportar
{
  const C = require('./core.js'), assert = require('assert');
  const k = (t, y, ease = 'linear') => ({ t, rot: [0, y, 0], pos: [0, 0, 0], scale: 1, ease });
  assert.strictEqual(C.sample([k(0, 0), k(1, 40)], 0.5).rot[1], 20);
  assert.strictEqual(C.sample([k(0, 0, 'step'), k(1, 40)], 0.9).rot[1], 0);
  assert.strictEqual(C.animAt({ len: 2, loop: 'pingpong' }, 3), 1);
  const cubes = [C.cube({ layer: 'asa', from: [1, 20, 2], size: [4, 4, 1] }), C.cube({ layer: 'asa', from: [-5, 20, 2], size: [4, 4, 1] })];
  const m = { name: 't', res: 1, cubes, rig: { asa: { mirror: true } }, anims: [{ name: 'voar', len: 1, loop: 'loop', tracks: { asa: [k(0, 0), k(1, 40)] } }] };
  cubes.forEach(c => C.syncFaces(c, 1));
  assert.strictEqual(C.pose(m, m.anims[0], cubes[1], 0.5).rot[1], -20);
  assert.strictEqual(C.parse(C.serialize(m)).anims[0].tracks.asa.length, 2);
  const atlas = C.pack(cubes), geo = JSON.parse(C.bedrock(m, atlas))['minecraft:geometry'][0].bones.map(b => b.name);
  const anim = JSON.parse(C.animation(m)).animations['animation.t.voar'];
  assert.ok(Object.keys(anim.bones).length === 2 && Object.keys(anim.bones).every(b => geo.includes(b)));
  const bb = JSON.parse(C.bbmodel(m, atlas, ''));
  assert.strictEqual(Object.keys(bb.animations[0].animators).length, 2);
  console.log('ok quadros-chave');
}
