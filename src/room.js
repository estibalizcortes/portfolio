// «La habitación»: diorama estático + animación ambiental (cortinas, hiedra, plantas del acuario).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos, abs, max, min } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7;
const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ---------- texturas ---------- */
function tex(w, h, draw, { srgb = true, rep } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (rep) t.repeat.set(...rep);
  return t;
}
const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function speckle(g, w, h, n, a = 0.06, s = 2) {
  for (let i = 0; i < n; i++) fill(g, `rgba(${rnd() > .5 ? '255,255,255' : '60,30,20'},${rnd(0, a)})`, rnd(0, w), rnd(0, h), s, s);
}
function grain(g, w, h) {
  fill(g, '#f4ece4', 0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    const y = rnd(0, h), ph = rnd(0, 6), amp = rnd(1, 5);
    g.strokeStyle = `rgba(95,52,28,${rnd(.08, .34)})`; g.lineWidth = rnd(.5, 2.6); g.beginPath();
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + sin(x / w * 2 * PI + ph) * amp);
    g.stroke();
  }
  speckle(g, w, h, 1500, .1, 1);
}
const weave = (g, w, h) => {
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4)
    fill(g, `rgba(${(x + y) % 8 ? '255,255,255' : '50,10,20'},${rnd(.04, .16)})`, x, y, 3, 3);
};

/* ---------- materiales ---------- */
const std = (color, roughness = .7, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });

/* ---------- geometría ---------- */
const box = (w, h, d, r = .008, s = 2) => new RoundedBoxGeometry(w, h, d, s, min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (rt, rb, h, s = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
const sph = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
const tor = (R, r, a = 8, b = 40, arc) => new THREE.TorusGeometry(R, r, a, b, arc);
const lathe = (pts, s = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), s);
const tube = (pts, r, seg = 24, rs = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, rs);
const extr = (shape, depth, bevel = 0) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 });
const poly = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(...p)));
function rod(a, b, r1, r2 = r1, s = 10) {
  const A = V(...a), d = V(...b).sub(A), g = cyl(r2, r1, d.length(), s);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  g.translate(...A.addScaledVector(d, .5).toArray());
  return g;
}
function lumpy(g, k) { // deforma por vértice de forma determinista (sin grietas)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + k * (sin(x * 41 + y * 17) + sin(y * 53 + z * 29) + sin(z * 37 + x * 23)) / 3;
    p.setXYZ(i, x * f, y * f, z * f);
  }
  g.computeVertexNormals();
  return g;
}

// Acumula geometría estática por material y la fusiona: una draw call por material y padre.
function batch(parent) {
  const map = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(V(...pos), q.setFromEuler(e.set(...rot)), V(...scale)));
    g.clearGroups();
    if (!map.has(mat)) map.set(mat, []);
    map.get(mat).push(g);
  };
  add.flush = () => map.forEach((list, mat) => {
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = !mat.transparent; mesh.receiveShadow = true;
    parent.add(mesh);
  });
  return add;
}
function inst(parent, geo, mat, list, shadow = true) { // list: {p, r?, s?, c?, q?}
  const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), col = new THREE.Color();
  list.forEach((it, i) => {
    o.position.set(...it.p); o.rotation.set(...(it.r || [0, 0, 0])); if (it.q) o.quaternion.copy(it.q);
    o.scale.set(...(it.s || [1, 1, 1])); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    if (it.c) im.setColorAt(i, col.set(it.c));
  });
  im.castShadow = shadow; im.receiveShadow = true; parent.add(im);
  return im;
}
const group = (parent, x = 0, y = 0, z = 0, ry = 0) => {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g;
};

export function createRoom() {
  seed = 7;
  const root = new THREE.Group(), anchors = {}, updates = [], time = { value: 0 };
  const add = batch(root);

  const wood = tex(512, 256, grain);
  const rough = tex(256, 256, (g, w, h) => { fill(g, '#b4b4b4', 0, 0, w, h); speckle(g, w, h, 900, .5, 9); grain.call(null, Object.assign(g, { globalAlpha: .35 }), w, h); g.globalAlpha = 1; }, { srgb: false });
  const paper = tex(256, 256, (g, w, h) => {
    fill(g, '#f3d5d8', 0, 0, w, h);
    fill(g, '#efcbd0', 0, 0, w / 2, h);
    fill(g, '#f8e3e3', w * .22, 0, 4, h); fill(g, '#e9bfc6', w * .72, 0, 2, h); fill(g, '#e9bfc6', w * .78, 0, 2, h);
    speckle(g, w, h, 2500, .07);
  }, { rep: [1 / .26, 1 / .26] });

  const M = {
    wall: std('#ffffff', .92, { map: paper }),
    cut: std('#8d6a63', .9),
    white: std('#f7f0e8', .55),
    wood: std('#8a5638', .55, { map: wood }),
    woodD: std('#5a3424', .6, { map: wood }),
    woodL: std('#c99a6b', .55, { map: wood }),
    brass: std('#d4aa54', .28, { metalness: .9 }),
    rasp: std('#b3304f', .8),
    teal: std('#2f7f86', .6),
    dark: std('#241d26', .45),
    metal: std('#c9ccd2', .35, { metalness: .7 }),
    cream: std('#efe3cc', .85),
    pot: std('#c2714c', .85),
    ceramic: std('#f4ede4', .25),
    leaf: std('#4d8f55', .65, { side: THREE.DoubleSide }),
    soil: std('#3c2a22', 1),
    stone: std('#8b8790', .9, { flatShading: true }),
    yellow: std('#f2cf63', .8), pink: std('#f3a3b5', .8), mint: std('#a5d9c4', .8),
  };

  /* ================= paredes ================= */
  const T = .14;
  const wallGeo = shape => extr(shape, T);
  const back = poly([[-4 - T, 0], [2.925, 0], [2.925, 2.15], [3.875, 2.15], [3.875, 0], [4 + T, 0], [4 + T, 3.2], [-4 - T, 3.2]]);
  back.holes.push(new THREE.Path([V(-2.25, 1.35), V(-2.25, 2.55), V(-.75, 2.55), V(-.75, 1.35)]));
  const side = poly([[-2.5, 0], [2.5, 0], [2.5, 3.2], [-2.5, 3.2]]);
  for (const [geo, pos, ry] of [[wallGeo(back), [0, 0, -2.5 - T], 0], [wallGeo(side), [-4 - T, 0, 0], PI / 2], [wallGeo(side), [4, 0, 0], PI / 2]]) {
    const m = new THREE.Mesh(geo, [M.wall, M.cut]); // grupo 0 = caras, 1 = cantos (corte de maqueta)
    m.position.set(...pos); m.rotation.y = ry; m.receiveShadow = true; m.castShadow = true; root.add(m);
  }
  // remate del corte
  add(box(8 + 2 * T, .025, T + .005, .006), M.white, [0, 3.212, -2.5 - T / 2]);
  for (const x of [-4 - T / 2, 4 + T / 2]) add(box(T + .005, .025, 5, .006), M.white, [x, 3.212, 0]);
  // zócalo y moldura: perfil extruido
  const skirt = poly([[0, 0], [.032, 0], [.032, .11], [.024, .125], [.018, .15], [.006, .165], [0, .165]]);
  const crown = poly([[0, 0], [.012, 0], [.02, .025], [.05, .05], [.06, .085], [.07, .1], [0, .1]]);
  // el perfil se define en (fondo, alto); tras rotar -90° en Y la extrusión corre en -X y el fondo en +Z
  const run = (prof, x0, x1, y) => add(extr(prof, x1 - x0), M.white, [x1, y, -2.5], [0, -PI / 2, 0]);
  run(skirt, -4, 2.86, 0); run(skirt, 3.94, 4, 0); run(crown, -4, 4, 3.1);
  for (const s of [-1, 1]) for (const [prof, y] of [[skirt, 0], [crown, 3.1]])
    add(extr(prof, 5), M.white, [4 * s, y, s < 0 ? -2.5 : 2.5], [0, s < 0 ? 0 : PI, 0]);

  /* ================= suelo ================= */
  add(box(8 + 2 * T, .16, 5 + T, .01), M.woodD, [0, -.095, -T / 2]);
  const planks = [], tints = ['#c99a6b', '#bd8c5f', '#d2a677', '#b98558', '#c69468', '#d7ad80'];
  const PW = 5 / 24;
  for (let r = 0; r < 24; r++) {
    let x = -4;
    while (x < 4) {
      let L = rnd(.8, 1.9); if (4 - x - L < .35) L = 4 - x;
      planks.push({ p: [x + L / 2, -.01, -2.5 + PW * (r + .5)], s: [L - .004, .025, PW - .004], c: tints[rnd(0, tints.length) | 0], r: [0, rnd() > .5 ? PI : 0, 0] });
      x += L;
    }
  }
  inst(root, box(1, 1, 1, .02, 1), std('#ffffff', .75, { map: wood, roughnessMap: rough }), planks, false);

  /* ================= alfombra ================= */
  {
    const rugTex = tex(1024, 672, (g, w, h) => {
      const band = (i, c) => fill(g, c, i, i, w - 2 * i, h - 2 * i);
      band(0, '#8f2540'); band(26, '#f0cfd4'); band(40, '#b3304f'); band(96, '#e8b4bd'); band(104, '#9c2946'); band(130, '#b3304f');
      const dia = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill(); };
      for (let x = 66; x < w - 40; x += 49.5) { dia(x, 68, 17, '#f0cfd4'); dia(x, h - 68, 17, '#f0cfd4'); }
      for (let y = 118; y < h - 100; y += 48.5) { dia(68, y, 17, '#f0cfd4'); dia(w - 68, y, 17, '#f0cfd4'); }
      [[190, '#f0cfd4'], [172, '#8f2540'], [130, '#c9516c'], [96, '#f0cfd4'], [78, '#2f7f86'], [46, '#e8c27a']].forEach(([r, c]) => dia(w / 2, h / 2, r, c));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { dia(w / 2 + sx * 290, h / 2 + sy * 140, 52, '#8f2540'); dia(w / 2 + sx * 290, h / 2 + sy * 140, 28, '#f0cfd4'); }
      weave(g, w, h);
    });
    const rugM = std('#ffffff', 1, { map: rugTex, bumpMap: rugTex, bumpScale: 1.5 });
    const rug = new THREE.Mesh(box(2.7, .022, 1.75, .01), rugM);
    rug.position.set(0, .013, .25); rug.receiveShadow = true; root.add(rug);
    const fr = [];
    for (const s of [-1, 1]) for (let i = 0; i < 90; i++)
      fr.push({ p: [s * (1.35 + .055), .008, .25 - .86 + i * 1.72 / 89], r: [0, rnd(-.18, .18), 0], s: [rnd(.85, 1.15), 1, 1] });
    inst(root, box(.12, .007, .009, .003, 1), std('#f2d9d3', 1), fr, false);
  }

  /* ================= estantería ================= */
  {
    const sx = -3.3, z = -2.27, W = 1.1;
    for (const s of [-1, 1]) add(box(.05, 2.26, .4, .012), M.wood, [sx + s * (W / 2 - .025), 1.15, z]);
    add(box(W, 2.26, .02), M.woodD, [sx, 1.15, -2.465]);
    add(box(W + .08, .06, .45, .015), M.wood, [sx, 2.29, z + .01]);
    add(box(W + .04, .1, .43, .012), M.wood, [sx, .05, z]);
    const shelves = [.12, .57, 1.02, 1.47, 1.9];
    shelves.slice(1).forEach(y => add(box(W - .08, .035, .39, .006), M.wood, [sx, y - .018, z]));

    const covers = [], pages = [], gilt = [];
    const cols = ['#b3304f', '#2f7f86', '#e0a93b', '#4a5fa8', '#7a9e4a', '#d9d2c3', '#8a4f9e', '#c65b3f', '#2d3a5c', '#e7a0ae'];
    const e = new THREE.Euler();
    const book = (x, y, bz, w, h, d, rz, ry = 0) => {
      const c = cols[(rnd(0, cols.length)) | 0], q = new THREE.Quaternion().setFromEuler(e.set(0, ry, rz));
      covers.push({ p: [x, y, bz], q, s: [w, h, d], c });
      pages.push({ p: [x, y, bz], q, s: [w, h, d] });
      for (const k of [.3, -.34]) { const o = V(0, k * h, d / 2).applyQuaternion(q); gilt.push({ p: [x + o.x, y + o.y, bz + o.z], q, s: [w * .8, rnd(.006, .016), .003] }); }
    };
    // [balda, desde, hasta] relativo al centro; el resto queda para objetos
    for (const [i, a, b] of [[0, -.48, .03], [1, -.48, .22], [2, -.22, .48], [3, -.48, .12], [4, -.05, .46]]) {
      let x = sx + a;
      while (x < sx + b - .09) {
        const w = rnd(.028, .056), h = rnd(.23, .35), d = rnd(.21, .27);
        book(x + w / 2, shelves[i] + h / 2, -2.13 - d / 2 + rnd(-.015, .015), w, h, d, 0);
        x += w + .003;
      }
      const w = .042, h = .27, tilt = .3; // el último, apoyado
      book(x + w / 2 + sin(tilt) * h / 2, shelves[i] + (cos(tilt) * h + sin(tilt) * w) / 2, -2.25, w, h, .22, tilt);
    }
    // pilas tumbadas
    for (const [x, y, n] of [[sx + .34, shelves[0], 4], [sx - .37, shelves[2], 3], [sx + .34, shelves[3], 2]]) {
      let h = y;
      for (let i = 0; i < n; i++) { const w = rnd(.032, .05); book(x + rnd(-.012, .012), h + w / 2, -2.25, w, rnd(.23, .3) - i * .012, .2, PI / 2, rnd(-.15, .15)); h += w + .001; }
    }
    const coverGeo = mergeGeometries([
      box(.1, 1, 1, .04, 1).translate(-.45, 0, 0), box(.1, 1, 1, .04, 1).translate(.45, 0, 0),
      box(1, 1, .09, .045, 2).translate(0, 0, .455),
    ]);
    inst(root, coverGeo, std('#ffffff', .6), covers);
    inst(root, box(.82, .95, .9, .01, 1).translate(0, 0, -.03), M.cream, pages);
    inst(root, box(1, 1, 1, .2, 1), M.brass, gilt, false);

    // objetos: globo
    add(lathe([[0, 0], [.07, 0], [.06, .015], [.012, .03], [.01, .07], [0, .07]]), M.woodD, [sx + .34, shelves[1], -2.25]);
    const globeTex = tex(256, 128, (g, w, h) => {
      fill(g, '#2f7f86', 0, 0, w, h); g.fillStyle = '#d9c38a';
      for (let i = 0; i < 9; i++) { const x = rnd(0, w), y = rnd(25, h - 25); for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(x + rnd(-18, 18), y + rnd(-14, 14), rnd(4, 12), 0, 7); g.fill(); } }
    });
    add(sph(.095, 28, 20), std('#ffffff', .4, { map: globeTex }), [sx + .34, shelves[1] + .165, -2.25], [0, 0, .4]);
    add(tor(.11, .007, 8, 40, PI * 1.15), M.brass, [sx + .34, shelves[1] + .165, -2.25], [0, 0, -PI * .5 + .4]);
    // jarrón, caja, marco, reloj de arena
    add(lathe([[0, 0], [.05, 0], [.085, .07], [.07, .15], [.03, .2], [.04, .25], [.033, .25], [.024, .2], [0, .2]]), M.teal, [sx - .36, shelves[4], -2.25]);
    for (let i = 0; i < 9; i++) {
      const x = sx - .36 + rnd(-.09, .09), y = shelves[4] + rnd(.31, .36), bz = -2.25 + rnd(-.05, .05);
      add(tube([[sx - .36, shelves[4] + .2, -2.25], [(x + sx - .36) / 2, y - .04, bz], [x, y, bz]], .0025, 8, 5), M.leaf);
      add(sph(.014, 8, 6), i % 2 ? M.pink : M.yellow, [x, y, bz]);
    }
    add(box(.2, .13, .2, .015), M.rasp, [sx - .17, shelves[4] + .065, -2.25]);
    add(box(.21, .04, .21, .01), M.cream, [sx - .17, shelves[4] + .15, -2.25]);
    add(box(.15, .2, .02, .006), M.brass, [sx + .16, shelves[0] + .098, -2.19], [-.12, -.2, 0]);
    add(box(.12, .17, .004, .001), M.teal, [sx + .16, shelves[0] + .098, -2.178], [-.12, -.2, 0]);
    add(sph(.028), M.yellow, [sx + .16, shelves[0] + .12, -2.175], [-.12, -.2, 0], [1, 1, .15]);
    add(lathe([[0, 0], [.045, 0], [.045, .012], [.006, .075], [.045, .138], [.045, .15], [0, .15]], 20), M.ceramic, [sx + .34, shelves[3] + .085, -2.2]);
    // suculenta y cesta sobre la estantería
    const succ = (x, y, sz, r) => {
      add(lathe([[0, 0], [r * .7, 0], [r, r * 1.5], [r * .85, r * 1.5], [r * .6, r * 1.2], [0, r * 1.2]]), M.pot, [x, y, sz]);
      for (let i = 0; i < 22; i++) { const a = i * 2.4, k = i / 22; add(sph(r * .5, 8, 6), M.leaf, [x + cos(a) * r * .65 * (1 - k), y + r * (1.45 + k * .8), sz + sin(a) * r * .65 * (1 - k)], [sin(a) * .7, 0, -cos(a) * .7], [.45, 1.15, .3]); }
    };
    succ(sx - .3, 2.32, -2.25, .085);
    succ(sx - .37, shelves[2] + .13, -2.23, .05);
    add(lathe([[0, 0], [.13, 0], [.17, .2], [.155, .2], [.12, .02], [0, .02]]), M.woodL, [sx + .24, 2.32, -2.25]);
    for (let i = 1; i < 5; i++) add(tor(.132 + i * .009, .006, 6, 30), M.woodL, [sx + .24, 2.32 + i * .04, -2.25], [PI / 2, 0, 0]);
  }

  /* ================= planta colgante ================= */
  {
    const px = -3.72, py = 2.34, pz = -1.3;
    add(box(.02, .14, .08, .006), M.brass, [-3.99, 2.95, pz]);
    add(tube([[-3.99, 2.9, pz], [-3.86, 2.98, pz], [px, 2.96, pz], [px + .03, 2.92, pz]], .009, 20, 6), M.brass);
    for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + .5; add(rod([px, 2.94, pz], [px + cos(a) * .15, py + .16, pz + sin(a) * .15], .0035), M.cream); }
    add(lathe([[0, 0], [.08, .005], [.14, .07], [.16, .17], [.145, .175], [.125, .14], [0, .14]]), M.pot, [px, py, pz]);
    add(cyl(.13, .13, .01, 24), M.soil, [px, py + .145, pz]);
    const vines = group(root, px, py + .16, pz), va = batch(vines), leaves = [];
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, len = rnd(.2, .8), R = .2;
      const pts = [[cos(a) * .05, 0, sin(a) * .05], [cos(a) * .17, .04, sin(a) * .17], [cos(a) * R, -.08, sin(a) * R], [cos(a) * (R + .02) + rnd(-.03, .03), -len * .6, sin(a) * R], [cos(a) * R + rnd(-.05, .05), -len, sin(a) * (R + .02)]];
      va(tube(pts, .004, 20, 5), M.leaf);
      const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p)));
      for (let k = 0; k <= 1; k += .045 / (len + .15)) {
        const p = c.getPoint(k), s = rnd(.7, 1.15);
        leaves.push({ p: [p.x + rnd(-.02, .02), p.y, p.z + rnd(-.02, .02)], r: [rnd(-.7, .3), a + rnd(-1, 1), rnd(-.6, .6)], s: [s, s, s], c: ['#4d8f55', '#69a85a', '#3b7a4a', '#8bbd6a'][rnd(0, 4) | 0] });
      }
    }
    for (let i = 0; i < 40; i++) { const a = rnd(0, 7), r = rnd(0, .13); leaves.push({ p: [cos(a) * r, rnd(0, .08), sin(a) * r], r: [rnd(-1.4, -.4), rnd(0, 7), 0], c: '#5c9c58' }); }
    va.flush();
    const heart = new THREE.Shape(); heart.moveTo(0, 0);
    heart.bezierCurveTo(.045, .02, .045, -.035, 0, -.075); heart.bezierCurveTo(-.045, -.035, -.045, .02, 0, 0);
    const lg = new THREE.ShapeGeometry(heart, 6), lp = lg.attributes.position;
    for (let i = 0; i < lp.count; i++) lp.setZ(i, abs(lp.getX(i)) * .35);
    lg.computeVertexNormals();
    inst(vines, lg, std('#ffffff', .6, { side: THREE.DoubleSide }), leaves);
    updates.push(t => { vines.rotation.z = sin(t * .8) * .018; vines.rotation.x = sin(t * .57 + 1) * .014; });
  }

  /* ================= ventana y cortinas ================= */
  {
    const cx = -1.5, cy = 1.95, zf = -2.57;
    for (const s of [-1, 1]) {
      add(box(.07, 1.2, .1), M.white, [cx + s * .715, cy, zf]);
      add(box(1.5, .07, .1), M.white, [cx, cy + s * .565, zf]);
      add(box(.085, 1.34, .03), M.white, [cx + s * .787, cy, -2.485]); // jambas exteriores
      // hojas
      const hx = cx + s * .34;
      for (const k of [-1, 1]) { add(box(.045, 1.06, .045), M.white, [hx + k * .315, cy, zf]); add(box(.67, .045, .045), M.white, [hx, cy + k * .508, zf]); }
      add(box(.64, .025, .03), M.white, [hx, cy + .08, zf]);
      add(sph(.016), M.brass, [cx + s * .045, cy - .1, zf + .035]);
    }
    add(box(1.68, .09, .04, .012), M.white, [cx, 2.64, -2.48]);
    add(box(1.72, .05, .2, .015), M.white, [cx, 1.325, -2.46]);
    add(box(1.6, .06, .025), M.white, [cx, 1.27, -2.487]);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.06), new THREE.MeshStandardMaterial({ color: '#cfe8f5', roughness: .05, transparent: true, opacity: .08, depthWrite: false }));
    pane.position.set(cx, cy, zf - .01); root.add(pane);
    // maceta en el alféizar
    add(lathe([[0, 0], [.04, 0], [.055, .085], [.045, .085], [.035, .06], [0, .06]]), M.teal, [cx + .52, 1.35, -2.43]);
    for (let i = 0; i < 16; i++) { const a = i * 2.4; add(sph(.035, 8, 6), M.leaf, [cx + .52 + cos(a) * .03, 1.45 + i * .004, -2.43 + sin(a) * .025], [sin(a) * .8, a, -cos(a) * .8], [.35, 1.2, .7]); }

    add(cyl(.014, .014, 2.16, 12), M.brass, [cx, 2.73, -2.4], [0, 0, PI / 2]);
    for (const s of [-1, 1]) {
      add(sph(.033), M.brass, [cx + s * 1.09, 2.73, -2.4]);
      add(rod([cx + s * 1.0, 2.73, -2.4], [cx + s * 1.0, 2.73, -2.5], .01), M.brass);
      for (let i = 0; i < 6; i++) add(tor(.024, .0045, 6, 16), M.brass, [cx + s * (.66 + i * .066), 2.72, -2.4], [0, PI / 2, 0]);
    }
    const linen = tex(256, 256, (g, w, h) => {
      fill(g, '#f6ead9', 0, 0, w, h);
      for (let i = 0; i < w; i += 3) { fill(g, `rgba(150,110,80,${rnd(0, .16)})`, i, 0, 1, h); fill(g, `rgba(150,110,80,${rnd(0, .12)})`, 0, i, w, 1); }
    }, { rep: [1, 4] });
    const cm = std('#ffffff', .95, { map: linen, side: THREE.DoubleSide, emissive: '#3a2418', emissiveIntensity: .25 });
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(1, 1, 48, 36), p = g.attributes.position, uv = g.attributes.uv;
      const curtain = new THREE.Mesh(g, cm);
      curtain.castShadow = curtain.receiveShadow = true; root.add(curtain);
      const move = t => {
        for (let i = 0; i < p.count; i++) {
          const u = uv.getX(i), d = 1 - uv.getY(i); // d: 0 barra, 1 bajo
          const tie = Math.exp(-(((d - .72) / .16) ** 2)); // recogida con alzapaño
          const w = .43 - .2 * tie + .05 * d * d;
          const wind = sin(t * 1.25 + d * 3.2 + u * 2 + s) * .028 + sin(t * 2.1 + d * 6 + s * 2) * .008;
          const x = cx + s * (.92 - w / 2 + u * w) + s * .02 * tie;
          p.setXYZ(i, x + wind * .4 * d * d, 2.71 - d * 1.68, -2.41 + sin(u * PI * 11) * (.028 + .012 * d) * (1 - .5 * tie) + wind * d * d + .012 * d);
        }
        p.needsUpdate = true; g.computeVertexNormals();
      };
      move(0); g.computeBoundingSphere(); updates.push(move);
      add(tube([[cx + s * .8, 1.52, -2.42], [cx + s * .84, 1.49, -2.37], [cx + s * .93, 1.475, -2.355], [cx + s * 1.03, 1.5, -2.38], [cx + s * 1.07, 1.53, -2.495]], .014, 16, 8), M.rasp);
    }
  }

  /* ================= escritorio, silla, objetos ================= */
  {
    const dx = -1.5, z = -2.05, H = .75;
    add(box(1.7, .045, .75, .015), M.woodL, [dx, H - .022, z]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      add(rod([dx + sx * .8, 0, z + sz * .33], [dx + sx * .76, H - .045, z + sz * .3], .018, .034), M.wood);
    add(box(1.48, .09, .025), M.wood, [dx, H - .09, z - .31]);
    // cajonera
    add(box(.48, .2, .62, .01), M.wood, [dx - .5, H - .145, z]);
    add(box(.43, .15, .022, .008), M.woodL, [dx - .5, H - .145, z + .315]);
    add(sph(.022), M.brass, [dx - .5, H - .14, z + .345]);
    add(cyl(.008, .008, .03), M.brass, [dx - .5, H - .14, z + .332], [PI / 2, 0, 0]);
    // portátil
    const lx = -1.52, lz = -1.95;
    add(box(.38, .016, .26, .008), M.metal, [lx, H + .008, lz]);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) add(box(.022, .006, .022, .002, 1), M.dark, [lx - .156 + c * .026, H + .018, lz - .095 + r * .027]);
    add(box(.14, .006, .022, .002, 1), M.dark, [lx, H + .018, lz + .042]);
    add(box(.11, .003, .058, .001, 1), M.dark, [lx, H + .0165, lz + .09]);
    const lid = group(root, lx, H + .018, lz - .128); lid.rotation.x = -.26;
    const la = batch(lid);
    la(box(.38, .26, .012, .005), M.metal, [0, .13, -.004]);
    la(box(.366, .246, .004, .002), M.dark, [0, .13, .002]);
    la(cyl(.02, .02, .004, 20), M.rasp, [0, .14, -.011], [PI / 2, 0, 0]);
    la.flush();
    const code = tex(512, 320, (g, w, h) => {
      fill(g, '#1d1a26', 0, 0, w, h);
      for (let i = 0; i < 13; i++) { let x = 30 + (i % 4) * 18; for (let k = 0; k < 3; k++) { const l = rnd(30, 110); fill(g, ['#7ee0a1', '#f2a4b8', '#9ad0ff', '#ffd27a'][rnd(0, 4) | 0], x, 24 + i * 22, l, 8); x += l + 12; } }
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.352, .22), new THREE.MeshBasicMaterial({ map: code, toneMapped: false }));
    screen.position.set(0, .132, .0046); screen.name = 'screen'; lid.add(screen); anchors.screen = screen;

    // lámpara articulada de latón
    const b = [-.82, H, -2.2], j = [-.76, H + .33, -2.26], k = [-.99, H + .52, -2.12];
    add(lathe([[0, 0], [.09, 0], [.092, .012], [.055, .03], [.018, .04], [0, .04]]), M.brass, b);
    for (const s of [-.014, .014]) {
      add(rod([b[0] + s, b[1] + .03, b[2]], [j[0] + s, j[1], j[2]], .0065), M.brass);
      add(rod([j[0], j[1], j[2] + s], [k[0], k[1], k[2] + s], .0065), M.brass);
    }
    for (const p of [[b[0], b[1] + .04, b[2]], j, k]) add(cyl(.022, .022, .046, 16), M.brass, p, [PI / 2, 0, 0]);
    const head = group(root, ...k); head.rotation.z = -.5;
    const ha = batch(head);
    ha(lathe([[.0, .012], [.028, .006], [.042, -.03], [.09, -.11], [.097, -.115], [.09, -.117]]), std('#d4aa54', .3, { metalness: .85, side: THREE.DoubleSide }));
    ha(sph(.018), M.brass, [0, .022, 0]);
    ha.flush();
    anchors.lampMat = std('#fff3d0', .4, { emissive: '#ffc46b', emissiveIntensity: 1.6 });
    const bulb = new THREE.Mesh(sph(.032), anchors.lampMat); bulb.position.y = -.082; bulb.name = 'lampTip'; head.add(bulb); anchors.lampTip = bulb;

    // taza
    const mug = [-2.08, H, -1.9];
    add(lathe([[0, 0], [.04, 0], [.046, .012], [.048, .1], [.044, .104], [.04, .1], [.038, .02], [0, .02]]), M.ceramic, mug);
    add(cyl(.0475, .0465, .03, 28, true), M.rasp, [mug[0], H + .055, mug[2]], [0, 0, 0], [1.02, 1, 1.02]);
    add(cyl(.039, .039, .004, 24), std('#5a321f', .2), [mug[0], H + .085, mug[2]]);
    add(tor(.027, .008, 8, 24, PI * 1.2), M.ceramic, [mug[0] - .046, H + .055, mug[2]], [0, 0, PI * .4]);
    // libreta abierta y lápiz
    const lines = tex(256, 180, (g, w, h) => {
      fill(g, '#fbf4e6', 0, 0, w, h); for (let y = 24; y < h - 10; y += 15) fill(g, '#b9cbe0', 10, y, w - 20, 1.5);
      fill(g, '#d98a98', 34, 0, 1.5, h); fill(g, 'rgba(90,60,50,.35)', w / 2 - 2, 0, 4, h);
    });
    add(box(.31, .012, .215, .004), M.teal, [-1.08, H + .006, -1.86], [0, -.2, 0]);
    add(box(.29, .008, .2, .002), std('#ffffff', .9, { map: lines }), [-1.08, H + .016, -1.86], [0, -.2, 0]);
    add(rod([-1.03, H + .028, -1.79], [-.93, H + .028, -1.93], .0065), M.yellow);
    add(rod([-1.03, H + .028, -1.79], [-1.04, H + .028, -1.776], .0005, .0065), M.woodL);
    // portalápices
    add(cyl(.04, .037, .1, 20, true), std('#2f7f86', .5, { side: THREE.DoubleSide }), [-2.15, H + .05, -2.25]);
    [M.yellow, M.rasp, M.woodD, M.mint].forEach((m, i) => add(rod([-2.15, H + .01, -2.25], [-2.18 + i * .022, H + .19, -2.25 + rnd(-.03, .03)], .006), m));
    // post-its
    [[-2.07, 1.14, M.yellow], [-1.94, 1.08, M.pink], [-.98, 1.12, M.mint], [-.87, 1.2, M.yellow]].forEach(([x, y, m]) => {
      const rz = rnd(-.14, .14);
      add(box(.1, .1, .004, .001, 1), m, [x, y, -2.496], [0, 0, rz]);
      for (let i = 0; i < 3; i++) add(box(.062 - i * .012, .005, .001, .0004, 1), M.woodD, [x - i * .005, y + .016 - i * .022, -2.4935], [0, 0, rz]);
    });
    add(box(.085, .003, .085, .001, 1), M.pink, [-1.84, H + .002, -1.84], [0, .3, 0]);

    // silla
    const chair = group(root, -1.42, 0, -1.34, -.3), ca = batch(chair);
    ca(box(.46, .04, .43, .018), M.wood, [0, .45, 0]);
    ca(box(.4, .055, .37, .027, 3), M.rasp, [0, .485, -.005]);
    for (const s of [-1, 1]) {
      ca(rod([s * .22, 0, -.2], [s * .185, .44, -.17], .016, .024), M.wood);
      ca(tube([[s * .22, 0, .22], [s * .19, .45, .18], [s * .19, .7, .215], [s * .18, .9, .24]], .021, 20, 8), M.wood);
      ca(rod([s * .205, .18, -.19], [s * .205, .18, .2], .01), M.wood);
    }
    ca(tube([[-.205, .86, .235], [0, .9, .275], [.205, .86, .235]], .034, 20, 10), M.wood);
    ca(tube([[-.19, .65, .205], [0, .66, .235], [.19, .65, .205]], .016, 16, 8), M.wood);
    for (const x of [-.09, 0, .09]) ca(rod([x, .66, .23], [x, .87, .265], .01), M.wood);
    ca.flush();
  }

  /* ================= acuario ================= */
  {
    const ax = .75, z = -2.0;
    add(box(1.36, .63, .53, .012), M.wood, [ax, .395, z]);
    add(box(1.42, .045, .565, .012), M.woodD, [ax, .73, z]);
    add(box(1.4, .04, .55, .01), M.woodD, [ax, .085, z]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      add(lathe([[0, 0], [.024, 0], [.042, .05], [.035, .068], [0, .068]], 16), M.woodD, [ax + sx * .63, 0, z + sz * .22]);
    for (const s of [-1, 1]) {
      const x = ax + s * .335, f = z + .272;
      add(box(.64, .57, .02, .006), M.wood, [x, .4, f]);
      for (const k of [-1, 1]) { add(box(.045, .46, .016, .006), M.woodL, [x + k * .24, .4, f + .014]); add(box(.525, .045, .016, .006), M.woodL, [x, .4 + k * .23, f + .014]); }
      add(box(.36, .34, .012, .006), M.woodD, [x, .4, f + .01]);
      add(sph(.022), M.brass, [ax + s * .055, .43, f + .045]);
      add(cyl(.008, .008, .03), M.brass, [ax + s * .055, .43, f + .025], [PI / 2, 0, 0]);
    }
    // urna: interior 1.3 x .7 x .5 desde y=.8
    add(box(1.36, .048, .56, .008), M.dark, [ax, .776, z]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(.016, .71, .016, .004), M.dark, [ax + sx * .655, 1.15, z + sz * .255]);
    for (const sz of [-1, 1]) add(box(1.33, .022, .018, .004), M.dark, [ax, 1.5, z + sz * .255]);
    for (const sx of [-1, 1]) add(box(.018, .022, .53, .004), M.dark, [ax + sx * .655, 1.5, z]);
    // tapa con luminaria
    add(box(1.38, .075, .58, .02), M.woodD, [ax, 1.578, z]);
    add(box(1.2, .022, .42, .008), M.wood, [ax, 1.625, z]);
    add(box(.14, .016, .045, .006), M.brass, [ax, 1.642, z + .1]);
    for (const sx of [-1, 1]) add(box(.03, .035, .3, .006), M.dark, [ax + sx * .57, 1.528, z]);
    anchors.tankLight = std('#eafcff', .4, { emissive: '#bfefff', emissiveIntensity: 1.3 });
    const lamp = new THREE.Mesh(box(1.1, .012, .09, .005), anchors.tankLight); lamp.position.set(ax, 1.534, z); root.add(lamp);

    const gm = new THREE.MeshPhysicalMaterial({ color: '#d6f2f4', roughness: .04, transparent: true, opacity: .09, depthWrite: false, clearcoat: 1 });
    anchors.glass = [[1.31, .69, .006, 0, .253], [1.31, .69, .006, 0, -.253], [.006, .69, .5, -.653, 0], [.006, .69, .5, .653, 0]].map(([w, h, d, x, oz], i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gm);
      m.position.set(ax + x, 1.145, z + oz); m.name = 'glass' + i; m.renderOrder = 2; root.add(m); return m;
    });

    // arena ondulada
    const sandH = (x, oz) => .055 + .018 * sin((x - ax) * 9 + 1) * cos(oz * 11) + .02 * max(0, -oz * 4) + .004 * sin(x * 70 + oz * 40);
    const sg = new THREE.BoxGeometry(1.295, 1, .495, 60, 1, 24), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) sp.setY(i, sp.getY(i) > 0 ? sandH(sp.getX(i) + ax, sp.getZ(i)) : 0);
    sg.computeVertexNormals();
    add(sg, std('#e8d3a0', 1, { map: tex(256, 256, (g, w, h) => { fill(g, '#eee4d2', 0, 0, w, h); speckle(g, w, h, 4000, .35); }) }), [ax, .8, z]);
    for (let i = 0; i < 90; i++) { const x = ax + rnd(-.62, .62), oz = rnd(-.22, .22); add(new THREE.IcosahedronGeometry(rnd(.006, .013), 0), i % 3 ? M.stone : M.cream, [x, .8 + sandH(x, oz), z + oz]); }
    for (const [x, oz, r] of [[-.12, -.05, .1], [-.01, .03, .065], [-.22, .04, .045], [.45, .1, .055], [.53, .05, .035]])
      add(lumpy(new THREE.IcosahedronGeometry(r, 2), .22), M.stone, [ax + x, .8 + .055 + r * .4, z + oz], [0, rnd(0, 6), 0], [1.15, .75, .9]);
    // tronco
    const bark = std('#6b452e', 1, { map: wood });
    for (const [pts, r] of [
      [[[-.05, .06, -.02], [.1, .14, .02], [.24, .17, -.04], [.34, .3, -.08]], .035],
      [[[.1, .14, .02], [.16, .24, .05], [.12, .36, .03]], .018],
      [[[.24, .17, -.04], [.38, .12, .02], [.44, .06, .06]], .02]]) {
      const p = pts.map(([x, y, oz]) => [ax + x, .8 + y, z + oz]);
      add(lumpy2(tube(p, r, 24, 9)), bark);
      add(sph(r * .95, 9, 7), bark, p[p.length - 1]);
    }
    // plantas acuáticas: cintas que ondean en el shader (uTime se actualiza en update)
    const sway = color => {
      const m = std(color, .6, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: .12 });
      m.onBeforeCompile = sh => {
        sh.uniforms.uTime = time;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nfloat h = max(position.y - .86, 0.);\ntransformed.x += sin(uTime*1.3 + position.y*9. + position.x*17.) * h * h * .16;\ntransformed.z += sin(uTime*.9 + position.x*23.) * h * h * .07;');
      };
      return m;
    };
    const greens = [sway('#3f9e5a'), sway('#2f8a4a'), sway('#86b84e'), sway('#a84a55')];
    const blade = (h, w, bend) => {
      const g = new THREE.PlaneGeometry(w, h, 2, 10), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getY(i) / h + .5, x = p.getX(i);
        p.setXYZ(i, x * (1 - u ** 3) * (.55 + .45 * sin(u * PI)) + bend * u * u, u * h, abs(x) * .4 + sin(u * 7) * .008);
      }
      g.computeVertexNormals(); return g;
    };
    for (const [x, oz, n, h, w, m] of [[-.55, -.14, 16, .5, .026, 0], [-.42, -.17, 11, .38, .022, 1], [-.5, .06, 14, .16, .022, 2], [.55, -.14, 14, .54, .03, 1], [.42, -.17, 9, .4, .02, 3], [.18, -.16, 10, .28, .018, 2], [-.3, .15, 10, .09, .016, 0], [.3, .16, 9, .08, .016, 1], [.57, .12, 8, .12, .02, 2]])
      for (let i = 0; i < n; i++) {
        const bx = ax + x + rnd(-.045, .045), bz = z + oz + rnd(-.035, .035);
        add(blade(h * rnd(.55, 1), w, rnd(-.07, .07)), greens[m], [bx, .84, bz], [0, rnd(-1.2, 1.2), 0]);
      }
  }

  /* ================= jaula ================= */
  {
    const cx = 2.15, cz = -1.9, R = .38, y0 = 1.3, yd = 1.93, top = 2.22;
    const at = (x, y, z = 0) => [cx + x, y, cz + z];
    add(lathe([[0, 0], [.05, 0], [.1, .012], [.39, .015], [.405, .03], [.41, .085], [.395, .09], [.385, .04], [0, .04]], 40), M.brass, at(0, y0 - .03));
    add(cyl(.37, .37, .004, 32), M.cream, at(0, y0 + .014));
    add(sph(.03), M.brass, at(0, y0 - .045));
    for (let i = 0; i < 36; i++) {
      const a = (i + .5) * 2 * PI / 36, c = cos(a) * R, s = sin(a) * R;
      const pts = [at(c, y0 + .04, s), at(c, (y0 + yd) / 2, s), at(c, yd - .06, s)];
      for (let k = 0; k <= 6; k++) { const q = k / 6 * PI / 2 * .94; pts.push(at(c * cos(q), yd + sin(q) * (top - yd), s * cos(q))); }
      add(tube(pts, .0038, 36, 5), M.brass);
    }
    for (const [y, r, t] of [[y0 + .065, R, .009], [1.68, R, .006], [yd, R, .009], [yd + .2, R * .72, .005]]) add(tor(r, t, 6, 56), M.brass, at(0, y), [PI / 2, 0, 0]);
    add(cyl(.06, .075, .035, 20), M.brass, at(0, top - .012));
    add(sph(.028), M.brass, at(0, top + .015));
    add(tor(.032, .008, 8, 24), M.brass, at(0, top + .06));
    // puertecita arqueada
    add(tube([at(-.11, 1.37, .37), at(-.11, 1.56, .374), at(-.07, 1.63, .385), at(0, 1.66, .39), at(.07, 1.63, .385), at(.11, 1.56, .374), at(.11, 1.37, .37)], .008, 30, 6), M.brass);
    add(sph(.015), M.brass, at(.11, 1.49, .385));
    // perchas
    for (const [y, oz] of [[1.55, .08], [1.85, -.1]]) {
      const h = Math.sqrt(R * R - oz * oz);
      add(rod(at(-h, y, oz), at(h, y, oz), .014), M.woodL);
    }
    // comedero y columpio de adorno
    add(lathe([[0, 0], [.035, 0], [.05, .045], [.04, .045], [.03, .015], [0, .015]], 16), M.ceramic, at(-.24, 1.54, .2));
    add(tor(.052, .005, 6, 20), M.brass, at(-.24, 1.58, .2), [PI / 2, 0, 0]);
    // cadena
    for (let y = top + .11, i = 0; y < 3.19; y += .046, i++) add(tor(.02, .0055, 6, 14), M.brass, at(0, y), [0, i % 2 ? PI / 2 : 0, 0], [.75, 1.45, .75]);
    add(cyl(.04, .05, .02), M.brass, at(0, 3.2));
  }

  /* ================= puerta ================= */
  {
    for (const [w, h, x, y] of [[.04, 2.15, 2.945, 1.075], [.04, 2.15, 3.855, 1.075], [.95, .035, 3.4, 2.133]])
      add(box(w, h, T + .01), M.wood, [x, y, -2.5 - T / 2]);
    for (const x of [2.885, 3.915]) { add(box(.085, 2.19, .028), M.woodD, [x, 1.095, -2.486]); add(box(.105, .14, .04), M.wood, [x, .07, -2.48]); }
    add(box(1.14, .095, .034), M.woodD, [3.4, 2.195, -2.483]);
    add(box(1.2, .03, .06), M.wood, [3.4, 2.255, -2.47]);

    // Bisagra a la derecha. rotation.y POSITIVO abre hacia el interior (+Z); seguro hasta ~1.7 rad.
    const pivot = group(root, 3.832, 0, -2.5); pivot.name = 'doorPivot'; anchors.doorPivot = pivot;
    const da = batch(pivot), W = .862, c = -W / 2;
    const skin = std('#c98a6b', .5, { map: wood }), trim = std('#b47254', .45, { map: wood });
    da(box(W, 2.1, .048, .006), skin, [c, 1.063, -.026]);
    for (const [y, h] of [[1.62, .72], [.84, .52], [.33, .32]]) for (const s of [-1, 1]) {
      const x = c + s * .19, w = .28;
      for (const k of [-1, 1]) { da(box(.03, h, .022, .01), trim, [x + k * (w / 2 - .015), y, .002]); da(box(w, .03, .022, .01), trim, [x, y + k * (h / 2 - .015), .002]); }
      da(box(w - .09, h - .09, .022, .011), skin, [x, y, -.002]);
      // cara trasera (visible con la puerta abierta)
      for (const k of [-1, 1]) { da(box(.03, h, .016, .007), trim, [x + k * (w / 2 - .015), y, -.052]); da(box(w, .03, .016, .007), trim, [x, y + k * (h / 2 - .015), -.052]); }
    }
    const kx = -W + .07;
    da(box(.055, .17, .012, .006), M.brass, [kx, 1.02, .004]);
    da(lathe([[0, 0], [.014, 0], [.012, .025], [.034, .045], [.034, .06], [.018, .072], [0, .074]], 24), M.brass, [kx, 1.05, .008], [PI / 2, 0, 0]);
    da(cyl(.008, .008, .006), M.dark, [kx, .97, .012], [PI / 2, 0, 0]);
    da(sph(.032), M.brass, [kx, 1.05, -.085]);
    da(cyl(.01, .01, .04), M.brass, [kx, 1.05, -.064], [PI / 2, 0, 0]);
    for (const y of [.3, 1.1, 1.85]) da(cyl(.012, .012, .12, 10), M.brass, [-.005, y, 0]);
    // carta clavada: guiño de contacto
    const L = group(pivot, c, 1.52, .022); L.rotation.z = -.07;
    const ea = batch(L);
    ea(box(.28, .185, .008, .003), M.ceramic);
    ea(extr(poly([[-.136, .089], [.136, .089], [0, -.012]]), .003), M.cream, [0, 0, .004]);
    for (const s of [-1, 1]) ea(rod([s * .135, -.087, .0055], [0, .005, .0055], .0018), M.cream);
    ea(cyl(.028, .03, .01, 20), M.rasp, [0, -.008, .01], [PI / 2, 0, 0]);
    ea(sph(.013), M.brass, [0, .082, .012]);
    ea.flush(); da.flush();
  }

  /* ================= percha de Fiona ================= */
  {
    const g = group(root, 2.7, 0, .7, -.3), a = batch(g);
    const nat = std('#c99a6b', .8, { map: wood });
    a(lathe([[0, 0], [.27, 0], [.28, .02], [.25, .05], [.06, .065], [0, .065]], 36), M.woodL);
    a(lumpy2(tube([[0, .05, 0], [.035, .35, .01], [-.025, .7, -.01], [0, 1.0, 0], [0, 1.14, 0]], .034, 40, 10)), nat);
    a(rod([-.3, 1.15, 0], [.3, 1.15, 0], .022, .022, 14), nat);
    for (const s of [-1, 1]) { a(sph(.022), nat, [s * .3, 1.15, 0]); a(cyl(.026, .026, .022, 14), M.woodD, [s * .29, 1.15, 0], [0, 0, PI / 2]); }
    a(tube([[.02, .55, 0], [-.11, .68, .03], [-.2, .75, .04], [-.3, .76, .04]], .019, 20, 8), nat);
    a(sph(.019), nat, [-.3, .76, .04]);
    a(tube([[-.015, .8, 0], [.09, .9, -.03], [.17, .93, -.05]], .016, 16, 8), nat);
    a(sph(.016), nat, [.17, .93, -.05]);
    // comedero
    a(rod([0, .92, 0], [.19, 1.02, .08], .008), M.brass);
    a(lathe([[0, 0], [.035, 0], [.075, .06], [.064, .065], [.035, .02], [0, .02]], 24), M.ceramic, [.21, 1.01, .09]);
    a(tor(.07, .006, 8, 28), M.teal, [.21, 1.07, .09], [PI / 2, 0, 0]);
    for (let i = 0; i < 28; i++) a(sph(.009, 6, 4), i % 3 ? M.yellow : M.woodL, [.21 + rnd(-.035, .035), 1.038 + rnd(0, .012), .09 + rnd(-.035, .035)], [0, rnd(0, 3), 0], [1.3, .7, 1]);
    // juguete colgante
    a(rod([-.22, 1.14, 0], [-.22, .97, 0], .0025), M.cream);
    [M.rasp, M.yellow, M.teal].forEach((m, i) => a(sph(.022), m, [-.22, 1.07 - i * .048, 0]));
    a.flush();
  }

  /* ================= caballete ================= */
  {
    const g = group(root, -2.75, 0, .8, .42), a = batch(g);
    for (const s of [-1, 1]) a(rod([s * .42, 0, .14], [s * .07, 1.86, -.075], .024, .02), M.woodL);
    a(rod([0, 0, -.55], [0, 1.82, -.1], .022, .018), M.woodL);
    a(rod([0, 1.6, -.09], [0, 1.92, -.075], .02), M.woodL);
    a(box(.66, .05, .035), M.woodL, [0, .48, .05]);
    a(box(1.0, .035, .13, .008), M.wood, [0, .915, .075]);
    a(box(1.0, .035, .015, .005), M.wood, [0, .945, .135]);
    a(box(.3, .045, .08, .01), M.wood, [0, 1.67, .0]);
    a(box(.9, .7, .036, .006), M.cream, [0, 1.3, .03]);
    a(cyl(.02, .02, .07), M.brass, [0, 1.68, .045], [PI / 2, 0, 0]);
    a.flush();
    const paint = tex(900, 700, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h * .7); sky.addColorStop(0, '#6f9fd0'); sky.addColorStop(.55, '#f4b9b4'); sky.addColorStop(1, '#ffdc9c');
      fill(c, sky, 0, 0, w, h);
      const blob = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
      blob(650, 300, 70, 70, '#fff0b8');
      for (const [x, y] of [[170, 130], [430, 90], [760, 170]]) for (let i = 0; i < 7; i++) blob(x + i * 26 - 70, y + rnd(-12, 12), rnd(35, 60), rnd(18, 34), 'rgba(255,240,235,.85)');
      // silueta de torre y tejados
      fill(c, '#a8707a', 250, 190, 80, 280); fill(c, '#a8707a', 263, 135, 54, 60); fill(c, '#a8707a', 276, 100, 28, 38);
      blob(290, 98, 10, 16, '#a8707a');
      for (let i = 0; i < 4; i++) fill(c, '#f4cfa8', 276, 215 + i * 55, 28, 26);
      for (let x = 0; x < w; x += 80) { const y = rnd(400, 450); fill(c, ['#c98a7c', '#e2ab8a', '#b77882'][rnd(0, 3) | 0], x, y, 82, 120); c.fillStyle = '#9d4f4b'; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 41, y - rnd(20, 45)); c.lineTo(x + 88, y); c.fill(); }
      fill(c, '#3f8b90', 0, 500, w, 200);
      for (let i = 0; i < 260; i++) fill(c, ['#8fc4c0', '#2f7f86', '#f4c9a8'][rnd(0, 3) | 0], rnd(0, w), rnd(510, 690), rnd(15, 60), rnd(3, 7));
      for (let i = 0; i < 260; i++) blob(rnd(0, 230) + (i % 2) * 690, rnd(560, 700), rnd(8, 24), rnd(8, 18), ['#4d8f55', '#69a85a', '#b3304f', '#e7778d', '#3b7a4a'][rnd(0, 5) | 0]);
      speckle(c, w, h, 5000, .14, 4);
    });
    const cv = new THREE.Mesh(new THREE.PlaneGeometry(.855, .665), std('#ffffff', .8, { map: paint }));
    cv.position.set(0, 1.3, .0486); cv.name = 'canvas'; cv.receiveShadow = true; g.add(cv); anchors.canvas = cv;

    // taburete con paleta y tarro de pinceles
    const st = group(root, -3.45, 0, 1.15, .3), s = batch(st);
    s(lathe([[0, .5], [.2, .5], [.215, .52], [.2, .545], [0, .545]], 32), M.wood);
    for (let i = 0; i < 3; i++) { const q = i * 2.1; s(rod([cos(q) * .2, 0, sin(q) * .2], [cos(q) * .12, .51, sin(q) * .12], .018, .024), M.wood); }
    s(cyl(.052, .048, .13, 24, true), new THREE.MeshStandardMaterial({ color: '#bfe3e2', roughness: .1, transparent: true, opacity: .4, side: THREE.DoubleSide, depthWrite: false }), [-.06, .61, -.07]);
    s(tor(.053, .005, 6, 28), M.teal, [-.06, .675, -.07], [PI / 2, 0, 0]);
    [M.rasp, M.teal, M.yellow, M.woodD, M.woodL].forEach((m, i) => {
      const q = i * 1.3, tip = [-.06 + cos(q) * .075, .82 + rnd(0, .08), -.07 + sin(q) * .06], base = [-.06 - cos(q) * .02, .56, -.07 - sin(q) * .02];
      s(rod(base, tip, .006, .0075), m);
      const d = V(...tip).sub(V(...base)).normalize(), f = k => V(...tip).addScaledVector(d, k).toArray();
      s(rod(tip, f(.028), .008), M.metal);
      s(rod(f(.028), f(.07), .01, .001), M.dark);
    });
    const pal = new THREE.Shape();
    pal.moveTo(-.15, 0); pal.bezierCurveTo(-.16, .13, .15, .15, .16, .02); pal.bezierCurveTo(.17, -.07, .08, -.05, .06, -.08); pal.bezierCurveTo(.03, -.13, -.14, -.12, -.15, 0);
    const hole = new THREE.Path(); hole.absellipse(.09, -.01, .022, .018, 0, PI * 2, true); pal.holes.push(hole);
    s(extr(pal, .008, .003), M.woodL, [.02, .549, .065], [-PI / 2, 0, 0]);
    ['#b3304f', '#2f7f86', '#f2cf63', '#ffffff', '#4a5fa8', '#69a85a'].forEach((col, i) => {
      const q = .35 + i * .5;
      s(sph(.022, 10, 8), std(col, .25), [.02 + cos(q) * .095 - .015, .562, .065 - sin(q) * .065], [0, 0, 0], [1, .35, .85]);
    });
    s.flush();
  }

  /* ================= zapatillas ================= */
  {
    const foot = new THREE.Shape(); // puntera en +x
    foot.moveTo(-.13, 0); foot.bezierCurveTo(-.135, .06, -.06, .055, 0, .045); foot.bezierCurveTo(.07, .065, .14, .055, .14, 0);
    foot.bezierCurveTo(.14, -.055, .07, -.062, 0, -.045); foot.bezierCurveTo(-.06, -.052, -.135, -.06, -.13, 0);
    const upper = sph(1, 32, 20), p = upper.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const h = .06 + .032 * THREE.MathUtils.smoothstep(-x, -.3, .7); // talón alto, puntera baja
      p.setXYZ(i, x * .128 + .004, max(y, -.12) * h, z * .052 * (1 - .12 * cos(x * PI * 1.3)));
    }
    upper.computeVertexNormals();
    const knit = std('#f4efe8', .9);
    for (const [x, z, ry] of [[-2.22, 1.38, -.5], [-2.02, 1.55, -.15]]) {
      const g = group(root, x, 0, z, ry), a = batch(g);
      a(extr(foot, .02, .007), M.ceramic, [0, .032, 0], [PI / 2, 0, 0]);
      a(extr(foot, .006, .004), M.rasp, [0, .01, 0], [PI / 2, 0, 0]);
      a(upper, knit, [0, .046, 0]);
      a(tor(.035, .0075, 10, 28), M.rasp, [-.055, .127, 0], [PI / 2, 0, 0], [1.25, .92, 1]);
      a(sph(.045), M.teal, [-.095, .07, 0], [0, 0, 0], [.72, .85, 1.02]); // contrafuerte
      a(box(.012, .045, .016, .005), M.rasp, [-.122, .115, 0], [0, 0, .2]); // tirador
      a(sph(.035), M.dark, [-.055, .12, 0], [0, 0, 0], [1.2, .25, .85]);
      for (let i = 0; i < 4; i++) { const lx = .002 + i * .024, ly = .123 - i * .009; a(tube([[lx, ly - .016, -.033], [lx + .004, ly + .003, 0], [lx, ly - .016, .033]], .0045, 10, 6), M.teal); }
      for (const s of [-1, 1]) a(tube([[-.105, .065, s * .037], [-.03, .048, s * .052], [.05, .085, s * .046]], .007, 20, 6), M.rasp);
      a.flush();
    }
  }

  /* ================= cuadros y mapa ================= */
  {
    const art = (kind) => tex(384, 288, (g, w, h) => {
      fill(g, kind === 'map' ? '#a9cfd0' : '#f6ecdc', 0, 0, w, h);
      if (kind === 'map') {
        for (let i = 0; i < 7; i++) { let x = rnd(50, w - 50), y = rnd(50, h - 50); g.fillStyle = ['#e8cf9c', '#c9d69a', '#e9bfa4'][i % 3]; for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(x += rnd(-20, 20), y += rnd(-16, 16), rnd(8, 26), 0, 7); g.fill(); } }
        g.strokeStyle = 'rgba(80,60,50,.25)'; for (let x = 0; x < w; x += 48) g.strokeRect(x, -2, 48, h + 4); for (let y = 0; y < h; y += 48) g.strokeRect(-2, y, w + 4, 48);
        g.strokeStyle = '#b3304f'; g.lineWidth = 3; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(90, 190); g.quadraticCurveTo(170, 60, 290, 120); g.stroke(); g.setLineDash([]);
        for (const [x, y] of [[90, 190], [290, 120]]) { g.fillStyle = '#b3304f'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
      } else {
        const cx = w / 2;
        g.strokeStyle = '#4d7a4f'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, h - 20); g.quadraticCurveTo(cx - 20, h / 2, cx + 6, 40); g.stroke();
        for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, y = 60 + i * 16; g.fillStyle = kind === 'leaf' ? ['#69a85a', '#3b7a4a'][i % 2] : ['#b3304f', '#e7778d', '#e0a93b'][i % 3]; g.beginPath(); g.ellipse(cx + s * 36, y, 32, 12, -s * .5, 0, 7); g.fill(); }
      }
      speckle(g, w, h, 1500, .1);
    });
    const frame = (w, h, kind, x, y, z, ry, fm) => {
      const g = group(root, x, y, z, ry), a = batch(g);
      for (const s of [-1, 1]) { a(box(.035, h + .07, .035, .01), fm, [s * (w / 2 + .018), 0, .018]); a(box(w + .07, .035, .035, .01), fm, [0, s * (h / 2 + .018), .018]); }
      a(box(w, h, .01, .002), std('#ffffff', .8, { map: art(kind) }), [0, 0, .008]);
      a.flush();
    };
    frame(.66, .48, 'map', .42, 2.2, -2.5, 0, M.woodD);
    frame(.24, .32, 'leaf', 1.3, 2.35, -2.5, 0, M.brass);
    frame(.22, .28, 'flower', 1.3, 1.92, -2.5, 0, M.white);
    frame(.6, .45, 'leaf', -4, 1.75, .0, PI / 2, M.white);
    frame(.34, .44, 'flower', -4, 1.9, .68, PI / 2, M.woodD);
    frame(.55, .72, 'flower', 4, 1.75, -.7, -PI / 2, M.woodD);
    frame(.4, .3, 'map', 4, 1.95, .15, -PI / 2, M.brass);
  }

  /* ================= guirnalda ================= */
  {
    const hooks = [-3.95, -2.65, -1.35, 0, 1.35, 2.65, 3.95], pts = [];
    for (let i = 0; i < hooks.length - 1; i++) for (let k = 0; k < 8; k++) {
      const u = k / 8;
      pts.push([THREE.MathUtils.lerp(hooks[i], hooks[i + 1], u), 3.045 - .17 * 4 * u * (1 - u), -2.41]);
    }
    pts.push([3.95, 3.045, -2.41]);
    add(tube(pts, .005, 300, 5), M.dark);
    hooks.forEach(x => add(sph(.016), M.brass, [x, 3.045, -2.41]));
    anchors.bulbs = std('#ffe9b8', .35, { emissive: '#ffbe55', emissiveIntensity: 1.8 });
    const bl = [], caps = [];
    pts.forEach((p, i) => { if (i % 8 === 0) return; caps.push({ p: [p[0], p[1] - .016, p[2]] }); bl.push({ p: [p[0], p[1] - .048, p[2]] }); });
    inst(root, sph(.022, 10, 8).scale(1, 1.3, 1), anchors.bulbs, bl, false);
    inst(root, cyl(.01, .012, .025, 8), M.dark, caps, false);
  }

  add.flush();
  const update = t => { time.value = t; for (const f of updates) f(t); };
  return { group: root, anchors, update };
}

// corteza: rugosidad suave sobre un tubo sin mover su eje
function lumpy2(g) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .0045 * sin(y * 70 + x * 40) * cos(z * 90 + y * 25);
    p.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k);
  }
  return g;
}
