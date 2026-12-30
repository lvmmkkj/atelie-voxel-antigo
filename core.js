// Logica pura: geometria, textura, modelos prontos e exportacao. Roda no navegador e no Node (testes).
// Espaco igual ao do Blockbench: unidade = pixel da skin, y para cima, jogador olha para -Z, mao direita em +X.
(function (G) {
  const FACES = ['north', 'south', 'east', 'west', 'up', 'down'];
  const PARTS = { head: [0, 24, 0], body: [0, 24, 0], rightArm: [5, 22, 0], leftArm: [-5, 22, 0], rightLeg: [2, 12, 0], leftLeg: [-2, 12, 0], root: [0, 0, 0] };
  const SHADE = { north: 0.85, south: 0.85, east: 0.7, west: 0.7, up: 1, down: 0.55 };

  // cantos em ordem: cima-esq, cima-dir, baixo-dir, baixo-esq (vistos de fora)
  // top = [escala x, escala z, desvio x, desvio z] da face de cima (desvio em fracao do tamanho): faz cone, cupula, ponta
  const taper = (a, b, top) => p => {
    if (!top || p[1] !== b[1]) return p;
    const at = (i, s, o) => (a[i] + b[i]) / 2 + (p[i] - (a[i] + b[i]) / 2) * s + o * (b[i] - a[i]);
    return [at(0, top[0], top[2]), p[1], at(2, top[1], top[3])];
  };
  function corners(a, b, f, top) {
    const [x0, y0, z0] = a, [x1, y1, z1] = b;
    return {
      north: [[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]],
      south: [[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]],
      east: [[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]],
      west: [[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]],
      up: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
      down: [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]],
    }[f].map(taper(a, b, top));
  }

  function rotate(p, r, o) {
    let [x, y, z] = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
    const [a, b, c] = r.map(d => d * Math.PI / 180);
    [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
    [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
    [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
    return [x + o[0], y + o[1], z + o[2]];
  }

  // lado do cubo (para asas baterem espelhadas)
  const side = c => (c.from[0] + c.size[0] / 2 < 0 ? -1 : 1);

  function world(c, p, t, key) {
    let q = rotate(p, c.rot, c.pivot);
    const { type, speed, amp, phase = 0 } = c.anim, w = (t * speed + phase / 360) * Math.PI * 2;
    if (type === 'flap') q = rotate(q, [0, -side(c) * amp * (1 + Math.sin(w)) / 2, 0], c.pivot);
    if (type === 'sway') q = rotate(q, [amp * Math.sin(w), 0, 0], c.pivot);
    if (type === 'wag') q = rotate(q, [0, amp * Math.sin(w), 0], c.pivot);
    if (type === 'spin') q = rotate(q, [0, (t * speed * 360 + phase) % 360, 0], c.pivot);
    if (type === 'orbit') q = rotate(q, [0, (t * speed * 360 + phase) % 360, 0], [0, c.pivot[1], 0]);
    if (type === 'swing') q = rotate(q, [0, 0, amp * Math.sin(w)], c.pivot);
    if (type === 'pulse') q = q.map((v, i) => c.pivot[i] + (v - c.pivot[i]) * (1 + amp / 100 * Math.sin(w)));
    if (type === 'float') q = [q[0], q[1] + amp / 10 * Math.sin(w), q[2]];
    if (key) {
      q = rotate(q.map((v, i) => key.pivot[i] + (v - key.pivot[i]) * key.scale), key.rot, key.pivot).map((v, i) => v + key.pos[i]);
    }
    return q;
  }

  const to = c => c.from.map((v, i) => v + c.size[i]);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  function faceSize(c, f, res) {
    const [w, h, d] = c.size;
    const s = f === 'up' || f === 'down' ? [w, d] : f === 'east' || f === 'west' ? [d, h] : [w, h];
    return s.map(v => Math.min(256, Math.max(1, Math.round(v * res))));
  }

  function newFace(w, h, color) {
    const d = new Uint8ClampedArray(w * h * 4), [r, g, b] = hex(color);
    for (let i = 0; i < d.length; i += 4) d.set([r, g, b, 255], i);
    return { w, h, d };
  }

  // sombreado em faixas para os modelos prontos: claro em cima, escuro embaixo (linhas iguais, poucas peças na exportação)
  function shaded(w, h, color, f) {
    const face = newFace(w, h, color);
    for (let y = 0; y < h; y++) {
      let k = f === 'up' ? 1.06 : f === 'down' ? 0.86 : 1.12 - 0.26 * (h > 1 ? y / (h - 1) : 0.5);
      if (h > 3 && y === h - 1 && f !== 'up') k *= 0.82;
      for (let x = 0; x < w; x++) for (let i = 0; i < 3; i++) face.d[(y * w + x) * 4 + i] *= k;
    }
    return face;
  }

  // textura pintada (pelo, tecido, veludo, metal): ruido fixo, para sair igual toda vez
  function textura(face, kind, seed) {
    const { w, h, d } = face;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, r = Math.abs(Math.sin((x + 1) * 12.9898 + (y + 1) * 78.233 + seed * 37.719) * 43758.5453) % 1 - 0.5;
      const k = kind === 'pelo' ? 1 + r * 0.2 : kind === 'tecido' ? 1 + r * 0.08 + ((x + y) % 2 ? -0.05 : 0.04) :
        kind === 'veludo' ? 1.1 - 0.2 * (h > 1 ? y / (h - 1) : 0.5) + r * 0.07 : 1 + r * 0.06;
      const brilho = kind === 'metal' ? 0.5 * Math.max(0, Math.cos(((x + 0.5) / w - (y + 0.5) / h * 0.4) * 5 + seed)) ** 6 : 0;
      for (let n = 0; n < 3; n++) d[i + n] = d[i + n] * k + (255 - d[i + n] * k) * brilho;
    }
    return face;
  }

  // garante que cada face tem pixels do tamanho certo; redimensionar preserva a pintura
  function syncFaces(c, res) {
    c.faces = c.faces || {};
    for (const f of FACES) {
      const [w, h] = faceSize(c, f, res), old = c.faces[f];
      if (!old) c.faces[f] = c.tex ? textura(newFace(w, h, c.color), c.tex, FACES.indexOf(f) + c.from[0]) : c.shade ? shaded(w, h, c.color, f) : newFace(w, h, c.color);
      else if (old.w !== w || old.h !== h) {
        const d = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = (Math.floor(y * old.h / h) * old.w + Math.floor(x * old.w / w)) * 4;
          d.set(old.d.subarray(i, i + 4), (y * w + x) * 4);
        }
        c.faces[f] = { w, h, d };
      }
    }
  }

  let seq = 0;
  function cube(o = {}) {
    const c = Object.assign({ name: 'cubo', part: 'body', from: [-2, 14, 2], size: [4, 4, 1], rot: [0, 0, 0], color: '#8b7bff' }, o);
    c.id = 'c' + Date.now().toString(36) + (seq++);
    c.pivot = c.pivot || c.from.map((v, i) => v + c.size[i] / 2);
    c.anim = Object.assign({ type: 'none', speed: 1, amp: 20, phase: 0 }, o.anim);
    c.fx = Object.assign({ type: 'none', speed: 1 }, o.fx);
    delete c.faces;
    return c;
  }

  function mirror(c) {
    const m = JSON.parse(JSON.stringify({ ...c, faces: undefined }));
    m.from[0] = -(c.from[0] + c.size[0]);
    m.pivot[0] = -c.pivot[0];
    if (m.top) m.top[2] = -m.top[2];
    m.rot = [c.rot[0], -c.rot[1], -c.rot[2]];
    m.part = c.part.replace(/^(right|left)/, s => (s === 'right' ? 'left' : 'right'));
    m.id = cube().id;
    if (c.faces) {
      m.faces = {};
      for (const f of FACES) {
        const src = c.faces[f === 'east' ? 'west' : f === 'west' ? 'east' : f], d = new Uint8ClampedArray(src.d.length);
        for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++)
          d.set(src.d.subarray((y * src.w + x) * 4, (y * src.w + x) * 4 + 4), (y * src.w + src.w - 1 - x) * 4);
        m.faces[f] = { w: src.w, h: src.h, d };
      }
    }
    return m;
  }

  // ---------- construir ----------
  // cubo novo colado na face f de p, no ponto (u,v) da face; herda giro e eixo para acompanhar a peca
  function attach(p, f, u, v, size) {
    const q = corners(p.from, to(p), f, p.top), at = [0, 1, 2].map(i => q[0][i] + (q[1][i] - q[0][i]) * u + (q[3][i] - q[0][i]) * v);
    const n = { east: [0, 1], west: [0, -1], up: [1, 1], down: [1, -1], south: [2, 1], north: [2, -1] }[f];
    const from = at.map((a, i) => Math.round((i !== n[0] ? a - size / 2 : n[1] > 0 ? a : a - size) * 2) / 2 + 0);
    const c = cube({ name: 'cubo', part: p.part, from, size: [size, size, size], color: p.color, rot: [...p.rot], pivot: [...p.pivot] });
    return Object.assign(c, { group: p.group, layer: p.layer });
  }
  // simetria: refaz o par como reflexo da peca editada, sem trocar quem ele e
  function reflect(src, twin) {
    return Object.assign(twin, mirror(src), { id: twin.id, twin: src.id, name: twin.name });
  }

  // ---------- modelos prontos ----------
  const B = (name, part, from, size, color, extra) => cube({ name, part, from, size, color, ...extra });
  const pair = list => list.flatMap(c => [c, Object.assign(mirror(c), { name: c.name + ' (esq)' })]);
  function ring(name, part, cx, cy, cz, radius, n, size, color, anim) {
    return Array.from({ length: n }, (_, i) => {
      const a = i / n * Math.PI * 2;
      return B(`${name} ${i + 1}`, part, [cx + Math.cos(a) * radius - size[0] / 2, cy, cz + Math.sin(a) * radius - size[2] / 2], size, color,
        { rot: [0, Math.round(-a * 180 / Math.PI + 90), 0], pivot: anim && anim.type === 'spin' ? [cx, cy, cz] : undefined, anim });
    });
  }
  const flap = { type: 'flap', speed: 0.8, amp: 25 };
  // peça de asa: pendurada pelo topo em (x, y), inclinada para fora; todas batem juntas
  const feather = (name, x, y, w, len, angle, z, color) =>
    B(name, 'body', [x - w / 2, y - len, z], [w, len, 0.35], color, { rot: [0, 0, angle], pivot: [x, y, z], anim: flap });
  // osso entre dois pontos
  const bar = (name, [x0, y0], [x1, y1], t, z, color) => {
    const len = Math.hypot(x1 - x0, y1 - y0), angle = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    return B(name, 'body', [x0, y0 - t / 2, z], [+len.toFixed(2), t, 0.7], color, { rot: [0, 0, +angle.toFixed(1)], pivot: [x0, y0, z], anim: flap });
  };
  // o bater de asas gira em torno do pivô da peça: todas usam o mesmo eixo nas costas
  const hinge = list => list.map(c => {
    const [a, b, g] = c.rot, mid = c.from.map((v, i) => v + c.size[i] / 2), at = rotate(mid, [a, b, g], c.pivot);
    // acha o centro que, girado em torno do novo eixo, cai no mesmo lugar
    const center = rotate(at, [-a, -b, -g], [1, 21, 2.5]);
    return Object.assign(c, { from: center.map((v, i) => +(v - c.size[i] / 2).toFixed(2)), pivot: [1, 21, 2.5] });
  });
  const along = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function angelWing() {
    const root = [1.5, 21], elbow = [8, 26], tip = [15, 27.5], at = t => (t < 0.5 ? along(root, elbow, t * 2) : along(elbow, tip, t * 2 - 1));
    return pair(hinge([
      ...Array.from({ length: 11 }, (_, i) => { const [x, y] = at(i / 10); return feather(`pena longa ${i + 1}`, x, y, 1.7, 6 + i * 0.75 - (i > 8 ? (i - 8) * 1.2 : 0), 6 + i * 5.5, 2.5 + i * 0.03, i % 2 ? '#c4d0f2' : '#dbe3fa'); }),
      ...Array.from({ length: 10 }, (_, i) => { const [x, y] = at(i / 10); return feather(`pena curta ${i + 1}`, x + 0.4, y + 0.3, 1.8, 3.6 + i * 0.25, 10 + i * 5, 2.95 + i * 0.02, i % 2 ? '#eef2ff' : '#f8f9ff'); }),
      bar('ombro', root, elbow, 1.4, 3.3, '#ffffff'), bar('ponta', elbow, tip, 1.1, 3.3, '#ffffff'),
    ]));
  }
  function dragonWing() {
    const root = [1.5, 21], elbow = [8, 27], claw = [15, 28], ends = [[17.5, 17], [13, 13.5], [8, 13], [3, 15]];
    const membrane = Array.from({ length: 16 }, (_, i) => {
      const t = i / 15, x = 2 + t * 14.5, top = t < 0.45 ? along(root, elbow, t / 0.45)[1] : along(elbow, claw, (t - 0.45) / 0.55)[1];
      const bottom = 14.2 + t * 2.6 + Math.abs(Math.sin(t * Math.PI * 3)) * 2.6;
      return feather(`membrana ${i + 1}`, x, top, 1.15, +(top - bottom).toFixed(2), 0, 2.5 + i * 0.005, i % 2 ? '#8e1f35' : '#9d2740');
    });
    return pair(hinge([...membrane,
      bar('braço', root, elbow, 1.5, 2.9, '#2a0c17'), bar('antebraço', elbow, claw, 1.2, 2.9, '#2a0c17'),
      ...ends.map((e, i) => bar(`dedo ${i + 1}`, i === 0 ? claw : elbow, e, 0.6, 2.9, '#3f1220')),
      bar('garra', elbow, [8.2, 29.5], 0.7, 2.9, '#e8dcc0'),
    ]));
  }

  // asa de inseto: colunas finas desenhando um lóbulo oval entre dois pontos, com contorno atrás
  function lobe(name, [x0, y0], [x1, y1], half, z, colors, rim, anim, fx) {
    const n = 9, list = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, h = half * Math.sqrt(1 - (2 * t - 1) ** 2), w = Math.abs(x1 - x0) / n;
      const strip = (label, grow, depth, color) => B(`${name} ${label} ${i + 1}`, 'body', [+(x - w / 2).toFixed(2), +(y - h - grow).toFixed(2), depth], [+(w * 1.08).toFixed(2), +(2 * (h + grow)).toFixed(2), 0.2], color,
        { pivot: [1, 20, 2.6], anim, ...(fx && { fx }) });
      list.push(strip('contorno', 0.55, z - 0.12, rim), strip('cor', 0, z, colors[Math.min(colors.length - 1, Math.floor(t * colors.length))]));
    }
    return list;
  }

  const TEMPLATES = {
    'Asas de anjo': angelWing,
    'Asas de dragão': dragonWing,
    'Auréola': () => ring('aureola', 'head', 0, 34, 0, 5, 16, [2.2, 1, 1], '#ffd84a', { type: 'float', speed: 0.6, amp: 8 }),
    'Coroa': () => [...ring('aro', 'head', 0, 31.5, 0, 4.4, 20, [1.6, 1.5, 0.6], '#f5c84c'), ...ring('ponta', 'head', 0, 33, 0, 4.4, 8, [1, 2, 0.6], '#ffe07a')],
    'Cartola': () => [B('aba', 'head', [-6, 32, -6], [12, 0.8, 12], '#15161c'), B('topo', 'head', [-4, 32.8, -4], [8, 7, 8], '#1d1f27'), B('fita', 'head', [-4.15, 33, -4.15], [8.3, 1.4, 8.3], '#c8474f')],
    'Boné': () => [B('copa', 'head', [-4.3, 30, -4.3], [8.6, 3, 8.6], '#2b59c3'), B('viseira', 'head', [-4, 30.2, -8.3], [8, 0.6, 4], '#1c3b85')],
    'Orelhas de gato': () => pair([B('orelha', 'head', [1.5, 32, -1], [3, 2, 1], '#2b2b33'), B('ponta', 'head', [2.2, 34, -1], [1.6, 1.2, 1], '#2b2b33'), B('dentro', 'head', [2.2, 32, -1.2], [1.6, 1.6, 0.3], '#ff9db5')]),
    'Chifres': () => pair([B('base', 'head', [2, 31.5, -2], [2, 2, 2], '#3b2a2a'), B('meio', 'head', [3, 33, -2], [1.5, 2.5, 1.5], '#6b4a3a', { rot: [0, 0, -20] }), B('ponta', 'head', [4.2, 35, -1.8], [1, 2, 1], '#d9c8a8', { rot: [0, 0, -35] })]),
    'Óculos': () => [...pair([B('lente', 'head', [0.5, 27, -4.7], [3, 2, 0.4], '#101216'), B('haste', 'head', [4, 28, -4.5], [0.4, 0.6, 4.5], '#f5c84c')]), B('ponte', 'head', [-0.5, 28, -4.7], [1, 0.6, 0.4], '#f5c84c')],
    'Bandana': () => [B('faixa', 'head', [-4.3, 29, -4.3], [8.6, 1.8, 8.6], '#c8474f'), B('no', 'head', [-1, 29, 4.3], [2, 1.8, 1], '#a53038'), B('tira', 'head', [-0.5, 25.5, 4.8], [1, 3.5, 0.3], '#c8474f', { pivot: [0, 29, 4.8], anim: { type: 'sway', speed: 1, amp: 15 } })],
    'Mochila': () => [B('bolsa', 'body', [-3.5, 13, 2], [7, 9, 3.5], '#7a4b2a'), B('bolso', 'body', [-2.5, 14, 5.5], [5, 4, 1], '#94603a'), ...pair([B('alca', 'body', [2, 14, -2.4], [1.2, 10, 0.4], '#4d2f1a')])],
    'Espada nas costas': () => [B('lamina', 'body', [-1, 13, 2.6], [2, 14, 0.6], '#cfd6e4', { rot: [0, 0, 40], pivot: [0, 19, 3] }), B('guarda', 'body', [-3, 27, 2.4], [6, 1.2, 1], '#f5c84c', { rot: [0, 0, 40], pivot: [0, 19, 3] }), B('cabo', 'body', [-0.6, 28.2, 2.6], [1.2, 4, 0.6], '#5a3820', { rot: [0, 0, 40], pivot: [0, 19, 3] })],
    'Cauda': () => Array.from({ length: 6 }, (_, i) => B(`cauda ${i + 1}`, 'body', [-1, 12 - i * 0.6 + (i > 3 ? (i - 3) * 2 : 0), 2 + i * 2], [2 - i * 0.15, 2 - i * 0.15, 2.4], i === 5 ? '#f4f6ff' : '#d97a2b', { pivot: [0, 13, 2], anim: { type: 'wag', speed: 0.9, amp: 18 } })),
    'Aura orbital': () => ring('orbe', 'root', 0, 16, 0, 13, 8, [1.4, 1.4, 1.4], '#7ce7ff', { type: 'spin', speed: 0.25, amp: 0 }),
  };

  const tilt = (deg, pivot) => ({ rot: [0, 0, deg], pivot });
  const float = (speed, amp) => ({ type: 'float', speed, amp });
  const spin = speed => ({ type: 'spin', speed, amp: 0 });
  // escudo no braco esquerdo (lado -X), virado para fora
  const armShield = (rows, color, rim, boss) => [
    ...rows.map(([y, h, d], i) => B(`placa ${i + 1}`, 'leftArm', [-9, y, -d / 2], [0.8, h, d], color)),
    ...rows.map(([y, h, d], i) => B(`borda ${i + 1}`, 'leftArm', [-8.8, y - 0.4, -d / 2 - 0.5], [0.4, h + 0.8, d + 1], rim)),
    B('centro', 'leftArm', [-9.6, 16.5, -1.5], [0.6, 3, 3], boss)];

  Object.assign(TEMPLATES, {
    'Escudo de cavaleiro': () => armShield([[18, 6, 9], [15, 3, 7], [13, 2, 4]], '#2b59c3', '#c9ccd8', '#f5c84c'),
    'Escudo redondo': () => armShield([[21, 2, 5], [19, 2, 8], [15, 4, 10], [13, 2, 8], [11, 2, 5]], '#7a4b2a', '#6b6f82', '#c9ccd8'),
    'Escudo nas costas': () => [B('escudo', 'body', [-4.5, 13, 2.2], [9, 10, 0.8], '#c8474f'), B('ponta', 'body', [-2.5, 11, 2.2], [5, 2, 0.8], '#c8474f'), B('faixa vertical', 'body', [-1, 12, 3], [2, 10, 0.3], '#f5c84c'), B('faixa horizontal', 'body', [-4, 18, 3.05], [8, 2, 0.3], '#f5c84c')],
    'Escudos orbitais': () => [[0, -13, 2], [13, 0, 0], [0, 13, 2], [-13, 0, 0]].map(([x, z], i) => B(`escudo ${i + 1}`, 'root', [x - (z ? 3 : 0.4), 13, z - (z ? 0.4 : 3)], [z ? 6 : 0.8, 8, z ? 0.8 : 6], '#4cd3f0', { pivot: [0, 17, 0], anim: spin(0.2) })),
    'Chapéu de mago': () => [B('aba', 'head', [-6.5, 31.6, -6.5], [13, 0.8, 13], '#2a2160'), ...[[8, 0], [6, 0], [4.5, 0.5], [3, 1.2], [1.6, 2.2]].map(([s, off], i) => B(`cone ${i + 1}`, 'head', [-s / 2 + off, 32.4 + i * 2.2, -s / 2], [s, 2.2, s], '#362a7a')), B('fita', 'head', [-4.15, 32.5, -4.15], [8.3, 1.2, 8.3], '#f5c84c')],
    'Capacete viking': () => [B('casco', 'head', [-4.4, 29.5, -4.4], [8.8, 3.5, 8.8], '#6b6f82'), B('faixa', 'head', [-4.6, 29.3, -4.6], [9.2, 1, 9.2], '#7a4b2a'), ...pair([B('chifre base', 'head', [4.4, 30, -1], [3, 2, 2], '#d9c8a8'), B('chifre ponta', 'head', [6.2, 31.5, -0.75], [1.5, 3.5, 1.5], '#f4ead0', tilt(-15, [7, 31.5, 0]))])],
    'Fones de ouvido': () => [B('arco', 'head', [-4.8, 32.2, -1], [9.6, 0.8, 2], '#15161c'), ...pair([B('haste', 'head', [4.2, 28, -0.6], [0.6, 4.6, 1.2], '#15161c'), B('concha', 'head', [4.1, 26, -2], [1.6, 4, 4], '#8b7bff')])],
    'Máscara': () => [B('mascara', 'head', [-4.2, 24.2, -4.7], [8.4, 3.8, 0.5], '#15161c'), B('detalhe', 'head', [-2.5, 25.2, -4.95], [5, 0.6, 0.3], '#c8474f'), ...pair([B('tira', 'head', [4.1, 26, -4.5], [0.3, 0.8, 8.8], '#15161c')])],
    'Katana na cintura': () => [B('bainha', 'body', [-5.6, 11, -4], [1, 1.4, 14], '#15161c', { rot: [20, 0, 0], pivot: [-5, 12, -1] }), B('guarda', 'body', [-6, 10.6, -4.8], [1.8, 2.2, 0.8], '#f5c84c', { rot: [20, 0, 0], pivot: [-5, 12, -1] }), B('cabo', 'body', [-5.5, 11.1, -9], [0.8, 1.2, 4.2], '#c8474f', { rot: [20, 0, 0], pivot: [-5, 12, -1] })],
    'Aljava com flechas': () => [B('aljava', 'body', [-2, 13, 2.3], [4, 10, 2.5], '#7a4b2a', tilt(-25, [0, 18, 3])), ...[-1.3, 0, 1.3].flatMap((x, i) => [B(`flecha ${i + 1}`, 'body', [x - 0.25, 23, 3.2], [0.5, 4, 0.5], '#d9c8a8', tilt(-25, [0, 18, 3])), B(`pena ${i + 1}`, 'body', [x - 0.6, 26, 3.1], [1.2, 1.8, 0.7], '#c8474f', tilt(-25, [0, 18, 3]))])],
    'Ombreiras': () => pair([B('ombreira', 'rightArm', [3.6, 22.5, -2.6], [5, 2.5, 5.2], '#6b6f82'), B('aba', 'rightArm', [7.6, 21, -2.6], [1.4, 2.5, 5.2], '#c9ccd8'), B('espinho', 'rightArm', [5.5, 25, -0.6], [1.2, 2.2, 1.2], '#f5c84c')]),
    'Botas aladas': () => pair([B('bota', 'rightLeg', [-0.3, 0, -2.4], [4.6, 3.5, 4.8], '#7a4b2a'), ...[0, 1, 2].map(i => B(`asinha ${i + 1}`, 'rightLeg', [4.3, 1 + i * 1.1, i * 0.6], [0.4, 1, 4 - i * 0.6], '#f4f6ff'))]),
    'Asas de borboleta': () => { const anim = { type: 'flap', speed: 1.4, amp: 45 };
      return pair([...lobe('alta', [1, 20], [15, 27], 5, 2.8, ['#c8474f', '#ff8a3d', '#ff8a3d', '#f5c84c'], '#1b1020', anim),
        ...lobe('baixa', [1, 19], [10, 11], 3.4, 2.6, ['#6b4fd8', '#8b7bff', '#4cd3f0'], '#1b1020', anim)]); },
    'Aura de chamas': () => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return B(`chama ${i + 1}`, 'root', [Math.cos(a) * 9 - 0.8, 0.5, Math.sin(a) * 9 - 0.8], [1.6, 3 + (i % 3) * 2, 1.6], ['#ff8a3d', '#f5c84c', '#c8474f'][i % 3], { anim: float(1 + (i % 3) * 0.4, 12) }); }),
    'Aura de estrelas': () => Array.from({ length: 14 }, (_, i) => { const a = i * 2.4, r = 10 + (i % 3) * 2, y = 4 + i * 2.2; return B(`estrela ${i + 1}`, 'root', [Math.cos(a) * r, y, Math.sin(a) * r], [1, 1, 1], i % 2 ? '#ffffff' : '#f5c84c', { rot: [45, 45, 0], pivot: [0, y, 0], anim: spin(0.15 + (i % 3) * 0.1) }); }),
    'Anéis de poder': () => [[8, '#8b7bff', 0.3], [18, '#4cd3f0', -0.2]].flatMap(([y, col, s], k) => ring(`anel ${k + 1}`, 'root', 0, y, 0, 10, 24, [2.4, 0.6, 0.6], col, spin(s))),
    'Pet fantasma': () => [B('corpo', 'root', [9, 27, -2], [4, 4, 4], '#f4f6ff', { anim: float(0.5, 12) }), ...[9.2, 10.6, 12].map((x, i) => B(`rabo ${i + 1}`, 'root', [x - 0.2, 25.8, -1], [1, 1.2, 2], '#cfd8f5', { anim: float(0.5, 12) })), B('olho 1', 'root', [9.8, 28.8, -2.3], [0.8, 1.2, 0.3], '#15161c', { anim: float(0.5, 12) }), B('olho 2', 'root', [11.4, 28.8, -2.3], [0.8, 1.2, 0.3], '#15161c', { anim: float(0.5, 12) })],
  });

  const around = (n, make) => Array.from({ length: n }, (_, i) => make(i, i / n * Math.PI * 2, i * 360 / n));
  Object.assign(TEMPLATES, {
    'Auréola arco-íris': () => ring('arco', 'head', 0, 34, 0, 5, 16, [2.2, 1, 1], '#ffffff', { type: 'float', speed: 0.6, amp: 8 }).map((c, i) => Object.assign(c, { fx: { type: 'rainbow', speed: 1 }, anim: { ...c.anim, phase: i * 45 } })),
    'Asas de energia': () => pair([[1, 20, 6, 2], [4, 22, 8, 2], [9, 24, 9, 1.5], [3, 17, 7, 2], [5, 14, 5, 2]].map(([x, y, w, h], i) => B(`raio ${i + 1}`, 'body', [x, y, 2.6], [w, h, 0.4], '#4cd3f0', { pivot: [1, 20, 2.6], anim: { ...flap, phase: i * 25 }, fx: { type: 'wave', speed: 2 } }))),
    'Coração pulsante': () => [[-3, 39, 2, 1], [1, 39, 2, 1], [-4, 37, 8, 2], [-3, 36, 6, 1], [-2, 35, 4, 1], [-1, 34, 2, 1]].map(([x, y, w, h], i) => B(`coracao ${i + 1}`, 'head', [x, y, -0.5], [w, h, 1], '#e8384f', { pivot: [0, 37, 0], anim: { type: 'pulse', speed: 1.2, amp: 15 }, fx: { type: 'glow', speed: 2 } })),
    'Cristais orbitais': () => around(6, (i, a, deg) => B(`cristal ${i + 1}`, 'root', [Math.cos(a) * 11 - 0.7, 17 + (i % 2) * 3, Math.sin(a) * 11 - 0.7], [1.4, 4, 1.4], '#8b7bff', { anim: { type: 'orbit', speed: 0.3, amp: 0, phase: 0 }, fx: { type: 'shine', speed: 1 + (i % 2) } })),
  });

  Object.assign(TEMPLATES, {
    'Gorro de Natal': () => [B('barra', 'head', [-4.5, 30.5, -4.5], [9, 2, 9], '#f4f6ff'), ...[[8, 0], [6, 1], [4, 2.4], [2.5, 4]].map(([w, x], i) => B(`gorro ${i + 1}`, 'head', [-w / 2 + x, 32.5 + i * 1.6 - (i === 3 ? 0.8 : 0), -w / 2], [w, 1.6, w], '#d62f3f')), B('pompom', 'head', [4.2, 35, -1.2], [2.4, 2.4, 2.4], '#ffffff', { anim: float(1, 6) })],
    'Chapéu de palha': () => [B('aba', 'head', [-7, 31.4, -7], [14, 0.7, 14], '#e3c16f'), B('copa', 'head', [-4.2, 32.1, -4.2], [8.4, 3, 8.4], '#d9b45c'), B('fita', 'head', [-4.35, 32.2, -4.35], [8.7, 1, 8.7], '#c8474f')],
    'Tiara de princesa': () => [B('arco', 'head', [-4.3, 31, -4.5], [8.6, 0.8, 0.5], '#f5c84c'), ...[[-3, 1], [-1.6, 1.8], [-0.5, 2.8], [0.8, 1.8], [2.2, 1]].map(([x, t], i) => B(`ponta ${i + 1}`, 'head', [x, 31.8, -4.5], [0.8, t, 0.4], '#f5c84c')), B('joia', 'head', [-0.6, 32.2, -4.8], [1.2, 1.2, 0.4], '#4cd3f0', { fx: { type: 'shine', speed: 2 } })],
    'Asas de fada': () => { const anim = { type: 'flap', speed: 2.5, amp: 35 }, fx = { type: 'shine', speed: 1 };
      return pair([...lobe('alta', [1, 20.5], [12, 30], 3, 2.8, ['#d7b8ff', '#b9d6ff', '#9ff0ff'], '#f4f6ff', anim, fx),
        ...lobe('baixa', [1, 19], [9, 13], 2.4, 2.6, ['#d7b8ff', '#ffc2e2'], '#f4f6ff', anim, fx)]); },
    'Tridente nas costas': () => [B('cabo', 'body', [-0.5, 8, 2.8], [1, 22, 0.8], '#2f7f8f', tilt(-30, [0, 18, 3])), B('base', 'body', [-3, 30, 2.8], [6, 1, 0.8], '#4cd3f0', tilt(-30, [0, 18, 3])), ...[-3, -0.5, 2].map((x, i) => B(`dente ${i + 1}`, 'body', [x, 31, 2.8], [1, i === 1 ? 5 : 3.5, 0.8], '#4cd3f0', tilt(-30, [0, 18, 3])))],
    'Lampião flutuante': () => [B('topo', 'root', [-12.5, 28, -2], [5, 1, 5], '#4a3b2a', { anim: float(0.5, 10) }), B('luz', 'root', [-12, 24, -1.5], [4, 4, 4], '#ffd166', { anim: float(0.5, 10), fx: { type: 'glow', speed: 2 } }), B('base', 'root', [-12.5, 23, -2], [5, 1, 5], '#4a3b2a', { anim: float(0.5, 10) }), B('alca', 'root', [-10.5, 29, 0], [1, 2, 1], '#8d92a3', { anim: float(0.5, 10) })],
  });

  // ---------- realistas: muitas peças finas em curva, sem cara de bloco ----------
  const SEG = 24;
  // aro fechado: os segmentos se sobrepoem um pouco para a curva sair lisa
  const curve = (name, y, radius, height, color, thick = 0.35, seg = SEG) =>
    ring(name, 'head', 0, y, 0, radius, seg, [+(radius * Math.PI * 2 / seg * 1.12).toFixed(2), height, thick], color);
  // copa arredondada: aros que fecham ate o topo, com um tampo
  const dome = (name, y, radius, height, colors, rows = 6, seg = SEG) => [
    ...Array.from({ length: rows }, (_, i) => curve(`${name} ${i + 1}`, y + i * height / rows,
      radius * Math.cos(i / rows * 1.25), height / rows + 0.25, colors[i % colors.length], 0.6, seg)).flat(),
    ...[0, 45, 90, 135].map((a, i) => B(`${name} topo ${i + 1}`, 'head', [-radius * 0.34, y + height - 0.1 + i * 0.01, -radius * 0.14],
      [radius * 0.68, 0.4, radius * 0.28], colors[(rows - 1) % colors.length], { rot: [0, a, 0] })),
  ];
  const bandana = (top, bottom) => [
    ...[0, 1, 2, 3].flatMap(i => curve(`faixa ${i + 1}`, 28.9 + i * 0.5, 5.3 - i * 0.03, 0.55, i < 2 ? bottom : top)),
    B('no', 'head', [-1, 29, 5.1], [2, 1.6, 1], bottom),
    ...[-1, 1].map(s => B(s < 0 ? 'ponta esq' : 'ponta dir', 'head', [s * 0.9 - 0.7, 25, 5.7], [1.4, 4.4, 0.25], top,
      { rot: [8, 0, s * 18], pivot: [s * 0.5, 29.5, 5.7], anim: { type: 'sway', speed: 0.6, amp: 6, phase: s * 60 } })),
  ];
  // tiras verticais com o balanco atrasado de uma para a outra: o tecido ondula
  const cloth = (colors) => Array.from({ length: 10 }, (_, i) => B(`tira ${i + 1}`, 'body',
    [-5 + i, 8, 2.4 + Math.sin(i / 9 * Math.PI * 2) * 0.35], [1.06, 16, 0.3], colors[i % colors.length],
    { pivot: [0, 24, 2.4], anim: { type: 'sway', speed: 0.5, amp: 7, phase: i * 14 } }));

  Object.assign(TEMPLATES, {
    'Bandana curva': () => bandana('#c8474f', '#a53038'),
    'Bandana de booster': () => bandana('#ff73fa', '#9b59f5'),
    'Gorro de lã': () => [...curve('barra', 29.6, 5.3, 1.6, '#e8ecf6', 0.6), ...dome('gorro', 31.1, 5.1, 4.4, ['#c8474f', '#b83e46']),
      ...around(8, (i, a) => B(`pompom ${i + 1}`, 'head', [Math.cos(a) * 0.6 - 0.8, 35.3, Math.sin(a) * 0.6 - 0.8], [1.6, 1.6, 1.6], '#f4f6ff', { rot: [0, i * 45, 45] }))],
    'Chapéu cowboy': () => [...curve('aba interna', 31.3, 5.6, 0.45, '#8a5a32', 2), ...curve('aba externa', 31.4, 7.2, 0.4, '#7a4b2a', 1.8)
      .map(c => Object.assign(c, { from: [c.from[0], c.from[1] + Math.abs(c.pivot[0]) / 6, c.from[2]], pivot: [c.pivot[0], c.pivot[1] + Math.abs(c.pivot[0]) / 6, c.pivot[2]] })),
      ...curve('fita', 31.7, 4.6, 1, '#2b1a10', 0.7), ...dome('copa', 32.6, 4.4, 3.6, ['#8a5a32'])],
    'Boné curvo': () => [...dome('copa', 30, 5, 3.6, ['#2b59c3']), B('botao', 'head', [-0.5, 33.6, -0.5], [1, 0.5, 1], '#1c3b85'),
      ...[[0, -5.9, 7.6, 0], [-4, -5.6, 2.2, 28], [1.8, -5.6, 2.2, -28]].map(([x, z, w, turn], i) =>
        B(`aba ${i + 1}`, 'head', [i ? x : -3.8, 30.1, z - 2.4], [w, 0.45, 3.4], '#1c3b85', { rot: [-7, turn, 0] }))],
    'Capa ondulada': () => cloth(['#8b7bff', '#8172f0']),
    'Capa de booster': () => cloth(['#3b1260', '#9b59f5', '#ff73fa', '#9b59f5', '#3b1260']),
  });

  // disco cheio e tubo (parede redonda) para os chapéus
  const disc = (name, y, radius, height, color) => [0, 30, 60, 90, 120, 150].map((a, i) =>
    B(`${name} ${i + 1}`, 'head', [-radius * 0.97, y + i * 0.008, -radius * 0.26], [radius * 1.94, height, radius * 0.52], color, { rot: [0, a, 0] }));
  const N = 14; // menos segmentos que os realistas: são leves
  Object.assign(TEMPLATES, {
    'Cartola': () => [...disc('aba', 32, 6.8, 0.6, '#1d1f27'), ...curve('copa', 32.6, 4.2, 6, '#262833', 0.7, N), ...curve('fita', 33, 4.55, 1.3, '#c8474f', 0.3, N), ...disc('tampo', 38.4, 4.4, 0.4, '#30323f')],
    'Chapéu de palha': () => [...disc('aba', 31.4, 8, 0.5, '#e3c16f'), ...curve('fita', 31.9, 4.9, 1.1, '#c8474f', 0.4, N), ...dome('copa', 31.9, 4.7, 3.6, ['#d9b45c', '#e3c16f'], 4, N)],
    'Chapéu de mago': () => [...disc('aba', 31.4, 7.6, 0.6, '#2a2160'), ...curve('fita', 32, 4.7, 1.2, '#f5c84c', 0.5, N),
      ...Array.from({ length: 6 }, (_, i) => curve(`cone ${i + 1}`, 32 + i * 1.6, 4.6 - i * 0.75, 1.85, i % 2 ? '#3b2e84' : '#362a7a', 0.8, N)
        .map(c => Object.assign(c, { from: [c.from[0] + i * i * 0.07, c.from[1], c.from[2]], pivot: [c.pivot[0] + i * i * 0.07, c.pivot[1], c.pivot[2]] }))).flat()],
    'Boné': () => [...dome('copa', 30, 5, 3.6, ['#c8474f'], 4, N), B('botao', 'head', [-0.5, 33.6, -0.5], [1, 0.5, 1], '#8e2b33'),
      B('viseira', 'head', [-3.8, 30.1, -8.4], [7.6, 0.5, 3.6], '#8e2b33', { rot: [-7, 0, 0] })],
    'Gorro de Natal': () => [...curve('barra', 30.3, 5.3, 1.8, '#f4f6ff', 0.8, N),
      ...Array.from({ length: 5 }, (_, i) => curve(`gorro ${i + 1}`, 32 + i * 1.2 - (i * i) * 0.07, 4.9 - i * 0.9, 1.6, i % 2 ? '#c92b3b' : '#d62f3f', 0.8, N)
        .map(c => Object.assign(c, { from: [c.from[0] + i * i * 0.26, c.from[1], c.from[2]], pivot: [c.pivot[0] + i * i * 0.26, c.pivot[1], c.pivot[2]] }))).flat(),
      ...[0, 45].map((a, i) => B(`pompom ${i + 1}`, 'head', [4.2, 34.8, -1.2], [2.4, 2.4, 2.4], '#ffffff', { rot: [a, a, 0], anim: float(1, 6) }))],
  });

  // ---------- desenhos em pixel art que viram peças ----------
  // plane 'xy': visto de frente/costas (at = [x central, y do topo, z]); 'zy': de lado (at = [x, y do topo, z central])
  function sprite(name, part, rows, colors, at, unit, thick, extra = {}, plane = 'xy') {
    const grid = rows.map(r => [...r]), W = grid[0].length, list = [];
    for (let y = 0; y < grid.length; y++) for (let x = 0; x < W; x++) {
      const k = grid[y][x];
      if (!colors[k]) continue;
      let w = 1, h = 1;
      while (grid[y][x + w] === k) w++;
      while (grid[y + h] && grid[y + h].slice(x, x + w).join('') === k.repeat(w)) h++;
      for (let j = y; j < y + h; j++) grid[j].fill('.', x, x + w);
      const u = +((x - W / 2) * unit).toFixed(2), v = +(at[1] - (y + h) * unit).toFixed(2);
      list.push(B(`${name} ${list.length + 1}`, part, plane === 'xy' ? [+(at[0] + u).toFixed(2), v, at[2]] : [at[0], v, +(at[2] + u).toFixed(2)],
        plane === 'xy' ? [+(w * unit).toFixed(2), +(h * unit).toFixed(2), thick] : [thick, +(h * unit).toFixed(2), +(w * unit).toFixed(2)], colors[k], extra));
    }
    return list;
  }
  // corrente de segmentos seguindo pontos [x, y], afinando até a ponta
  const chain = (name, part, pts, t0, t1, z, colors, extra = {}) => pts.slice(1).map((p, i) => {
    const q = pts[i], len = Math.hypot(p[0] - q[0], p[1] - q[1]), angle = Math.atan2(p[1] - q[1], p[0] - q[0]) * 180 / Math.PI;
    const t = +(t0 + (t1 - t0) * i / Math.max(1, pts.length - 2)).toFixed(2);
    return B(`${name} ${i + 1}`, part, [q[0], q[1] - t / 2, z - t / 2], [+(len + t * 0.25).toFixed(2), t, t], colors[i % colors.length],
      { rot: [0, 0, +angle.toFixed(1)], pivot: [q[0], q[1], z], ...extra });
  });

  const KNIGHT = ['mmmmmmmmm', 'mbbbybbbm', 'mbbbybbbm', 'myyyyyyym', 'mbbbybbbm', 'mbbbybbbm', '.mbbybbm.', '.mbbybbm.', '..mbybm..', '...mbm...', '....m....'];
  const KC = { m: '#c9ccd8', b: '#2b59c3', y: '#f5c84c' };
  const ROUND = ['...mmmmm...', '.mmwwwwwmm.', '.mwwdwwwwm.', 'mwwwdwwdwwm', 'mwwwwmmwwwm', 'mwdwmccmwwm', 'mwdwwmmwdwm', 'mwwwwwwwdwm', '.mwwdwwwwm.', '.mmwwwwwmm.', '...mmmmm...'];
  const RC = { m: '#9aa0b4', w: '#8a5a32', d: '#6b4126', c: '#e8ecf6' };
  const HEART = ['.kk...kk.', 'krrk.krrk', 'krwrkrrrk', 'krwrrrrrk', 'krrrrrrrk', '.krrrrrk.', '..krrrk..', '...krk...', '....k....'];
  const GHOST = ['..wwww..', '.wwwwww.', 'wwwwwwww', 'wkwwwkww', 'wkwwwkww', 'wpwwwwpw', 'wwwwwwww', 'wwwwwwww', 'w.ww.ww.'];
  const around2 = (n, make) => Array.from({ length: n }, (_, i) => make(i, i / n * Math.PI * 2)).flat();

  Object.assign(TEMPLATES, {
    'Escudo de cavaleiro': () => sprite('escudo', 'leftArm', KNIGHT, KC, [-9.2, 22.5, 0], 0.95, 0.8, {}, 'zy'),
    'Escudo redondo': () => sprite('escudo', 'leftArm', ROUND, RC, [-9.2, 22.5, 0], 0.95, 0.8, {}, 'zy'),
    'Escudo nas costas': () => sprite('escudo', 'body', KNIGHT, { m: '#f5c84c', b: '#c8474f', y: '#f4f6ff' }, [0, 24, 2.3], 1.15, 0.8),
    'Escudos orbitais': () => [-13, 13].flatMap(x => sprite(x < 0 ? 'escudo oeste' : 'escudo leste', 'root', KNIGHT, { m: '#e8fbff', b: '#2aa9d8', y: '#9ff0ff' }, [x, 21, 0], 0.7, 0.6, { pivot: [0, 17, 0], anim: spin(0.2) }, 'zy'))
      .concat([-13, 13].flatMap(z => sprite(z < 0 ? 'escudo norte' : 'escudo sul', 'root', KNIGHT, { m: '#f3eaff', b: '#8b5cf6', y: '#d7b8ff' }, [0, 21, z], 0.7, 0.6, { pivot: [0, 17, 0], anim: spin(0.2) }))),
    'Espada nas costas': () => sprite('espada', 'body', ['..kkk..', '..kyk..', '..kbk..', '..kyk..', '..kbk..', 'yyyryyy', 'y.klk.y', '..wls..', '..wls..', '..wls..', '..wls..', '..wls..', '..wls..', '..wls..', '..wls..', '...w...'],
      { k: '#3a2414', y: '#f5c84c', b: '#7a4b2a', r: '#e8384f', w: '#f4f6ff', l: '#c9ccd8', s: '#8d92a3', }, [0, 31, 2.4], 1.15, 0.7, tilt(40, [0, 19, 3])),
    'Tridente nas costas': () => sprite('tridente', 'body', ['...w...', 'w.cwc.w', 'c..c..c', 'c..c..c', 'cc.c.cc', '.ccccc.', '..yyy..', '...d...', '...d...', '...y...', '...d...', '...d...', '...d...', '...d...', '...d...', '...y...', '...d...', '..ccc..'],
      { w: '#d8fbff', c: '#4cd3f0', y: '#f5c84c', d: '#2f7f8f' }, [0, 33, 2.8], 1.25, 0.8, tilt(-30, [0, 18, 3])),
    'Coração pulsante': () => sprite('coracao', 'head', HEART, { k: '#7d1226', r: '#e8384f', w: '#ffb3c0' }, [0, 43, -0.5], 0.95, 1, { pivot: [0, 38, 0], anim: { type: 'pulse', speed: 1.2, amp: 15 }, fx: { type: 'glow', speed: 2 } }),
    'Óculos': () => [...pair([...sprite('lente', 'head', ['yyyyy', 'ywkky', 'ykwky', 'yyyyy'], { y: '#f5c84c', k: '#141820', w: '#6fb7ff' }, [2.2, 29, -4.75], 0.65, 0.35),
      B('haste', 'head', [4.1, 27.9, -4.6], [0.35, 0.5, 5], '#c99b2e')]), B('ponte', 'head', [-0.6, 28, -4.7], [1.2, 0.4, 0.3], '#f5c84c')],
    'Máscara': () => [...sprite('mascara', 'head', ['.kkkkkkkkkk.', 'kkrkkkkkkrkk', 'kkkrrkkrrkkk', 'kkkkkrrkkkkk', '.kkkkkkkkkk.', '...kkkkkk...'], { k: '#1b1d26', r: '#e8384f' }, [0, 28, -4.75], 0.72, 0.45),
      ...pair([B('tira', 'head', [4.1, 26.4, -4.5], [0.3, 0.7, 8.8], '#15161c')])],
    'Orelhas de gato': () => pair([...sprite('orelha', 'head', ['....k', '...kk', '..kpk', '.kppk', '.kppk', 'kpppk', 'kkkkk'], { k: '#2b2b33', p: '#ff9db5' }, [2.7, 36, -1], 0.62, 1.2)]),
    'Chifres': () => pair(chain('chifre', 'head', [[2.4, 31.5], [4.2, 32.8], [5.6, 34.6], [6, 36.6], [5.4, 38.3], [4.4, 39.3]], 2.4, 0.6, -1, ['#3b2a2a', '#4d3634', '#6b4a3a', '#9a7a5e', '#d9c8a8'])),
    'Capacete viking': () => [...curve('aro', 29.6, 5.2, 1.4, '#7a4b2a', 0.6, 14), ...dome('casco', 31, 5, 3.4, ['#7d8298', '#888da3'], 4, 14),
      B('nasal', 'head', [-0.6, 27.6, -5.6], [1.2, 3.4, 0.5], '#c9ccd8'), B('crista', 'head', [-0.5, 34.3, -3], [1, 0.8, 6], '#c9ccd8'),
      ...pair(chain('chifre', 'head', [[4.6, 31], [6.8, 31.6], [8.3, 33.2], [8.8, 35.2], [8.4, 37]], 2.3, 0.6, 0, ['#c2ac86', '#d9c8a8', '#e8dcc0', '#f8f2e0']))],
    'Fones de ouvido': () => [...chain('arco', 'head', [[-5.2, 29.5], [-4.8, 32], [-3, 33.3], [0, 33.8], [3, 33.3], [4.8, 32], [5.2, 29.5]], 0.9, 0.9, 0, ['#20222c']),
      ...pair([...sprite('almofada', 'head', ['.kkk.', 'kkkkk', 'kkkkk', 'kkkkk', 'kkkkk', '.kkk.'], { k: '#20222c' }, [4.2, 30.5, 0], 0.9, 0.9, {}, 'zy'),
        ...sprite('concha', 'head', ['.vv.', 'vwvv', 'vvvv', '.vv.'], { v: '#8b7bff', w: '#d7d0ff' }, [5.1, 29.6, 0], 0.9, 0.8, { fx: { type: 'glow', speed: 1 } }, 'zy')])],
    'Bandana': () => bandana('#3d6fe0', '#2b59c3'),
    'Tiara de princesa': () => [...curve('aro', 31.6, 4.7, 0.7, '#f5c84c', 0.4, 16),
      ...sprite('frente', 'head', ['.....y.....', '.....c.....', '..y.ycy.y..', '..p.yyy.p..', 'y.yyywyyy.y', 'yyyyyyyyyyy'], { y: '#ffd95e', c: '#4cd3f0', p: '#ff73c6', w: '#ffffff' }, [0, 35.6, -5], 0.62, 0.45, { fx: { type: 'shine', speed: 2 } })],
    'Coroa': () => [...curve('base', 31.5, 4.8, 0.6, '#c99b2e', 0.8, 16), ...curve('aro', 32.1, 4.7, 1.6, '#f5c84c', 0.5, 16), ...around2(8, (i, a) => {
      const x = Math.cos(a) * 4.7, z = Math.sin(a) * 4.7, turn = { rot: [0, Math.round(-a * 180 / Math.PI + 90), 0] };
      return [B(`ponta ${i + 1}`, 'head', [x - 0.8, 33.7, z - 0.25], [1.6, 1.2, 0.5], '#f5c84c', turn), B(`bico ${i + 1}`, 'head', [x - 0.4, 34.9, z - 0.25], [0.8, 1.1, 0.5], '#ffe07a', turn),
        B(`joia ${i + 1}`, 'head', [Math.cos(a) * 5 - 0.45, 32.4, Math.sin(a) * 5 - 0.2], [0.9, 0.9, 0.4], i % 2 ? '#4cd3f0' : '#e8384f', { ...turn, fx: { type: 'shine', speed: 1 } })]; })],
    'Mochila': () => [B('bolsa', 'body', [-3.6, 13, 2], [7.2, 8.4, 3.4], '#8a5a32'), B('topo', 'body', [-3.2, 21.4, 2.2], [6.4, 0.8, 3], '#8a5a32'), B('tampa', 'body', [-3.8, 18.2, 2.1], [7.6, 3.6, 3.7], '#6b4126'),
      B('bolso', 'body', [-2.6, 13.6, 5.4], [5.2, 3.6, 1.2], '#a06c3e'), B('aba do bolso', 'body', [-2.8, 16.2, 5.5], [5.6, 1.2, 1.3], '#6b4126'),
      ...pair([B('fivela', 'body', [1.2, 17.8, 5.8], [1, 1.6, 0.4], '#f5c84c'), B('lateral', 'body', [3.6, 13.6, 2.6], [1.2, 4, 2.2], '#a06c3e'), B('alca', 'body', [2, 14, -2.4], [1.2, 10, 0.4], '#4d2f1a'), B('ombro', 'body', [2, 24, -2.4], [1.2, 0.4, 4.6], '#4d2f1a')]),
      B('saco', 'body', [-4.4, 22.2, 2.3], [8.8, 2.4, 2.6], '#4f7a52'), ...pair([B('amarra', 'body', [2, 22, 2.15], [0.8, 2.8, 2.9], '#2f4a33')])],
    'Aljava com flechas': () => { const t = tilt(-25, [0, 18, 3]); return [B('aljava', 'body', [-2, 13, 2.3], [4, 10, 2.5], '#8a5a32', t), ...[13, 18, 22.4].map((y, i) => B(`cinta ${i + 1}`, 'body', [-2.2, y, 2.15], [4.4, 0.8, 2.8], '#f5c84c', t)),
      ...[-1.3, 0, 1.3].flatMap((x, i) => { const h = i === 1 ? 1.2 : 0; return [B(`flecha ${i + 1}`, 'body', [x - 0.2, 23, 3.3], [0.4, 4 + h, 0.4], '#d9c8a8', t), ...[0, 1, 2].map(k => B(`pena ${i + 1}-${k + 1}`, 'body', [x - 0.7 + k * 0.15, 25.6 + h + k * 0.6, 3.25], [1.4 - k * 0.3, 0.6, 0.5], k % 2 ? '#f4f6ff' : '#e8384f', t))]; })]; },
    'Katana na cintura': () => { const t = { rot: [20, 0, 0], pivot: [-5, 12, -1] }, P = (n, x, y, z, w, h, d, c) => B(n, 'body', [x, y, z], [w, h, d], c, t);
      return [P('bainha', -5.6, 11, -4, 1, 1.4, 14, '#1b1d26'), P('ponteira', -5.7, 10.9, 9.4, 1.2, 1.6, 1, '#f5c84c'), ...[-2.5, 0].map((z, i) => P(`cordao ${i + 1}`, -5.75, 10.85, z, 1.3, 1.7, 0.6, '#e8384f')),
        P('guarda', -6.1, 10.5, -4.8, 2, 2.4, 0.7, '#f5c84c'), P('cabo', -5.5, 11.1, -9, 0.8, 1.2, 4.2, '#2b2b33'), ...[0, 1, 2, 3].map(i => P(`trança ${i + 1}`, -5.55, 11.05, -8.6 + i, 0.9, 1.3, 0.4, '#e8384f')), P('pomo', -5.65, 10.95, -9.7, 1.1, 1.5, 0.7, '#f5c84c')]; },
    'Ombreiras': () => pair([['placa alta', 3.6, 23.6, 4.4, 1.6, 5.6, '#8d92a3'], ['placa meio', 5.2, 22.4, 3.8, 1.4, 5.4, '#7d8298'], ['placa baixa', 6.6, 21.2, 2.8, 1.4, 5.2, '#6b6f82'], ['friso alto', 3.5, 23.4, 4.7, 0.4, 5.9, '#f5c84c'], ['friso meio', 5.1, 22.2, 4.1, 0.4, 5.7, '#f5c84c'], ['friso baixo', 6.5, 21, 3.1, 0.4, 5.5, '#f5c84c'], ['base do espinho', 5, 25.2, 2, 0.8, 2, '#f5c84c'], ['espinho', 5.4, 26, 1.2, 1.4, 1.2, '#c9ccd8'], ['ponta', 5.7, 27.4, 0.6, 1.2, 0.6, '#e8ecf6']]
      .map(([n, x, y, w, h, d, c]) => B(n, 'rightArm', [x, y, -d / 2], [w, h, d], c))),
    'Cauda': () => Array.from({ length: 12 }, (_, i) => { const s = 1.6 + Math.sin((i + 1) / 13 * Math.PI) * 2.2;
      return B(`cauda ${i + 1}`, 'body', [-s / 2, 12.5 - Math.sin(i / 11 * Math.PI) * 2.6 + (i / 11) ** 2 * 6 - s / 2, 2 + i * 0.95], [s, s, 1.5], i > 8 ? '#f4f6ff' : i % 2 ? '#e8862f' : '#d97a2b',
        { pivot: [0, 13, 2], anim: { type: 'wag', speed: 0.9, amp: 18, phase: i * 8 } }); }),
    'Botas aladas': () => pair([B('cano', 'rightLeg', [-0.3, 1.2, -2.4], [4.6, 4, 4.8], '#8a5a32'), B('bico', 'rightLeg', [-0.3, 0, -3.4], [4.6, 1.6, 5.8], '#6b4126'), B('punho', 'rightLeg', [-0.5, 4.6, -2.6], [5, 1, 5.2], '#f5c84c'),
      ...[0, 1, 2, 3].map(i => B(`asinha ${i + 1}`, 'rightLeg', [4.4 + i * 0.05, 1.4 + i * 1.1, -0.5 + i * 0.5], [0.3, 1, 3 + i * 1.1], i % 2 ? '#cfd8f5' : '#f8f9ff', { rot: [-12 - i * 5, 0, 0], pivot: [4.5, 1.9 + i * 1.1, -0.5] }))]),
    'Aura orbital': () => around2(8, (i, a) => { const x = Math.cos(a) * 13, z = Math.sin(a) * 13, extra = { pivot: [0, 16, 0], anim: spin(0.25), fx: { type: 'glow', speed: 2 } };
      return [[1.8, 0.8, 0.8], [0.8, 1.8, 0.8], [0.8, 0.8, 1.8]].map((s, k) => B(`orbe ${i + 1}-${k + 1}`, 'root', [x - s[0] / 2, 16 - s[1] / 2, z - s[2] / 2], s, k === 1 ? '#d8fbff' : '#4cd3f0', extra)); }),
    'Aura de chamas': () => around2(10, (i, a) => [[2.2, 2, '#c8474f'], [1.5, 2.2, '#ff8a3d'], [0.8, 2, '#ffd166']].map(([w, h, c], k) =>
      B(`chama ${i + 1}-${k + 1}`, 'root', [Math.cos(a) * 9 - w / 2 + (k === 2 ? 0.3 : 0), 0.3 + k * 1.8 + (i % 3) * k * 0.5, Math.sin(a) * 9 - w / 2], [w, h, w], c, { anim: float(1 + (i % 3) * 0.4, 6 + k * 5), fx: { type: 'glow', speed: 2 } }))),
    'Aura de estrelas': () => Array.from({ length: 10 }, (_, i) => { const a = i * 2.4, r = 10 + (i % 3) * 2, y = 4 + i * 3, x = Math.cos(a) * r, z = Math.sin(a) * r;
      return [[2.4, 0.6, 0.6], [0.6, 2.4, 0.6], [0.6, 0.6, 2.4]].map((s, k) => B(`estrela ${i + 1}-${k + 1}`, 'root', [x - s[0] / 2, y - s[1] / 2, z - s[2] / 2], s, i % 2 ? '#ffffff' : '#ffd95e', { pivot: [0, y, 0], anim: spin(0.15 + (i % 3) * 0.1), fx: { type: 'stars', speed: 1 } })); }).flat(),
    'Cristais orbitais': () => around2(6, (i, a) => [[0.6, 1.2, 0], [1.6, 3, 1.2], [0.6, 1.2, 4.2]].map(([w, h, y], k) =>
      B(`cristal ${i + 1}-${k + 1}`, 'root', [Math.cos(a) * 11 - w / 2, 16 + (i % 2) * 3 + y, Math.sin(a) * 11 - w / 2], [w, h, w], i % 2 ? '#c084fc' : '#8b7bff', { rot: [0, 45, 0], anim: { type: 'orbit', speed: 0.3, amp: 0 }, fx: { type: 'shine', speed: 1 + (i % 2) } }))),
    'Pet fantasma': () => [...sprite('fantasma', 'root', GHOST, { w: '#f4f6ff', k: '#15161c', p: '#ff9db5' }, [11, 32, -1.5], 0.75, 3, { anim: float(0.5, 12) })],
    'Lampião flutuante': () => { const extra = { anim: float(0.5, 10) }, P = (n, x, y, z, w, h, d, c, o) => B(n, 'root', [x, y, z], [w, h, d], c, { ...extra, ...o });
      return [P('base', -12.6, 22.6, -2.6, 5.2, 0.8, 5.2, '#2b2620'), P('pe', -11.8, 21.8, -1.8, 3.6, 0.8, 3.6, '#4a3b2a'), P('luz', -11.6, 23.4, -1.6, 3.2, 3.8, 3.2, '#ffd166', { fx: { type: 'glow', speed: 2 } }),
        ...[[-12.3, -2.3], [-8.4, -2.3], [-12.3, 1.6], [-8.4, 1.6]].map(([x, z], i) => P(`grade ${i + 1}`, x, 23.4, z, 0.7, 3.8, 0.7, '#2b2620')),
        P('teto', -12.8, 27.2, -2.8, 5.6, 0.8, 5.6, '#2b2620'), P('cupula', -11.8, 28, -1.8, 3.6, 1, 3.6, '#4a3b2a'), P('bico', -10.8, 29, -0.8, 1.6, 0.8, 1.6, '#4a3b2a'),
        P('alça esq', -11.2, 29.6, -0.2, 0.4, 1.8, 0.4, '#8d92a3'), P('alça dir', -9.2, 29.6, -0.2, 0.4, 1.8, 0.4, '#8d92a3'), P('alça topo', -11.2, 31.2, -0.2, 2.4, 0.4, 0.4, '#8d92a3')]; },
    'Asas de energia': () => pair([[[1.5, 21], [6, 25], [11, 27], [16, 30]], [[1.5, 20], [7, 22], [12, 23], [17, 25]], [[1.5, 19], [6, 19], [11, 19.5], [15, 20.5]], [[1.5, 18], [5, 16], [9, 15], [12, 15]]]
      .flatMap((pts, i) => chain(`raio ${i + 1}`, 'body', pts, 1.5, 0.5, 2.8 + i * 0.05, ['#d8fbff', '#4cd3f0', '#2aa9d8'], { anim: { ...flap, phase: i * 25 }, fx: { type: 'wave', speed: 2 } })
        .map(c => Object.assign(c, { from: rotate(rotate(c.from.map((v, k) => v + c.size[k] / 2), c.rot, c.pivot), c.rot.map(v => -v), [1, 20, 2.8]).map((v, k) => v - c.size[k] / 2), pivot: [1, 20, 2.8] })))),
  });

  for (const [name, make] of Object.entries(TEMPLATES)) TEMPLATES[name] = () => make().map(c => Object.assign(c, { shade: true }));

  // ---------- HD: superficies lisas, como os cosmeticos do Yin Client ----------
  // parede redonda entre dois raios (cilindro, cone ou aro inclinado), um trapezio por lado
  const tube = (name, part, y, r0, r1, h, color, sides = 16, extra, x = 0, lean = 0) => Array.from({ length: sides }, (_, i) => {
    const k = 2 * Math.tan(Math.PI / sides), w = r0 * k, t = 0.3;
    const a = i * 2 * Math.PI / sides; // x = centro da base; lean = quanto o topo anda em X
    return B(`${name} ${i + 1}`, part, [x - w / 2, y, -r0 - t / 2], [w, h, t], color,
      { rot: [0, i * 360 / sides, 0], pivot: [x, y, 0], top: [Math.max(0.02, r1 / r0), 1, lean * Math.cos(a) / w, (r0 - r1 + lean * Math.sin(a)) / t], ...extra });
  });
  const cupula = (name, part, y, r, h, color, rows = 4, sides = 16) => Array.from({ length: rows }, (_, i) => {
    const a = i / rows * Math.PI / 2, b = (i + 1) / rows * Math.PI / 2;
    return tube(`${name} ${i + 1}`, part, y + h * Math.sin(a), r * Math.cos(a), r * Math.cos(b), h * (Math.sin(b) - Math.sin(a)), color, sides);
  }).flat();
  // ponta de cristal: nasce em (x, y, z) e aponta no angulo (0 = para cima, 90 = +X)
  const ponta = (name, part, x, y, z, angle, len, w, color, extra) =>
    B(name, part, [x - w / 2, y, z - w / 4], [w, len, w / 2], color, { rot: [0, 0, -angle], pivot: [x, y, z], top: [0.02, 0.02, 0, 0], ...extra });

  // joia facetada: duas piramides de base colada, centro em (x, y, z)
  const gema = (name, x, y, z, r, color, extra) => [
    B(`${name} baixo`, 'head', [x - r / 8, y - r, z - r / 8], [r / 4, r, r / 4], color, { top: [8, 8, 0, 0], ...extra }),
    B(`${name} cima`, 'head', [x - r, y, z - r], [r * 2, r, r * 2], color, { top: [0.12, 0.12, 0, 0], ...extra })];

  Object.assign(TEMPLATES, {
    // barra fofa, corpo que dobra para o lado e pompom pendurado na ponta
    'Gorro de Natal HD': () => {
      const red = '#d62f3f', fur = '#f4f6ff';
      const aro = (name, y, r0, r1, h, color, x, lean, sides = 16) => tube(name, 'head', y, r0, r1, h, color, sides, undefined, x, lean);
      return [...aro('barra baixo', 30.8, 5.3, 6, 0.8, '#e8ecf6'), ...aro('barra cima', 31.6, 6, 5.3, 1, fur),
        ...aro('gorro', 32.6, 5.3, 4, 2.6, red, 0, 0.6), ...aro('meio', 35.2, 4, 2.4, 2.2, red, 0.6, 1.8), ...aro('dobra', 37.4, 2.4, 1.3, 1.2, red, 2.4, 2.4),
        ...aro('cauda', 35.2, 0.8, 1.3, 3.4, '#b82836', 6.8, -2, 10),
        ...aro('pompom baixo', 32.8, 0.5, 1.6, 1.2, '#e8ecf6', 6.8, 0, 10), ...aro('pompom cima', 34, 1.6, 0.5, 1.2, fur, 6.8, 0, 10)];
    },
    'Chapéu de mago HD': () => {
      const roxo = '#3b2d86', ouro = '#f5c84c';
      const aro = (name, y, r0, r1, h, color, x, lean) => tube(name, 'head', y, r0, r1, h, color, 16, undefined, x, lean);
      return [...aro('aba borda', 31, 8.2, 8.6, 0.4, '#241c55'), ...aro('aba', 31.4, 8.6, 4.6, 0.9, '#2f2470'),
        ...aro('fita', 32.3, 4.7, 4.3, 1.5, ouro), ...aro('cone', 33.8, 4.3, 2.7, 3.6, roxo, 0, 0.3),
        ...aro('meio', 37.4, 2.7, 1.4, 3, roxo, 0.3, 1.1), ...aro('curva', 40.4, 1.4, 0.7, 1.8, roxo, 1.4, 2),
        ...aro('ponta', 40.6, 0.1, 0.7, 1.6, '#4a3aa0', 5.2, -1.8),
        ...gema('fivela', 0, 33, -4.6, 0.8, '#7ce7ff'),
        ...[[-25, 35.4, 3.9], [40, 36.6, 3.4], [150, 35, 4.2], [-110, 37.8, 2.8]].flatMap(([deg, y, r], i) =>
          gema(`estrela ${i + 1}`, 0, y, -r, 0.55, ouro, { rot: [0, deg, 0], pivot: [0, y, 0], fx: { type: 'shine', speed: 1 } }))];
    },
    'Cartola HD': () => [...tube('aba borda', 'head', 31.8, 6.6, 7, 0.5, '#101116'), ...tube('aba', 'head', 32.3, 7, 4.2, 0.3, '#1d1f27'),
      ...tube('fita', 'head', 32.6, 4.25, 4.2, 1.6, '#c8474f'), ...tube('copa', 'head', 34.2, 4.2, 4.6, 5, '#1d1f27'),
      ...tube('quina', 'head', 39.2, 4.6, 4.2, 0.4, '#343746'), ...tube('tampo', 'head', 39.6, 4.2, 0.1, 0.1, '#262833'),
      B('fivela', 'head', [-1, 32.7, -4.65], [2, 1.4, 0.3], '#f5c84c', { fx: { type: 'shine', speed: 1 } }), B('furo', 'head', [-0.5, 33, -4.75], [1, 0.8, 0.2], '#8a2a32')],
    'Coroa HD': () => [...tube('base', 'head', 31.2, 4.7, 4.9, 0.5, '#c9962e'), ...tube('aro', 'head', 31.7, 4.6, 4.7, 1.5, '#f5c84c'), ...tube('friso', 'head', 33.2, 5, 4.8, 0.4, '#ffe07a'),
      ...around(8, (i, a, deg) => {
        const alta = i % 2 === 0, h = alta ? 3 : 1.9, turn = { rot: [0, deg, 0], pivot: [0, 33, 0] };
        return [ponta(`ponta ${i + 1}`, 'head', 0, 33.5, -4.8, 0, h, 2.6, '#f5c84c', turn),
          ...gema(`perola ${i + 1}`, 0, 33.5 + h, -4.8, 0.45, '#fff6d6', turn),
          ...gema(`joia ${i + 1}`, 0, 32.45, -4.9, alta ? 0.65 : 0.45, alta ? '#e0455a' : '#4c8df0', { ...turn, fx: { type: 'shine', speed: 1 } })];
      }).flat()],
    'Asas de cristal HD': () => pair([[28, 12, 2.4, '#eaf7ff'], [50, 17, 3.2, '#bfe3ff'], [72, 18, 3.4, '#eaf7ff'], [94, 14, 3, '#bfe3ff'], [116, 11, 2.6, '#eaf7ff'], [140, 8, 2.2, '#bfe3ff']].flatMap(([ang, len, w, color], i) => {
      const extra = { anim: { ...flap, phase: i * 10 }, fx: { type: 'shine', speed: 1 } };
      const rad = ang * Math.PI / 180, x = 1.5 + Math.sin(rad) * 2.5, y = 20 + Math.cos(rad) * 2.5, z = 3 + i * 0.12;
      return [ponta(`cristal ${i + 1}`, 'body', x, y, z, ang, len, w, color, extra),
        ponta(`raiz ${i + 1}`, 'body', x, y, z, ang + 180, 2.5, w, '#6fa8e0', extra),
        ponta(`veio ${i + 1}`, 'body', x, y, z + w / 4, ang + 9, len * 0.55, w * 0.6, '#8fc8f5', extra)];
    }).concat(gema('nucleo', 1.2, 20, 3.6, 1.3, '#7ce7ff', { part: 'body', fx: { type: 'glow', speed: 1 } }))),
    'Auréola HD': () => {
      const fx = { anim: float(0.6, 8), fx: { type: 'glow', speed: 1 } };
      const aro = (name, y, r0, r1, color) => tube(name, 'head', y, r0, r1, 0.45, color, 24, fx);
      return [...aro('fora baixo', 34.1, 5.5, 5.9, '#e9b52c'), ...aro('fora cima', 34.55, 5.9, 5.5, '#ffe680'),
        ...aro('dentro cima', 34.55, 4.7, 5.5, '#fff6c2'), ...aro('dentro baixo', 34.1, 5.5, 4.7, '#f5c84c')];
    },
  });

  // ---------- chapeus e capas: pecas continuas ----------
  // a cabeca e quadrada, entao o aro e um quadrado de cantos chanfrados (h = meia largura, c = chanfro):
  // oito trapezios que fecham sem fresta e ligam a medida de baixo (h0, c0) a de cima (h1, c1)
  const wrap = (name, y, height, [h0, c0], [h1, c1], color, part = 'head') => Array.from({ length: 8 }, (_, i) => {
    const side = (h, c) => i % 2 ? [c * Math.SQRT2, (2 * h - c) / Math.SQRT2] : [2 * (h - c), h];
    const [w0, d0] = side(h0, c0), [w1, d1] = side(h1, c1), t = 0.3;
    return B(`${name} ${i + 1}`, part, [-w0 / 2, y, -d0 - t / 2], [w0, height, t], color,
      { rot: [0, i * 45, 0], pivot: [0, y, 0], top: [Math.max(0.02, w1 / w0), 1, 0, (d0 - d1) / t], shade: true });
  });
  // perfil = [altura, meia largura, chanfro] de baixo para cima; cada trecho tem sua cor
  const shell = (name, profile, colors, camada = name[0].toUpperCase() + name.slice(1)) => profile.slice(1).flatMap(([y1, h1, c1], i) => {
    const [y0, h0, c0] = profile[i];
    return wrap(`${name} ${i + 1}`, y0, +(y1 - y0).toFixed(2), [h0, c0], [h1, c1], colors[Math.min(i, colors.length - 1)]).map(c => Object.assign(c, { layer: camada }));
  });
  const P = (name, from, size, color, o) => B(name, 'head', from, size, color, { shade: true, ...o });

  const lenco = (top, bottom) => [
    ...shell('faixa', [[29.9, 4.32, 0.25], [30.8, 4.36, 0.25], [31.7, 4.32, 0.25]], [bottom, top]),
    P('no', [-0.55, 30.2, 4.3], [1.1, 0.9, 0.45], bottom),
    ...[-1, 1].map(s => P(s < 0 ? 'ponta esq' : 'ponta dir', [s * 0.5 - 0.35, 27.6, 4.6], [0.7, 3, 0.15], top,
      { rot: [8, 0, s * 16], pivot: [s * 0.3, 30.6, 4.7], top: [0.6, 1, 0, 0], anim: { type: 'sway', speed: 0.6, amp: 6, phase: s * 60 } })),
  ];
  const touca = (main, fold, puff) => [
    ...shell('barra', [[30.3, 4.75, 0.9], [30.7, 5.05, 1.1], [32, 5.05, 1.1], [32.4, 4.8, 1]], [fold]),
    ...shell('gorro', [[32.4, 4.8, 1], [33.9, 4.5, 1.4], [35.1, 3.8, 1.5], [35.9, 2.6, 1.2], [36.3, 0.05, 0.02]], [main]),
    ...shell('pompom', [[36, 0.4, 0.2], [36.5, 1.3, 0.7], [37.6, 1.3, 0.7], [38.2, 0.05, 0.02]], [puff]),
  ];
  const chapeu = (felt, dark, band) => [
    ...shell('aba borda', [[31.1, 7.9, 3.2], [31.45, 7.9, 3.2]], [dark]),
    ...shell('aba', [[31.45, 7.9, 3.2], [31.8, 4.8, 1]], [felt]),
    ...shell('fita', [[31.7, 4.85, 1], [32.9, 4.75, 1]], [band]),
    ...shell('copa', [[32.9, 4.7, 1], [34.8, 4.25, 1.3], [35.7, 3.5, 1.3], [35.9, 2.2, 0.9], [35.6, 0.05, 0.02]].slice(0, 4), [felt]),
    ...shell('tampo', [[35.9, 2.2, 0.9], [36, 0.05, 0.02]], [dark]),
  ];
  const bone = (main, dark) => [
    ...shell('copa', [[30.6, 4.7, 0.8], [32.2, 4.7, 1], [33.4, 4.2, 1.5], [34.2, 2.9, 1.3], [34.6, 0.05, 0.02]], [main]),
    ...shell('barra', [[30.45, 4.85, 0.9], [30.9, 4.85, 0.9]], [dark]),
    P('botao', [-0.6, 34.4, -0.6], [1.2, 0.5, 1.2], dark),
    P('aba', [-4, 30.6, -8.6], [8, 0.45, 3.9], dark, { rot: [-6, 0, 0], pivot: [0, 30.8, -4.7] }),
  ];
  // capa: um pano unico (sem emendas), com o desenho pintado nas faces
  function manto(cima, baixo, borda, emblema) {
    const c = B('capa', 'body', [-5, 8, 2.35], [10, 16, 0.5], cima, { layer: 'Capa', rot: [-7, 0, 0], pivot: [0, 24, 2.35], anim: { type: 'sway', speed: 0.45, amp: 5 } });
    syncFaces(c, 2);
    const de = hex(cima), ate = hex(baixo), friso = hex(borda), sinal = emblema && hex(emblema);
    for (const f of ['south', 'north']) {
      const { w, h, d } = c.faces[f];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const t = y / (h - 1), lado = Math.min(x, w - 1 - x), pe = h - 1 - y;
        // dobras suaves do tecido
        const dobra = 1 + 0.09 * Math.sin(x / w * Math.PI * 5) * (0.35 + t);
        let rgb = de.map((v, k) => (v + (ate[k] - v) * t) * dobra);
        if (lado === 0 || pe === 0 || y === 0 || lado === 2 || pe === 2) rgb = friso;
        const losango = Math.abs(x - (w - 1) / 2) + Math.abs(y - h * 0.4) * 0.8;
        if (sinal && (losango <= 4 && losango > 2.2 || losango <= 1)) rgb = sinal;
        d.set([...rgb, 255], (y * w + x) * 4);
      }
    }
    return [c];
  }

  Object.assign(TEMPLATES, {
    'Bandana curva': () => lenco('#c8474f', '#a53038'),
    'Bandana de booster': () => lenco('#ff73fa', '#9b59f5'),
    'Bandana': () => lenco('#3d6fe0', '#2b59c3'),
    'Gorro de lã': () => touca('#c8474f', '#e8ecf6', '#ffffff'),
    'Chapéu cowboy': () => chapeu('#8a5a32', '#6b4126', '#2b1a10'),
    'Chapéu de palha': () => chapeu('#e3c16f', '#c9a24f', '#c8474f'),
    'Boné curvo': () => bone('#2b59c3', '#1c3b85'),
    'Boné': () => bone('#c8474f', '#8e2b33'),
    'Capa ondulada': () => manto('#7d69e0', '#3d2f8f', '#d7ceff'),
    'Capa de booster': () => manto('#4a1a75', '#1f0838', '#ff73fa', '#ff9dfc'),
  });
  // a coroa redonda era atravessada pelos cantos da cabeca: senta em cima
  const coroa = TEMPLATES['Coroa HD'];
  TEMPLATES['Coroa HD'] = () => coroa().map(c => Object.assign(c, { from: [c.from[0], c.from[1] + 1.1, c.from[2]], pivot: [c.pivot[0], c.pivot[1] + 1.1, c.pivot[2]] }));
  // as versoes antigas de aros soltos saem: ficam so as lisas
  for (const nome of ['Cartola', 'Chapéu de mago', 'Gorro de Natal', 'Coroa', 'Auréola']) delete TEMPLATES[nome];

  // aureola, aneis, tiara e capacete tambem fechados, sem blocos soltos
  const viking = TEMPLATES['Capacete viking'], tiara = TEMPLATES['Tiara de princesa'];
  const ARCO = ['#ff4d5e', '#ff9a3d', '#ffe04a', '#5fd068', '#3fd0e0', '#4d7bff', '#8b5cf6', '#ff73c6'];
  Object.assign(TEMPLATES, {
    'Auréola arco-íris': () => tube('arco', 'head', 34.3, 5.4, 5.4, 0.5, '#ffffff', 16, { anim: float(0.6, 8), fx: { type: 'rainbow', speed: 1 }, shade: true })
      .map((c, i) => Object.assign(c, { color: ARCO[i % 8], layer: 'Arco', fx: { type: 'rainbow', speed: 1, off: i / 16 } })),
    'Anéis de poder': () => [[8, '#8b7bff', 0.3], [18, '#4cd3f0', -0.2]].flatMap(([y, a, v], k) =>
      tube(`anel ${k + 1}`, 'root', y, 10, 10, 0.6, a, 24, { anim: spin(v), shade: true }).map((c, i) => Object.assign(c, { layer: `Anel ${k + 1}`, fx: { type: 'glow', speed: 1, off: k / 2 } }))),
    'Capacete viking': () => [...shell('aro', [[29.8, 4.45, 0.6], [31, 4.45, 0.6]], ['#7a4b2a']),
      ...shell('casco', [[31, 4.45, 0.7], [32.8, 4.3, 1.4], [34.1, 3.5, 1.4], [34.8, 2, 0.9], [35, 0.05, 0.02]], ['#7d8298', '#888da3', '#7d8298', '#888da3']),
      ...viking().filter(c => /^(nasal|chifre)/.test(c.name)).map(c => Object.assign(c, { layer: c.name.startsWith('nasal') ? 'Nasal' : 'Chifres' })),
      P('crista', [-0.5, 34.5, -2.6], [1, 0.8, 5.2], '#c9ccd8', { layer: 'Crista' })],
    'Tiara de princesa': () => [...shell('aro', [[31.4, 4.5, 0.6], [32.1, 4.5, 0.6]], ['#f5c84c']),
      ...[[0, 3.2, 2], [-1.9, 2.1, 1.6], [1.9, 2.1, 1.6], [-3.4, 1.2, 1.2], [3.4, 1.2, 1.2]].map(([x, h, w], i) => ponta(`ponta ${i + 1}`, 'head', x, 32, -4.65, 0, h, w, '#ffd95e', { layer: 'Pontas', shade: true })),
      ...[[0, 33, 0.7, '#ff73c6'], [-1.9, 32.3, 0.45, '#4cd3f0'], [1.9, 32.3, 0.45, '#4cd3f0']].flatMap(([x, y, r, cor], i) => gema(`joia ${i + 1}`, x, y, -4.95, r, cor, { layer: 'Joias', fx: { type: 'shine', speed: 1 } }))],
  });

  const CATEGORIES = {
    'HD': ['Gorro de Natal HD', 'Chapéu de mago HD', 'Cartola HD', 'Coroa HD', 'Asas de cristal HD', 'Auréola HD'],
    'Realistas': ['Bandana curva', 'Bandana de booster', 'Gorro de lã', 'Chapéu cowboy', 'Boné curvo', 'Capa ondulada', 'Capa de booster'],
    'Animados': ['Auréola arco-íris', 'Asas de energia', 'Coração pulsante', 'Cristais orbitais'],
    'Chapéus e cabeça': ['Chapéu de palha', 'Tiara de princesa', 'Boné', 'Capacete viking', 'Orelhas de gato', 'Chifres', 'Bandana', 'Fones de ouvido'],
    'Rosto': ['Óculos', 'Máscara'],
    'Escudos': ['Escudo de cavaleiro', 'Escudo redondo', 'Escudo nas costas', 'Escudos orbitais'],
    'Asas': ['Asas de anjo', 'Asas de dragão', 'Asas de fada', 'Asas de borboleta'],
    'Costas e corpo': ['Mochila', 'Tridente nas costas', 'Espada nas costas', 'Aljava com flechas', 'Katana na cintura', 'Ombreiras', 'Cauda', 'Botas aladas'],
    'Auras e pets': ['Aura orbital', 'Lampião flutuante', 'Aura de chamas', 'Aura de estrelas', 'Anéis de poder', 'Pet fantasma'],
  };

  const PRIMITIVES = {
    'Cubo': () => [B('cubo', 'body', [-2, 16, 3], [4, 4, 4], '#8b7bff')],
    'Placa': () => [B('placa', 'body', [-4, 14, 3], [8, 8, 0.4], '#8b7bff')],
    'Haste': () => [B('haste', 'body', [-0.5, 12, 3], [1, 12, 1], '#8b7bff')],
    'Anel': () => ring('anel', 'head', 0, 34, 0, 6, 16, [2.6, 1, 1], '#8b7bff'),
    'Disco': () => [0, 30, 60, 90, 120, 150].map((a, i) => B(`disco ${i + 1}`, 'head', [-5, 34 + i * 0.01, -1.4], [10, 1, 2.8], '#8b7bff', { rot: [0, a, 0] })),
    'Escada': () => Array.from({ length: 5 }, (_, i) => B(`degrau ${i + 1}`, 'body', [-4 + i * 2, 14 + i * 2, 3], [2, 2, 2], '#8b7bff')),
    'Esfera': () => [[2, 0], [4, 1], [4, 2], [4, 3], [2, 4]].map(([r, y], i) => B(`esfera ${i + 1}`, 'head', [-r / 2 - (i % 4 ? 1 : 0), 34 + y, -r / 2 - (i % 4 ? 1 : 0)], [r + (i % 4 ? 2 : 0), 1, r + (i % 4 ? 2 : 0)], '#8b7bff')),
  };

  // material de cada peca HD, pela cor
  const MATERIAL = { pelo: ['#f4f6ff', '#e8ecf6', '#ffffff'], veludo: ['#d62f3f', '#b82836', '#3b2d86', '#2f2470', '#4a3aa0', '#241c55'],
    tecido: ['#c8474f', '#1d1f27', '#101116', '#262833', '#343746'], metal: ['#f5c84c', '#ffe07a', '#c9962e'] };
  for (const name of ['Gorro de Natal HD', 'Chapéu de mago HD', 'Cartola HD', 'Coroa HD']) {
    const make = TEMPLATES[name];
    TEMPLATES[name] = () => make().map(c => Object.assign(c, { tex: Object.keys(MATERIAL).find(k => MATERIAL[k].includes(c.color)) }));
  }

  Object.assign(PRIMITIVES, {
    'Cilindro HD': () => tube('cilindro', 'head', 32, 4, 4, 4, '#8b7bff'),
    'Cone HD': () => tube('cone', 'head', 32, 4, 0.1, 6, '#8b7bff'),
    'Cúpula HD': () => cupula('cupula', 'head', 32, 4.5, 4, '#8b7bff'),
    'Cristal HD': () => [ponta('cristal', 'body', 0, 18, 3, 0, 8, 3, '#bfe3ff'), ponta('base', 'body', 0, 18, 3, 180, 3, 3, '#8fbfe6')],
  });


  // ---------- armas, lampiao, auras e formas ----------
  // inclina um conjunto inteiro (pecas que so giram em Y) em torno do mesmo ponto, sem desmontar
  const inclinar = (list, ang, P) => list.map(c => {
    const meio = c.from.map((v, i) => v + c.size[i] / 2), at = rotate(rotate(meio, c.rot, c.pivot), [0, -c.rot[1], 0], P);
    return Object.assign(c, { from: at.map((v, i) => v - c.size[i] / 2), rot: [0, c.rot[1], ang], pivot: [...P] });
  });
  const mover = (list, x, z, o) => list.map(c => Object.assign(c, { from: [c.from[0] + x, c.from[1], c.from[2] + z], pivot: [c.pivot[0] + x, c.pivot[1], c.pivot[2] + z] }, o));
  const camada = (layer, list) => list.map(c => Object.assign(c, { layer, shade: true }));
  const caixa = (name, part, from, size, color, o) => B(name, part, from, size, color, o);
  // cilindro/cone vertical com centro em (x, z)
  const rolo = (name, part, x, y, z, r0, r1, h, color, sides = 12, o) => mover(tube(name, part, y, r0, r1, h, color, sides), x, z, o);

  function tridente() {
    const P = [0, 18, 3.4], ouro = '#f5c84c', agua = '#4cd3f0', claro = '#d8fbff';
    const dente = (name, x, y, len, w) => ponta(name, 'body', x, y, 3.4, 0, len, w, claro, { fx: { type: 'shine', speed: 1 } });
    return inclinar([
      ...camada('Cabo', rolo('cabo', 'body', 0, 5, 3.4, 0.5, 0.5, 22, '#1f5663', 8)),
      ...camada('Anéis', [6, 13, 20, 26].flatMap((y, i) => rolo(`anel ${i + 1}`, 'body', 0, y, 3.4, 0.75, 0.75, 0.7, ouro, 8))),
      ...camada('Lâminas', [
        ponta('pe', 'body', 0, 5, 3.4, 180, 2.4, 1.4, agua),
        caixa('travessa', 'body', [-3, 27, 2.9], [6, 1.1, 1], agua),
        ...[-1, 1].flatMap(s => [caixa(`braco ${s}`, 'body', [s * 3 - 0.55, 27, 2.9], [1.1, 3.6, 1], agua), dente(`dente ${s}`, s * 3, 30.6, 3, 1.3)]),
        caixa('haste', 'body', [-0.6, 27.6, 2.9], [1.2, 5, 1], agua), dente('dente meio', 0, 32.6, 4, 1.6)]),
      ...camada('Joia', [caixa('gema', 'body', [-0.55, 27, 2.75], [1.1, 1.1, 1.3], '#f5c84c', { fx: { type: 'glow', speed: 1 } })]),
    ], -32, P);
  }
  function katana() {
    // lamina curva: cada trecho inclina um pouco mais que o anterior
    const x = -4.7, bainha = [];
    let y = 11.1, z = -3, ang = 4;
    for (let i = 0; i < 6; i++, ang += 4) {
      const len = 2.8, rad = ang * Math.PI / 180;
      bainha.push(caixa(`bainha ${i + 1}`, 'body', [x - 0.45, y - 0.7, z], [0.9, 1.4, len + 0.25], i === 5 ? '#f5c84c' : '#17181f', { rot: [ang, 0, 0], pivot: [x, y, z] }));
      y -= Math.sin(rad) * len; z += Math.cos(rad) * len;
    }
    const cabo = (name, y0, z0, w, h, d, color) => caixa(name, 'body', [x - w / 2, y0 - h / 2, z0], [w, h, d], color, { rot: [4, 0, 0], pivot: [x, 11.1, -3] });
    return [...camada('Bainha', bainha),
      ...camada('Guarda', [cabo('guarda', 11.1, -3.6, 1.9, 2.5, 0.6, '#f5c84c'), cabo('anel da guarda', 11.1, -3, 1.2, 1.7, 0.5, '#f5c84c')]),
      ...camada('Cabo', [cabo('cabo', 11.1, -8.4, 0.85, 1.15, 4.8, '#f4f6ff'), ...[0, 1, 2, 3].map(i => cabo(`trança ${i + 1}`, 11.1, -8 + i * 1.15, 1, 1.3, 0.6, '#c8283c')), cabo('pomo', 11.1, -9.2, 1.1, 1.45, 0.8, '#f5c84c')]),
      ...camada('Cordão', [caixa('cordao', 'body', [x - 0.6, 10.1, -0.6], [1.2, 1.9, 0.6], '#c8283c'), caixa('pendente', 'body', [x - 0.75, 7.5, -0.5], [0.25, 2.8, 0.4], '#c8283c', { anim: { type: 'sway', speed: 0.7, amp: 8 } })])];
  }
  function aljava() {
    const P = [0, 18, 3.9], couro = '#8a5a32', escuro = '#5e3b20', ouro = '#f5c84c';
    const flechas = [[-1, 0, 25.4], [0.9, -0.5, 26.4], [0.1, 0.8, 24.8]].flatMap(([dx, dz, topo], i) => [
      caixa(`flecha ${i + 1}`, 'body', [dx - 0.15, 20, 3.9 + dz - 0.15], [0.3, topo - 18, 0.3], '#d9c8a8'),
      ...[0, 90].map(g => caixa(`pena ${i + 1}-${g}`, 'body', [dx - 0.8, topo - 0.2, 3.9 + dz - 0.08], [1.6, 2, 0.16], i % 2 ? '#f4f6ff' : '#e8384f', { rot: [0, g + 20, 0], pivot: [dx, topo, 3.9 + dz] }))]);
    return inclinar([
      ...camada('Aljava', [...rolo('fundo', 'body', 0, 11, 3.9, 0.1, 1.5, 0.4, escuro), ...rolo('corpo', 'body', 0, 11.4, 3.9, 1.5, 1.95, 10.4, couro)]),
      ...camada('Detalhes', [...rolo('bico', 'body', 0, 11.3, 3.9, 1.75, 1.8, 1.4, ouro), ...rolo('boca', 'body', 0, 21, 3.9, 2.15, 2.15, 1.2, ouro), ...rolo('cinta', 'body', 0, 16, 3.9, 1.95, 2, 0.8, escuro)]),
      ...camada('Flechas', flechas),
    ], -28, P);
  }
  function lampiao() {
    const x = -11, ferro = '#2b2620', bronze = '#8a6a3a';
    const anda = o => mover(o, x, 0, { anim: float(0.5, 10) });
    const aro = (name, perfil, cores, o) => anda(shell(name, perfil, cores, name).map(c => Object.assign(c, { part: 'root', ...o })));
    const barra = (name, from, size, color) => caixa(name, 'root', from, size, color, { anim: float(0.5, 10) });
    return [
      ...aro('Base', [[20.8, 0.6, 0.3], [21.6, 2.3, 0.8], [22.2, 2.7, 0.9], [22.8, 2.4, 0.8]], [bronze, ferro, bronze]),
      ...aro('Vidro', [[22.8, 1.8, 0.7], [24.2, 2.25, 0.9], [25.8, 2.25, 0.9], [27.2, 1.8, 0.7]], ['#ffd166'], { fx: { type: 'glow', speed: 2 }, shade: false }),
      ...camada('Grades', [[-2.2, -2.2], [1.75, -2.2], [-2.2, 1.75], [1.75, 1.75]].map(([dx, dz], i) => barra(`grade ${i + 1}`, [x + dx, 22.6, dz], [0.45, 4.8, 0.45], ferro))),
      ...aro('Teto', [[27.2, 2.6, 0.9], [27.8, 2.7, 0.9], [29.2, 1.3, 0.6], [29.8, 1, 0.4], [30, 0.05, 0.02]], [bronze, ferro, bronze, ferro]),
      ...camada('Alça', [barra('alca esq', [x - 1.1, 29.6, -0.2], [0.35, 2, 0.4], bronze), barra('alca dir', [x + 0.75, 29.6, -0.2], [0.35, 2, 0.4], bronze), barra('alca topo', [x - 1.1, 31.4, -0.2], [2.2, 0.35, 0.4], bronze)]),
    ];
  }
  // joia solta no espaco: duas piramides coladas pela base
  const orbe = (name, x, y, z, r, color, o) => gema(name, x, y, z, r, color, { part: 'root', ...o });
  const chamas = () => camada('Chamas', around(10, (i, a) => {
    const x = Math.cos(a) * 9, z = Math.sin(a) * 9, alto = 4 + (i % 3) * 1.4;
    const lingua = (n, dx, len, w, color, ang) => ponta(`chama ${i + 1}-${n}`, 'root', x + dx, 0.8, z, ang, len, w, color, { anim: { type: 'pulse', speed: 1.2 + (i % 3) * 0.4, amp: 14, phase: i * 36 }, fx: { type: 'glow', speed: 2 } });
    return [lingua(1, 0, alto, 2.4, '#e8483c', 0), lingua(2, -0.6, alto * 0.7, 1.6, '#ff8a3d', -14), lingua(3, 0.6, alto * 0.75, 1.6, '#ff8a3d', 14), lingua(4, 0, alto * 0.5, 1.2, '#ffd166', 0),
      ponta(`brasa ${i + 1}`, 'root', x, 0.8, z, 180, 0.8, 2.4, '#b8322a', {})];
  }).flat());
  const estrelas = () => camada('Estrelas', Array.from({ length: 10 }, (_, i) => {
    const a = i * 2.4, r = 10 + (i % 3) * 2, y = 4 + i * 3, x = Math.cos(a) * r, z = Math.sin(a) * r, cor = i % 2 ? '#ffffff' : '#ffd95e';
    return [0, 90, 180, 270].map(g => ponta(`estrela ${i + 1}-${g}`, 'root', x, y, z, g, g % 180 ? 1.4 : 2, 1, cor, { anim: { type: 'orbit', speed: 0.15 + (i % 3) * 0.05, amp: 0 }, fx: { type: 'stars', speed: 1 } }));
  }).flat());
  const orbes = () => camada('Orbes', around(8, (i, a) => {
    const em = (g, r, y) => orbe(`orbe ${i + 1}-${g}`, Math.cos(a - g * 0.17) * 13, y, Math.sin(a - g * 0.17) * 13, r, ['#d8fbff', '#4cd3f0', '#2aa9d8'][g], { anim: { type: 'orbit', speed: 0.25, amp: 0 }, fx: { type: 'glow', speed: 2 } });
    const y = 16 + (i % 2 ? 1.5 : -1.5);
    return [...em(0, 1.2, y), ...em(1, 0.7, y), ...em(2, 0.4, y)];
  }).flat());

  function espada() {
    const z = 2.9, aco = '#dfe4ee', ouro = '#f5c84c', couro = '#5e3b20';
    const P = (n, x, y, w, h, d, cor, o) => caixa(n, 'body', [x - w / 2, y, z - d / 2], [w, h, d], cor, o);
    return inclinar([
      ...camada('Lâmina', [P('lamina', 0, 10, 2, 16, 0.5, aco, { fx: { type: 'shine', speed: 1 } }), P('nervura', 0, 11, 0.5, 14, 0.7, '#9aa3b8'), ponta('ponta', 'body', 0, 10, z, 180, 2.8, 2, aco)]),
      ...camada('Guarda', [P('guarda', 0, 26, 6, 1, 1.1, ouro), ...[-1, 1].map(s => P(`ponteira ${s}`, s * 3, 25.6, 1, 1.8, 1.3, ouro))]),
      ...camada('Cabo', [P('punho', 0, 27, 1, 4, 0.9, couro), ...[0, 1, 2].map(i => P(`volta ${i + 1}`, 0, 27.6 + i * 1.2, 1.2, 0.45, 1.1, '#2b1a10'))]),
      ...camada('Joia', [...gema('pomo', 0, 31.8, z, 1, ouro, { part: 'body' }), ...gema('rubi', 0, 26.5, z + 0.6, 0.55, '#e8384f', { part: 'body', fx: { type: 'glow', speed: 1 } })]),
    ], 40, [0, 19, z]);
  }
  function mochila() {
    const base = TEMPLATES_MOCHILA().filter(c => !/^(saco|amarra)/.test(c.name));
    // rolo deitado: dois blocos cruzados fazem um octogono
    const rolo8 = (n, x, w, r, cor) => [0, 45].map(g => caixa(`${n} ${g}`, 'body', [x - w / 2, 23.4 - r / 2.6, 3.6 - r], [w, r / 1.3, r * 2], cor, { rot: [g, 0, 0], pivot: [x, 23.4, 3.6] }))
      .concat([90, 135].map(g => caixa(`${n} ${g}`, 'body', [x - w / 2, 23.4 - r / 2.6, 3.6 - r], [w, r / 1.3, r * 2], cor, { rot: [g, 0, 0], pivot: [x, 23.4, 3.6] })));
    return [...camada('Bolsa', base), ...camada('Saco de dormir', rolo8('saco', 0, 8.8, 1.4, '#4f7a52')),
      ...camada('Amarras', [-2.4, 2.4].flatMap((x, i) => rolo8(`amarra ${i + 1}`, x, 0.8, 1.55, '#2f4a33')))];
  }
  const TEMPLATES_MOCHILA = TEMPLATES['Mochila'];

  Object.assign(TEMPLATES, {
    'Mochila': mochila, 'Espada nas costas': espada,
    'Tridente nas costas': tridente, 'Katana na cintura': katana, 'Aljava com flechas': aljava, 'Lampião flutuante': lampiao,
    'Aura de chamas': chamas, 'Aura de estrelas': estrelas, 'Aura orbital': orbes,
  });
  Object.assign(PRIMITIVES, {
    'Anel': () => tube('anel', 'head', 33.5, 6, 6, 1, '#8b7bff', 24),
    'Disco': () => [...tube('borda', 'head', 34, 5, 5, 0.8, '#8b7bff', 24), ...tube('tampa', 'head', 34.8, 5, 0.1, 0.05, '#8b7bff', 24), ...tube('fundo', 'head', 33.95, 0.1, 5, 0.05, '#8b7bff', 24)],
    'Esfera': () => [...cupula('cima', 'head', 36, 3, 3, '#8b7bff'), ...Array.from({ length: 4 }, (_, i) => {
      const a = i / 4 * Math.PI / 2, b = (i + 1) / 4 * Math.PI / 2;
      return tube(`baixo ${i + 1}`, 'head', 36 - 3 * Math.sin(b), 3 * Math.cos(b), 3 * Math.cos(a), 3 * (Math.sin(b) - Math.sin(a)), '#8b7bff');
    }).flat()],
  });

  // aumenta/diminui um conjunto de pecas em torno do centro dele
  function scale(cubes, k) {
    const mid = [0, 1, 2].map(i => (Math.min(...cubes.map(c => c.from[i])) + Math.max(...cubes.map(c => c.from[i] + c.size[i]))) / 2);
    for (const c of cubes) {
      c.from = c.from.map((v, i) => mid[i] + (v - mid[i]) * k);
      c.pivot = c.pivot.map((v, i) => mid[i] + (v - mid[i]) * k);
      c.size = c.size.map(v => Math.min(64, Math.max(0.1, v * k)));
    }
  }

  // desenho 2D vira 3D: junta pixels vizinhos da mesma cor em placas
  function voxelize(data, w, h) {
    const px = 16 / Math.max(w, h);
    let rects;
    for (const step of [1, 32, 64, 128]) { // muitas pecas: reduz as cores e tenta de novo
      const color = Array.from({ length: w * h }, (_, i) => data[i * 4 + 3] < 128 ? null :
        '#' + [0, 1, 2].map(k => Math.min(255, Math.floor(data[i * 4 + k] / step) * step + (step >> 1)).toString(16).padStart(2, '0')).join(''));
      rects = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const col = color[y * w + x];
        if (!col) continue;
        let rw = 1, rh = 1;
        while (x + rw < w && color[y * w + x + rw] === col) rw++;
        while (y + rh < h && color.slice((y + rh) * w + x, (y + rh) * w + x + rw).every(c => c === col)) rh++;
        for (let j = y; j < y + rh; j++) color.fill(null, j * w + x, j * w + x + rw);
        rects.push([x, y, rw, rh, col]);
      }
      if (rects.length <= 300) break;
    }
    return rects.map(([x, y, rw, rh, col], i) => cube({ name: `pixel ${i + 1}`, part: 'body', color: col,
      from: [(w / 2 - x - rw) * px, 18 + (h / 2 - y - rh) * px, 3], size: [rw * px, rh * px, 1] }));
  }

  // recorta a regiao uv [x1,y1,x2,y2] da textura (aceita invertida)
  function crop(img, [x1, y1, x2, y2]) {
    const w = Math.min(256, Math.max(1, Math.round(Math.abs(x2 - x1)))), h = Math.min(256, Math.max(1, Math.round(Math.abs(y2 - y1))));
    const d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.floor(x1 + (x2 - x1) * (x + 0.5) / w), sy = Math.floor(y1 + (y2 - y1) * (y + 0.5) / h);
      if (sx >= 0 && sy >= 0 && sx < img.w && sy < img.h) d.set(img.d.subarray((sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4), (y * w + x) * 4);
    }
    return { w, h, d };
  }

  // .bbmodel do Blockbench -> pecas. textures = [{w,h,d}] ja decodificadas, na ordem do arquivo
  function fromBbmodel(bb, textures) {
    if (!bb || !Array.isArray(bb.elements)) throw new Error('Não é um arquivo .bbmodel');
    const partOf = {};
    const walk = (nodes, part) => (nodes || []).forEach(o => {
      if (typeof o === 'string') partOf[o] = part;
      else walk(o.children, PARTS[o.name] ? o.name : part);
    });
    walk(bb.outliner, 'body');
    const vec = (a, def) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? a : def);
    const list = bb.elements.filter(e => (e.type || 'cube') === 'cube' && vec(e.from) && vec(e.to));
    if (!list.length) throw new Error('O arquivo não tem cubos (malhas não são suportadas)');
    if (list.length > 1000) throw new Error('Mais de 1000 cubos');
    return list.map(e => {
      const inf = Number(e.inflate) || 0;
      const c = cube({ name: String(e.name || 'cubo'), part: partOf[e.uuid] || 'body', from: e.from.map(v => v - inf),
        size: e.to.map((v, i) => Math.min(64, Math.max(0.1, v - e.from[i] + inf * 2))), rot: vec(e.rotation, [0, 0, 0]), pivot: vec(e.origin, [0, 0, 0]).slice(), color: '#c9ccd8' });
      c.faces = {};
      for (const f of FACES) {
        const face = e.faces?.[f], t = face && textures[face.texture];
        if (!t || !Array.isArray(face.uv)) continue;
        const meta = bb.textures[face.texture];
        const kx = t.w / (meta.uv_width || bb.resolution?.width || t.w), ky = t.h / (meta.uv_height || bb.resolution?.height || t.h);
        c.faces[f] = crop(t, face.uv.map((v, i) => v * (i % 2 ? ky : kx)));
      }
      return c;
    });
  }

  // ---------- efeitos de cor animados ----------
  const FRAMES = 20; // um ciclo de 2 s, 2 ticks por quadro
  const hue = h => [0, 2 / 3, 1 / 3].map(o => 255 * Math.min(1, Math.max(0, Math.abs(((h + o) % 1) * 6 - 3) - 1)));

  function effect(data, w, h, type, phase) {
    const d = data.slice(), p = ((phase % 1) + 1) % 1, TAU = Math.PI * 2;
    if (type === 'none') return d;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let white = 0;
      if (type === 'rainbow') {
        const light = (d[i] + d[i + 1] + d[i + 2]) / 765 * 0.6 + 0.4;
        hue(p + y / h * 0.4).forEach((v, k) => (d[i + k] = v * light));
      }
      if (type === 'glow') white = 0.3 + 0.3 * Math.sin(p * TAU);
      if (type === 'wave') white = 0.8 * Math.max(0, Math.cos((y / h + p) * TAU)) ** 6;
      if (type === 'shine') white = 0.9 * Math.max(0, Math.cos(((x / w + y / h) / 2 - p) * TAU)) ** 16;
      if (type === 'stars') { const n = (x * 73 + y * 151 + x * y * 7) % 61; if (n < 2) white = Math.max(0, Math.sin((p + n / 2 + x / 17) * TAU)); }
      if (type === 'blink' && p >= 0.5) d[i + 3] = 0;
      if (white > 0) for (let k = 0; k < 3; k++) d[i + k] += (255 - d[i + k]) * white;
    }
    return d;
  }

  const hasFx = cubes => cubes.some(c => c.fx && c.fx.type !== 'none');

  // todos os quadros do atlas empilhados (formato .mcmeta do Java)
  function atlasStrip(cubes) {
    const first = pack(cubes, 0), data = new Uint8ClampedArray(first.data.length * FRAMES);
    for (let i = 0; i < FRAMES; i++) data.set(pack(cubes, i / FRAMES).data, i * first.data.length);
    return { W: first.W, H: first.W * FRAMES, data };
  }

  // ---------- textura / atlas ----------
  function pack(cubes, phase) {
    const items = cubes.flatMap(c => FACES.map(f => ({ c, f, w: c.faces[f].w, h: c.faces[f].h }))).sort((a, b) => b.h - a.h);
    for (let W = 16; ; W *= 2) {
      let x = 0, y = 0, row = 0, ok = true;
      for (const r of items) {
        if (r.w > W) { ok = false; break; }
        if (x + r.w > W) { x = 0; y += row; row = 0; }
        r.x = x; r.y = y; x += r.w; row = Math.max(row, r.h);
      }
      if (!ok || y + row > W) continue;
      const data = new Uint8ClampedArray(W * W * 4), uv = {};
      for (const r of items) {
        const fx = r.c.fx, src = phase === undefined || !fx || fx.type === 'none' ? r.c.faces[r.f].d
          : effect(r.c.faces[r.f].d, r.w, r.h, fx.type, phase * fx.speed + (fx.off || 0)); // off: defasa a peca, a cor corre em volta
        for (let j = 0; j < r.h; j++) data.set(src.subarray(j * r.w * 4, (j + 1) * r.w * 4), ((r.y + j) * W + r.x) * 4);
        (uv[r.c.id] = uv[r.c.id] || {})[r.f] = [r.x, r.y, r.w, r.h];
      }
      return { W, H: W, data, uv };
    }
  }

  // ---------- exportacao ----------
  const n = v => Math.round(v * 1000) / 1000;
  const slug = s => (s || 'cosmetico').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'cosmetico';
  const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

  function bbmodel(m, atlas, pngUrl) {
    const elements = m.cubes.map((c, i) => ({
      name: c.name, type: 'cube', uuid: uuid(i + 1), from: c.from.map(n), to: to(c).map(n), origin: c.pivot.map(n), rotation: c.rot, box_uv: false,
      faces: Object.fromEntries(FACES.map(f => { const [x, y, w, h] = atlas.uv[c.id][f]; return [f, { uv: [x, y, x + w, y + h], texture: 0 }]; })),
    }));
    const groups = {};
    m.cubes.forEach((c, i) => {
      if (!keyedLayer(m, c)) return;
      const name = keyBone(m, c);
      (groups[name] ||= { name, uuid: uuid(950000 + i), origin: layerPivot(m, layerOf(c), mirrored(m, c)), part: c.part, children: [] }).children.push(elements[i].uuid);
    });
    const animations = (m.anims || []).map((a, i) => ({
      uuid: uuid(970000 + i), name: a.name, loop: a.loop === 'once' ? 'once' : a.loop === 'hold' ? 'hold' : 'loop', length: a.len,
      animators: Object.fromEntries(Object.entries(keyBones(m, a)).map(([bone, c]) => [groups[bone].uuid, { name: bone, type: 'bone',
        keyframes: Object.entries(CHANNELS).flatMap(([ch, [field, conv]]) => channel(a.tracks[layerOf(c)], mirrored(m, c), field, conv)
          .map(([time, [x, y, z]]) => ({ channel: ch, time, interpolation: 'linear', data_points: [{ x, y, z }] }))) }])),
    }));
    const outliner = Object.keys(PARTS).map((p, i) => ({ name: p, uuid: uuid(900000 + i), origin: PARTS[p], children: [...elements.filter((_, k) => m.cubes[k].part === p && !keyedLayer(m, m.cubes[k])).map(e => e.uuid), ...Object.values(groups).filter(g => g.part === p)] })).filter(g => g.children.length);
    return JSON.stringify({ meta: { format_version: '4.10', model_format: 'free', box_uv: false }, name: m.name, resolution: { width: atlas.W, height: atlas.H }, elements, outliner, animations,
      textures: [{ name: slug(m.name) + '.png', id: '0', uuid: uuid(999999), source: pngUrl }] });
  }

  const BPIVOT = p => [-p[0] || 0, p[1], p[2]];
  const boneName = (c, i) => (c.anim.type === 'none' ? c.part : `${slug(c.name)}_${i}`);
  const bonePivot = c => (c.anim.type === 'orbit' ? [0, c.pivot[1], 0] : c.pivot);

  function bedrock(m, atlas) {
    const bones = {};
    const bone = (name, pivot, parent) => bones[name] || (bones[name] = { name, ...(parent && { parent }), pivot: BPIVOT(pivot).map(n), cubes: [] });
    m.cubes.forEach((c, i) => {
      bone(c.part, PARTS[c.part]);
      let parent = c.part;
      if (keyedLayer(m, c)) { parent = keyBone(m, c); bone(parent, layerPivot(m, layerOf(c), mirrored(m, c)), c.part); }
      const b = c.anim.type === 'none' ? bones[parent] : bone(boneName(c, i), bonePivot(c), parent);
      const cb = { origin: [n(-(c.from[0] + c.size[0])), n(c.from[1]), n(c.from[2])], size: c.size.map(n), uv: {} };
      if (c.rot.some(v => v)) { cb.pivot = BPIVOT(c.pivot).map(n); cb.rotation = [-c.rot[0] || 0, -c.rot[1] || 0, c.rot[2]]; }
      for (const f of FACES) {
        const [x, y, w, h] = atlas.uv[c.id][f];
        cb.uv[f] = f === 'up' || f === 'down' ? { uv: [x + w, y + h], uv_size: [-w, -h] } : { uv: [x, y], uv_size: [w, h] };
      }
      b.cubes.push(cb);
    });
    return JSON.stringify({ format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.' + slug(m.name), texture_width: atlas.W, texture_height: atlas.H, visible_bounds_width: 4, visible_bounds_height: 4, visible_bounds_offset: [0, 1.5, 0] }, bones: Object.values(bones) }] }, null, 2);
  }

  // ---------- animacoes por quadros-chave ----------
  // m.anims = [{ name, len, loop, tracks: { camada: [{ t, rot, pos, scale, ease }] } }]; m.rig = { camada: { pivot, mirror } }
  const layerOf = c => c.layer || c.name;
  const EASES = { linear: u => u, smooth: u => u * u * (3 - 2 * u), in: u => u * u, out: u => u * (2 - u), step: () => 0 };
  const rest = () => ({ rot: [0, 0, 0], pos: [0, 0, 0], scale: 1 });

  function sample(keys, t) {
    if (!keys || !keys.length) return rest();
    let i = keys.findIndex(k => k.t > t);
    if (i === 0) return keys[0];
    if (i < 0) return keys[keys.length - 1];
    const a = keys[i - 1], b = keys[i], u = (EASES[a.ease] || EASES.linear)((t - a.t) / (b.t - a.t));
    const mix = (x, y) => x + (y - x) * u;
    return { rot: a.rot.map((v, k) => mix(v, b.rot[k])), pos: a.pos.map((v, k) => mix(v, b.pos[k])), scale: mix(a.scale, b.scale) };
  }

  // segundos corridos -> ponto dentro da animacao, conforme a repeticao
  function animAt(a, t) {
    if (a.loop === 'loop') return t % a.len;
    if (a.loop === 'pingpong') { const u = t % (a.len * 2); return u > a.len ? a.len * 2 - u : u; }
    return Math.min(t, a.len);
  }

  const mirrored = (m, c) => !!m.rig?.[layerOf(c)]?.mirror && side(c) < 0;
  function layerPivot(m, layer, flip) {
    const p = m.rig?.[layer]?.pivot || m.cubes.find(c => layerOf(c) === layer && side(c) > 0)?.pivot || m.cubes.find(c => layerOf(c) === layer)?.pivot || [0, 0, 0];
    return flip ? [-Math.abs(p[0]), p[1], p[2]] : m.rig?.[layer]?.mirror ? [Math.abs(p[0]), p[1], p[2]] : p;
  }
  const flipPose = k => ({ rot: [k.rot[0], -k.rot[1], -k.rot[2]], pos: [-k.pos[0], k.pos[1], k.pos[2]], scale: k.scale });

  function pose(m, a, c, t) {
    const layer = layerOf(c), keys = a?.tracks?.[layer];
    if (!keys?.length) return null;
    const flip = mirrored(m, c), k = sample(keys, t);
    return { ...(flip ? flipPose(k) : k), pivot: layerPivot(m, layer, flip) };
  }

  const keyedLayer = (m, c) => (m.anims || []).some(a => a.tracks[layerOf(c)]?.length);
  const keyBone = (m, c) => `k_${slug(layerOf(c))}_${c.part}${mirrored(m, c) ? '_e' : ''}`;

  // um canal de uma faixa no formato Bedrock/Blockbench: { "0.5": [x,y,z] }. Curvas viram pontos a cada 0,05 s.
  function channel(keys, flip, field, conv) {
    let times = keys.map(k => k.t);
    if (keys.some(k => k.ease !== 'linear')) {
      const last = times[times.length - 1];
      for (let t = times[0]; t < last; t += 0.05) times.push(+t.toFixed(2));
      keys.forEach((k, i) => { if (k.ease === 'step' && keys[i + 1]) times.push(+(keys[i + 1].t - 0.001).toFixed(3)); });
      times = [...new Set(times)].sort((a, b) => a - b);
    }
    return times.map(t => { const k = sample(keys, t); return [t, conv((flip ? flipPose(k) : k)[field])]; });
  }
  const CHANNELS = {
    rotation: ['rot', v => [n(-v[0]) || 0, n(-v[1]) || 0, n(v[2])]],
    position: ['pos', v => [n(-v[0]) || 0, n(v[1]), n(v[2])]],
    scale: ['scale', v => [n(v), n(v), n(v)]],
  };
  // ossos com quadros-chave: { nome: cubo representante }
  const keyBones = (m, a) => Object.fromEntries(m.cubes.filter(c => a.tracks[layerOf(c)]?.length).map(c => [keyBone(m, c), c]));

  function keyAnimations(m) {
    return Object.fromEntries((m.anims || []).map(a => [`animation.${slug(m.name)}.${slug(a.name)}`, {
      loop: a.loop === 'once' ? false : a.loop === 'hold' ? 'hold_on_last_frame' : true,
      animation_length: a.loop === 'pingpong' ? a.len * 2 : a.len,
      bones: Object.fromEntries(Object.entries(keyBones(m, a)).map(([bone, c]) => {
        let keys = a.tracks[layerOf(c)];
        if (a.loop === 'pingpong') keys = [...keys, ...[...keys].reverse().map(k => ({ ...k, t: +(a.len * 2 - k.t).toFixed(3), ease: 'linear' }))].sort((x, y) => x.t - y.t);
        return [bone, Object.fromEntries(Object.entries(CHANNELS).map(([name, [field, conv]]) => [name, Object.fromEntries(channel(keys, mirrored(m, c), field, conv))]))];
      })),
    }]));
  }

  function animation(m) {
    const bones = {};
    m.cubes.forEach((c, i) => {
      const { type, speed, amp, phase = 0 } = c.anim;
      if (type === 'none') return;
      const s = `math.sin(query.anim_time*${n(360 * speed)}+${n(phase)})`;
      bones[boneName(c, i)] =
        type === 'flap' ? { rotation: [0, `${n(side(c) * amp / 2)}*(1+${s})`, 0] } :
        type === 'sway' ? { rotation: [`${-amp}*${s}`, 0, 0] } :
        type === 'wag' ? { rotation: [0, `${-amp}*${s}`, 0] } :
        type === 'spin' || type === 'orbit' ? { rotation: [0, `query.anim_time*${n(-360 * speed)}-${n(phase)}`, 0] } :
        type === 'swing' ? { rotation: [0, 0, `${amp}*${s}`] } :
        type === 'pulse' ? { scale: [0, 1, 2].map(() => `1+${n(amp / 100)}*${s}`) } :
        { position: [0, `${n(amp / 10)}*${s}`, 0] };
    });
    return JSON.stringify({ format_version: '1.8.0', animations: { [`animation.${slug(m.name)}.idle`]: { loop: true, bones }, ...keyAnimations(m) } }, null, 2);
  }

  // modelo de item Java para o slot da cabeca: bloco na cabeca ocupa 10px, entao 1px = 1.6 unidades
  function javaModel(m, atlas) {
    const warnings = [];
    const elements = m.cubes.map(c => {
      let warn = false;
      const conv = p => [p[0] * 1.6 + 8, (p[1] - 28) * 1.6 + 8, p[2] * 1.6 + 8].map(v => { if (v < -16 || v > 32) warn = true; return n(Math.min(32, Math.max(-16, v))); });
      const el = { name: c.name, from: conv(c.from), to: conv(to(c)), faces: {} };
      if (warn) warnings.push(`${c.name}: fora do limite do Java, foi cortado`);
      const axes = [0, 1, 2].filter(i => c.rot[i]);
      if (axes.length) {
        const a = axes[0], angle = Math.max(-45, Math.min(45, Math.round(c.rot[a] / 22.5) * 22.5));
        if (axes.length > 1 || angle !== c.rot[a]) warnings.push(`${c.name}: rotação ajustada (Java só aceita 1 eixo, passos de 22.5 até 45)`);
        el.rotation = { angle, axis: 'xyz'[a], origin: conv(c.pivot) };
      }
      for (const f of FACES) {
        const [x, y, w, h] = atlas.uv[c.id][f], k = 16 / atlas.W;
        el.faces[f] = { uv: (f === 'down' ? [x, y + h, x + w, y] : [x, y, x + w, y + h]).map(v => v * k), texture: '#0' };
      }
      return el;
    });
    const tex = 'item/' + slug(m.name);
    return { json: JSON.stringify({ textures: { 0: tex, particle: tex }, elements }, null, 2), warnings };
  }

  function obj(m, atlas) {
    const out = [`mtllib ${slug(m.name)}.mtl`, 'usemtl tex'];
    let v = 0;
    for (const c of m.cubes) {
      out.push('o ' + slug(c.name) + '_' + v);
      for (const f of FACES) {
        const [x, y, w, h] = atlas.uv[c.id][f];
        corners(c.from, to(c), f, c.top).forEach(p => out.push('v ' + rotate(p, c.rot, c.pivot).map(k => n(k / 16)).join(' ')));
        [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].forEach(([a, b]) => out.push(`vt ${a / atlas.W} ${1 - b / atlas.H}`));
        out.push('f ' + [4, 3, 2, 1].map(i => `${v + i}/${v + i}`).join(' '));
        v += 4;
      }
    }
    return out.join('\n');
  }

  const CRC = Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i >>> 0; });
  const crc32 = d => { let c = -1; for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

  // zip sem compressao
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0;
    const le = (...pairs) => { const a = []; for (const [v, s] of pairs) for (let i = 0; i < s; i++) a.push((v >>> (8 * i)) & 255); return new Uint8Array(a); };
    for (const [name, content] of Object.entries(files)) {
      const data = typeof content === 'string' ? enc.encode(content) : content, nm = enc.encode(name), crc = crc32(data);
      const head = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc, 4], [data.length, 4], [data.length, 4], [nm.length, 2], [0, 2]];
      parts.push(le([0x04034b50, 4], ...head), nm, data);
      central.push(le([0x02014b50, 4], [20, 2], ...head, [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]), nm);
      off += 30 + nm.length + data.length;
    }
    const size = central.reduce((s, a) => s + a.length, 0), count = central.length / 2;
    const all = [...parts, ...central, le([0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [size, 4], [off, 4], [0, 2])];
    const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
    let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }

  // projeto salvo: pixels em base64. Valida o que vem de arquivo.
  function serialize(m) {
    return JSON.stringify(m, (k, v) => (k === 'd' && v instanceof Uint8ClampedArray ? btoa(Array.from(v, b => String.fromCharCode(b)).join('')) : v));
  }
  function parse(text) {
    const m = JSON.parse(text);
    if (!m || !Array.isArray(m.cubes) || ![1, 2, 4, 8].includes(m.res)) throw new Error('Arquivo não é um projeto do estúdio');
    const vec = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
    for (const c of m.cubes) {
      if (!vec(c.from) || !vec(c.size) || !vec(c.rot) || !vec(c.pivot) || !PARTS[c.part] || !c.anim) throw new Error('Cubo inválido no projeto');
      if (c.top && !(Array.isArray(c.top) && c.top.length === 4 && c.top.every(Number.isFinite))) throw new Error('Cubo inválido no projeto');
      for (const f of Object.values(c.faces || {})) f.d = Uint8ClampedArray.from(atob(f.d), ch => ch.charCodeAt(0));
      syncFaces(c, m.res);
    }
    const num = Number.isFinite;
    m.anims = (Array.isArray(m.anims) ? m.anims : []).filter(a => a && a.tracks && a.len > 0).map(a => ({ ...a, name: String(a.name),
      tracks: Object.fromEntries(Object.entries(a.tracks).map(([l, keys]) => [l, (Array.isArray(keys) ? keys : []).filter(k => k && num(k.t) && num(k.scale) && vec(k.rot) && vec(k.pos)).sort((x, y) => x.t - y.t)])) }));
    return m;
  }

  // envio ao Yin Client: cada face vira quadrados de uma cor, ja no espaco do modelo do jogo
  // (y para baixo a partir do pescoco, direita em -X). So cabeca e tronco acompanham o desenho do client.
  const LIMIT = 4000;
  function yinPieces(m) {
    const cubes = m.cubes.filter(c => !c.hidden);
    if (!cubes.length) throw new Error('Não há camadas visíveis para enviar.');
    if (cubes.length > 200) throw new Error('São no máximo 200 peças.');
    if (cubes.some(c => c.part !== 'head' && c.part !== 'body')) throw new Error('O Yin Client só aceita peças presas na cabeça ou no tronco.');
    const r = v => Math.round(v * 1000) / 1000, game = p => [r(-p[0]), r(24 - p[1]), r(p[2])];
    let total = 0;
    const pieces = cubes.map(c => {
      const q = [];
      for (const f of FACES) {
        const { w, h, d } = c.faces[f], pts = corners(c.from, to(c), f, c.top).map(p => rotate(p, c.rot, c.pivot));
        const at = (u, v) => pts[0].map((_, i) => (pts[0][i] * (1 - u) + pts[1][i] * u) * (1 - v) + (pts[3][i] * (1 - u) + pts[2][i] * u) * v);
        const color = (x, y) => {
          const i = (y * w + x) * 4;
          if (d[i + 3] < 8) return 0;
          return (d[i + 3] << 24 | Math.round(d[i] * SHADE[f]) << 16 | Math.round(d[i + 1] * SHADE[f]) << 8 | Math.round(d[i + 2] * SHADE[f]));
        };
        // linhas iguais e vizinhas da mesma cor viram um quadrado so
        let open = new Map();
        const close = b => q.push([b.argb, ...[at(b.x0 / w, b.y0 / h), at(b.x1 / w, b.y0 / h), at(b.x1 / w, b.y1 / h), at(b.x0 / w, b.y1 / h)].flatMap(game)]);
        for (let y = 0; y < h; y++) {
          const next = new Map();
          for (let x = 0; x < w;) {
            const argb = color(x, y);
            let end = x + 1;
            while (end < w && color(end, y) === argb) end++;
            if (argb) {
              const key = x + ',' + end + ',' + argb, box = open.get(key) || { argb, x0: x, x1: end, y0: y };
              box.y1 = y + 1;
              open.delete(key);
              next.set(key, box);
            }
            x = end;
          }
          open.forEach(close);
          open = next;
        }
        open.forEach(close);
      }
      total += q.length;
      return { parte: c.part, anim: c.anim.type, v: c.anim.speed, a: c.anim.amp, f: c.anim.phase || 0, lado: side(c), pivo: game(c.pivot), q };
    });
    if (total > LIMIT) throw new Error(`Detalhe demais para o jogo (${total} quadrados, máximo ${LIMIT}). Diminua a resolução da pintura.`);
    return pieces;
  }

  const api = { layerOf, sample, animAt, pose, layerPivot, EASES, attach, reflect, yinPieces, FRAMES, effect, hasFx, atlasStrip, scale, voxelize, fromBbmodel, FACES, PARTS, SHADE, TEMPLATES, CATEGORIES, PRIMITIVES, corners, rotate, world, to, hex, cube, mirror, syncFaces, faceSize, newFace, pack, bbmodel, bedrock, animation, javaModel, obj, zip, slug, serialize, parse };
  if (typeof module !== 'undefined') module.exports = api; else G.Core = api;
})(this);
