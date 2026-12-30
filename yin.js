// Converte os cosmeticos do Yin Client em pecas do Atelie. No jogo o Y desce a partir do pescoco
// e a direita do jogador e -X; aqui o Y sobe e a direita e +X (o inverso de yinPieces).
(function (G) {
  const C = typeof require === 'function' ? require('./core.js') : G.Core || G.C;
  const PACOTE = typeof require === 'function' ? require('./yin-pacote.js') : G.YIN_PACOTE;
  const rgb = v => '#' + (v >>> 0 & 0xffffff).toString(16).padStart(6, '0');
  const r3 = v => Math.round(v * 1000) / 1000;
  const B = (name, part, from, size, color, extra) => C.cube({ name, part, from: from.map(r3), size: size.map(r3), color, ...extra });
  // caixa do jogo: canto de menor x, y, z e tamanho
  const caixa = (name, part, [x, y, z], [w, h, d], color, extra) => B(name, part, [-(x + w), 24 - (y + h), z], [w, h, d], color, { shade: true, ...extra });
  const bater = { type: 'flap', speed: 0.8, amp: 22 };

  // peca com desenho: cada face pintada ponto a ponto; pixel(face, x, y) devolve a cor ou nada (vazio)
  function pintar(c, res, faces, pixel) {
    c.faces = {};
    for (const f of C.FACES) {
      const [w, h, d] = c.size;
      const [a, b] = (f === 'up' || f === 'down' ? [w, d] : f === 'east' || f === 'west' ? [d, h] : [w, h]).map(v => Math.max(1, Math.round(v * res)));
      const data = new Uint8ClampedArray(a * b * 4);
      if (faces.includes(f)) for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) {
        const cor = pixel(f, x, y, a, b);
        if (cor !== undefined && cor !== null) data.set([...C.hex(rgb(cor)), 255], (y * a + x) * 4);
      }
      c.faces[f] = { w: a, h: b, d: data };
    }
    return Object.assign(c, { res, pintado: faces });
  }

  const KINDS = {
    box: (item, part) => item.p.map((p, i) => caixa(`parte ${i + 1}`, part, [p[1], p[2], p[3]], [p[4], p[5], p[6]], rgb(p[0]))),
    cape: item => {
      const h = item.rows.length / 2, w = item.rows[0].length / 2;
      const c = B('capa', 'body', [-w / 2, 24 - h, 2.3], [w, h, 0.4], rgb(item.pal[0]), { rot: [-7, 0, 0], pivot: [0, 24, 2.3], anim: { type: 'sway', speed: 0.45, amp: 5 } });
      return [pintar(c, 2, ['north', 'south'], (f, x, y, a) => item.pal[item.rows[y].charCodeAt(f === 'south' ? x : a - 1 - x) - 48])];
    },
    wing: item => [1, -1].map(lado => {
      const linhas = item.rows.length, cols = item.rows[0].length, w = cols / 2, h = linhas / 2;
      const c = B(lado > 0 ? 'asa direita' : 'asa esquerda', 'body', [lado > 0 ? 1 : -1 - w, 32 - h, 2.6], [w, h, 0.1], rgb(item.pal[1]), { pivot: [lado, 24, 2.6], anim: bater });
      // a coluna 0 do desenho fica junto das costas
      return pintar(c, 2, ['north', 'south'], (f, x, y, a) => {
        const col = (f === 'south') === (lado > 0) ? x : a - 1 - x, k = item.rows[y][col];
        return k === '.' ? null : item.pal[k.charCodeAt(0) - 65];
      });
    }),
    bandana: item => {
      // no jogo a faixa cobre meia cabeca; aqui fica fina e rente
      const r = 4.32, faces = ['north', 'west', 'south', 'east'];
      const tom = (l, i) => item.pal[item.rows[l].charCodeAt(i % 144) - 48];
      const faixa = B('faixa', 'head', [-r, 29.6, -r], [r * 2, 2.2, r * 2], rgb(tom(4, 0)));
      pintar(faixa, 4, faces, (f, x, y, a, b) => tom(Math.floor(y * item.rows.length / b), faces.indexOf(f) * 36 + Math.floor(x * 36 / a)));
      const cor = rgb(tom(4, 90));
      return [faixa, B('no', 'head', [-0.55, 30.2, r - 0.05], [1.1, 0.9, 0.45], cor, { layer: 'Nó', shade: true }),
        ...[-1, 1].map(s => B(s < 0 ? 'ponta esq' : 'ponta dir', 'head', [s * 0.5 - 0.35, 27.6, r + 0.25], [0.7, 3, 0.15], cor,
          { layer: 'Pontas', shade: true, rot: [-14, 0, s * 17], pivot: [s * 0.3, 30.6, r + 0.35], top: [0.7, 1, 0, 0], anim: { type: 'sway', speed: 0.6, amp: 6, phase: s * 60 } }))];
    },
    aura: item => Array.from({ length: item.n }, (_, i) => {
      const giro = i * Math.PI * 2 / item.n, cai = item.mode === 'cai' || item.mode === 'sobe';
      const t = (i * 0.618) % 1, ang = cai ? i * 2.4 : item.mode === 'helice' ? giro * 2 : giro, raio = cai ? 7.5 + i % 4 : 9.5;
      const y = item.mode === 'cai' ? -10 + t * 32 : item.mode === 'sobe' ? 22 - t * 32 : item.mode === 'orbita' ? 6 + Math.sin(i * 1.7) * 7 : item.mode === 'helice' ? -4 + i * 26 / item.n : 12;
      const cx = -Math.cos(ang) * raio, cz = Math.sin(ang) * raio, s = item.s, linhas = item.spr.length;
      const anim = cai ? { type: 'float', speed: 0.5, amp: 14, phase: i * 40 } : { type: 'orbit', speed: 0.2, amp: 0 };
      return item.spr.flatMap((row, l) => [...row].flatMap((ch, k) => ch === '.' ? [] : [
        B(`ponto ${i + 1}-${l}-${k}`, 'root', [cx - (k - (row.length - 1) / 2) * s - s / 2, 24 - y - (l - (linhas - 1) / 2) * s - s / 2, cz - s / 2], [s, s, s], rgb(ch === 'o' ? item.b : item.a), { anim, fx: { type: 'glow', speed: 1 } })]));
    }).flat(),
  };

  const SLOT = { HEAD: 'Cabeça', FACE: 'Rosto', BODY: 'Corpo', WINGS: 'Asas', CAPE: 'Capas', AURA: 'Auras' };
  const PARTE = { HEAD: 'head', FACE: 'head', BODY: 'body', WINGS: 'body' };
  const nomes = [];
  for (const slot of Object.keys(SLOT)) for (const [chave, item] of Object.entries(PACOTE)) {
    const [lugar, base] = chave.split(':');
    if (lugar !== slot || !KINDS[item.t]) continue;
    const nome = C.TEMPLATES[base] ? `${base} (base)` : base;
    C.TEMPLATES[nome] = () => KINDS[item.t](item, PARTE[lugar]);
    (C.CATEGORIES['Base ' + SLOT[lugar]] ||= []).push(nome);
    nomes.push(nome);
  }
  if (typeof module === 'object') module.exports = nomes;
})(this);
