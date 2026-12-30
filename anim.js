// Editor de animacoes por quadros-chave, imagem de referencia, video e copiar/colar pecas.
let tlAnim = 0, tlHead = 0, tlPlaying = false, tlFrom = 0, tlKey = null, keyClip = null, cubeClip = null, lastPose = '';
const anims = () => (model.anims ||= []), current = () => anims()[tlAnim] || anims()[0];
const tlOpen = () => !$('timeline').classList.contains('hide');
const layer = () => { const c = selected(); return c ? C.layerOf(c) : null; };
const newAnim = name => ({ name, len: 2, loop: 'loop', tracks: {} });
const snapT = t => Math.round(Math.max(0, Math.min(current().len, t)) * 20) / 20;
const keysOf = l => current()?.tracks[l] || [];
const keyAt = (l, t) => keysOf(l).find(k => Math.abs(k.t - t) < 0.026);

// pose de cada peca no quadro que esta na tela
poseOf = c => {
  const a = current();
  if (!a || tab !== 'model') return null;
  const t = tlOpen() ? tlHead : animate ? C.animAt(a, performance.now() / 1000) : 0;
  return C.pose(model, a, c, t);
};
renameTracks = (from, to) => {
  for (const a of anims()) if (a.tracks[from]) { a.tracks[to] = a.tracks[from]; delete a.tracks[from]; }
  if (model.rig?.[from]) { model.rig[to] = model.rig[from]; delete model.rig[from]; }
};

function commit(fn) { // uma mudanca com desfazer
  checkpoint();
  if (!current()) anims().push(newAnim('animacao'));
  fn(current());
  autosave(); renderTL();
}
function writeKey(a, l, k) {
  const keys = (a.tracks[l] ||= []), i = keys.findIndex(o => Math.abs(o.t - k.t) < 0.026);
  if (i < 0) keys.push(k); else keys[i] = k;
  keys.sort((x, y) => x.t - y.t);
}
const keyNow = l => { const s = C.sample(keysOf(l), tlHead); return { t: tlHead, rot: [...s.rot], pos: [...s.pos], scale: s.scale, ease: keyAt(l, tlHead)?.ease || 'smooth' }; };

const PRESETS = { // [fracao da duracao, girar, mover, tamanho]
  flap: [[0, [0, 0, 0]], [0.5, [0, -40, 0]], [1, [0, 0, 0]]],
  bob: [[0, 0, [0, 0, 0]], [0.5, 0, [0, 1.5, 0]], [1, 0, [0, 0, 0]]],
  spin: [[0, [0, 0, 0]], [1, [0, 360, 0]]],
  pulse: [[0, 0, 0, 1], [0.5, 0, 0, 1.2], [1, 0, 0, 1]],
};

function renderTL() {
  if (!tlOpen()) return;
  const a = current();
  $('tlAnim').replaceChildren(...anims().map((x, i) => new Option(x.name, i)));
  if (a) { $('tlAnim').value = anims().indexOf(a); $('tlLen').value = a.len; $('tlLoop').value = a.loop; tlHead = Math.min(tlHead, a.len); }
  const names = [...new Set(model.cubes.map(C.layerOf))], len = a?.len || 2, sel_ = layer();
  const lane = (l, ruler) => {
    const el = document.createElement('div');
    el.className = 'lane';
    const at = e => { const r = el.getBoundingClientRect(); return snapT((e.clientX - r.left) / r.width * len); };
    if (ruler) for (let s = 0; s <= len; s += len > 10 ? 5 : len > 4 ? 1 : 0.5) { const m = document.createElement('small'); m.textContent = s + 's'; m.style.left = s / len * 100 + '%'; el.append(m); }
    else for (const k of keysOf(l)) {
      const d = document.createElement('i');
      d.style.left = k.t / len * 100 + '%';
      d.classList.toggle('on', tlKey === k);
      d.onpointerdown = e => { // clicar escolhe; arrastar muda o tempo
        e.stopPropagation(); selectLayer(l); tlKey = k; seek(k.t);
        let moved = false;
        const move = ev => { const t = at(ev); if (t === k.t || keyAt(l, t)) return; if (!moved) { checkpoint(); moved = true; } k.t = t; keysOf(l).sort((x, y) => x.t - y.t); d.style.left = t / len * 100 + '%'; tlHead = t; updatePose(); };
        const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (moved) autosave(); renderTL(); };
        addEventListener('pointermove', move); addEventListener('pointerup', up);
      };
      el.append(d);
    }
    el.append(document.createElement('u'));
    el.onpointerdown = e => { // clicar e arrastar na faixa leva a agulha
      if (l) selectLayer(l);
      tlKey = null; seek(at(e));
      const move = ev => seek(at(ev)), up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); renderTL(); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    };
    return el;
  };
  const row = (label, l, ruler) => {
    const r = document.createElement('div'), s = document.createElement('span');
    r.className = 'tlrow' + (l && l === sel_ ? ' on' : ''); s.textContent = s.title = label;
    if (l) s.onclick = () => { selectLayer(l); renderTL(); };
    r.append(s, lane(l, ruler));
    return r;
  };
  $('tlTracks').replaceChildren(row('Tempo', null, true), ...names.map(l => row(l, l)));
  updatePose();
}
function selectLayer(l) {
  if (layer() === l) return;
  sel = model.cubes.find(c => C.layerOf(c) === l)?.id || null;
  ui();
}
function seek(t) { tlHead = t; tlPlaying = false; $('tlPlay').textContent = '▶ Tocar'; updatePose(); }
function updatePose() {
  const l = layer(), s = C.sample(keysOf(l), tlHead), len = current()?.len || 2;
  $('tlTime').textContent = tlHead.toFixed(2) + ' s';
  for (const u of document.querySelectorAll('.lane u')) u.style.left = tlHead / len * 100 + '%';
  $('tlLayer').textContent = l || 'Escolha uma camada';
  const values = { rot: s.rot, pos: s.pos, pivot: l ? C.layerPivot(model, l) : [0, 0, 0] };
  for (const g of document.querySelectorAll('#tlPose .xyz[data-f]')) g.querySelectorAll('input').forEach((inp, i) => { if (inp !== document.activeElement) inp.value = +values[g.dataset.f][i].toFixed(2); });
  if ($('tlScale') !== document.activeElement) $('tlScale').value = +s.scale.toFixed(2);
  $('tlEase').value = (tlKey || keyAt(l, tlHead))?.ease || 'smooth';
  $('tlMirror').checked = !!model.rig?.[l]?.mirror;
}
(function tick() {
  requestAnimationFrame(tick);
  const a = current();
  if (tlPlaying && a) { tlHead = C.animAt(a, (performance.now() - tlFrom) / 1000); updatePose(); if ((a.loop === 'once' || a.loop === 'hold') && tlHead >= a.len) seek(a.len); }
})();

const needLayer = () => { const l = layer(); if (!l) say('Escolha uma camada primeiro.'); return l; };
for (const g of document.querySelectorAll('#tlPose .xyz[data-f]')) g.querySelectorAll('input').forEach((inp, i) => (inp.onchange = () => {
  const l = needLayer(), v = parseFloat(inp.value) || 0;
  if (!l) return;
  commit(a => {
    if (g.dataset.f === 'pivot') { const p = [...C.layerPivot(model, l)]; p[i] = v; ((model.rig ||= {})[l] ||= {}).pivot = p; return; }
    const k = keyNow(l); k[g.dataset.f][i] = v; writeKey(a, l, k); // mexer ja cria o quadro
  });
}));
$('tlScale').onchange = e => { const l = needLayer(); if (l) commit(a => { const k = keyNow(l); k.scale = Math.max(0, parseFloat(e.target.value) || 0); writeKey(a, l, k); }); };
$('tlMirror').onchange = e => { const l = needLayer(); if (l) commit(() => (((model.rig ||= {})[l] ||= {}).mirror = e.target.checked)); };
$('tlAdd').onclick = () => { const l = needLayer(); if (l) commit(a => writeKey(a, l, keyNow(l))); };
$('tlDel').onclick = () => { const l = needLayer(), k = l && (tlKey || keyAt(l, tlHead)); if (k) commit(a => { a.tracks[l] = a.tracks[l].filter(o => o !== k && o.t !== k.t); tlKey = null; }); };
$('tlCopy').onclick = () => { const l = needLayer(); if (l) { keyClip = keyNow(l); say('Pose copiada.'); } };
$('tlPaste').onclick = () => { const l = needLayer(); if (l && keyClip) commit(a => writeKey(a, l, { ...structuredClone(keyClip), t: tlHead })); };
$('tlEase').onchange = e => { const l = needLayer(), t = tlKey?.t ?? tlHead; if (l && keyAt(l, t)) commit(() => (keyAt(l, t).ease = e.target.value)); };
$('tlPreset').onchange = e => {
  const l = needLayer(), p = PRESETS[e.target.value];
  e.target.value = '';
  if (l && p) commit(a => (a.tracks[l] = p.map(([f, rot, pos, scale]) => ({ t: +(f * a.len).toFixed(2), rot: [...(rot || [0, 0, 0])], pos: [...(pos || [0, 0, 0])], scale: scale || 1, ease: p.length > 2 ? 'smooth' : 'linear' }))));
};
$('tlPlay').onclick = () => {
  if (tlPlaying || !current()) return seek(tlHead);
  tlPlaying = true; tlFrom = performance.now() - (tlHead >= current().len ? 0 : tlHead) * 1000; $('tlPlay').textContent = '❚❚ Pausar';
};
$('tlAnim').onchange = e => { tlAnim = +e.target.value; tlKey = null; seek(0); renderTL(); };
$('tlNew').onclick = () => { const n = prompt('Nome da animação:', 'animacao ' + (anims().length + 1)); if (n) commit(() => { anims().push(newAnim(n.slice(0, 30))); tlAnim = anims().length - 1; }); };
$('tlCopyAnim').onclick = () => commit(a => { anims().push({ ...structuredClone(a), name: a.name + ' 2' }); tlAnim = anims().length - 1; });
$('tlName').onclick = () => { const n = current() && prompt('Nome da animação:', current().name); if (n) commit(a => (a.name = n.slice(0, 30))); };
$('tlDelAnim').onclick = () => { if (current() && confirm('Apagar esta animação?')) { commit(a => anims().splice(anims().indexOf(a), 1)); tlAnim = 0; renderTL(); } };
$('tlLen').onchange = e => commit(a => { // os quadros acompanham a nova duracao
  const len = Math.max(0.1, Math.min(60, parseFloat(e.target.value) || a.len));
  for (const keys of Object.values(a.tracks)) for (const k of keys) k.t = +(k.t / a.len * len).toFixed(3);
  a.len = len;
});
$('tlLoop').onchange = e => commit(a => (a.loop = e.target.value));
function openTL(on) {
  $('timeline').classList.toggle('hide', !on); document.body.classList.toggle('tl', on); $('tlBtn').classList.toggle('on', on);
  if (on) { if (!current()) anims().push(newAnim('animacao')); renderTL(); } else seek(0);
}
$('tlBtn').onclick = () => openTL(!tlOpen());
$('tlClose').onclick = () => openTL(false);
const baseUi = ui;
ui = function () { baseUi(); renderTL(); };
for (const id of ['tabModel', 'tabCape']) $(id).addEventListener('click', () => { if (tab === 'cape') openTL(false); });

// ---------- imagem de referencia ----------
$('refBtn').onclick = () => $('refFile').click();
$('refFile').onchange = e => { const f = e.target.files[0]; if (!f) return; URL.revokeObjectURL($('refImg').src); $('refImg').src = URL.createObjectURL(f); $('refBox').hidden = false; e.target.value = ''; };
$('refAlpha').oninput = e => ($('refImg').style.opacity = e.target.value);
$('refImg').style.opacity = 0.5;
$('refOff').onclick = () => ($('refBox').hidden = true);

// ---------- video da previa ----------
let recorder = null;
$('recBtn').onclick = () => {
  if (recorder) return recorder.stop();
  const chunks = [];
  recorder = new MediaRecorder(glc.captureStream(30), { mimeType: 'video/webm' });
  recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = async () => {
    recorder = null; $('recBtn').classList.remove('on');
    download(C.slug(model.name) + '.webm', new Uint8Array(await new Blob(chunks).arrayBuffer()), 'video/webm');
  };
  recorder.start(); $('recBtn').classList.add('on'); say('Gravando… clique em Vídeo de novo para parar.');
};

// ---------- atalhos: K cria quadro, Ctrl+C / Ctrl+V copiam pecas ----------
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]') || tab !== 'model') return;
  const k = e.key.toLowerCase(), c = selected();
  if (k === 'k' && !e.ctrlKey && tlOpen()) $('tlAdd').click();
  else if (e.ctrlKey && k === 'c' && c) { cubeClip = structuredClone(targets()); say(cubeClip.length + ' peça(s) copiada(s).'); }
  else if (e.ctrlKey && k === 'v' && cubeClip) {
    e.preventDefault(); checkpoint();
    const copies_ = cubeClip.map(o => Object.assign(structuredClone(o), { id: C.cube().id }));
    model.cubes.push(...copies_); sel = copies_[0].id;
    changed();
  }
});
