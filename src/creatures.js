// Fiona (Pionus senilis), agapornis y guppies. Todo procedural, sin luces ni archivos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const paint = (g, color) => {
  const c = C(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

/* ---------- loft: estaciones [zDorso,yDorso,zVientre,yVientre,semiancho] ---------- */
const catmull = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function station(st, s) {
  const n = st.length - 1, i = Math.min(n - 1, Math.floor(clamp(s, 0, n))), t = clamp(s, 0, n) - i;
  return st[i].map((_, k) => catmull(st[Math.max(0, i - 1)][k], st[i][k], st[i + 1][k], st[Math.min(n, i + 2)][k], t));
}
// θ=0 vientre/frente, θ=π dorso
function surf(st, s, th, out = V()) {
  const [zb, yb, zf, yf, w] = station(st, s), c = Math.cos(th);
  return out.set(Math.max(0, w) * Math.sin(th), (yb + yf) / 2 + ((yf - yb) / 2) * c, (zb + zf) / 2 + ((zf - zb) / 2) * c);
}
const normalAt = (st, s, th) => surf(st, s, th + 0.03).sub(surf(st, s, th - 0.03))
  .cross(surf(st, s + 0.08, th).sub(surf(st, s - 0.08, th))).normalize();
function loft(st, rings, segs, colorAt) {
  const pos = [], col = [], idx = [], p = V(), n = st.length - 1;
  for (let i = 0; i <= rings; i++) for (let j = 0; j < segs; j++) {
    const s = (i / rings) * n, th = (j / segs) * Math.PI * 2;
    surf(st, s, th, p);
    pos.push(p.x, p.y, p.z);
    colorAt(s, th).toArray(col, col.length);
    if (i < rings) {
      const a = i * segs + j, b = i * segs + ((j + 1) % segs);
      idx.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------- pluma unitaria: base en 0, punta +x, ancho z, cara +y ---------- */
function featherGeo(c0, c1, pointed, nu = 6, soft = false) {
  const g = new THREE.PlaneGeometry(1, 1, nu, 2), p = g.attributes.position;
  const col = [], a = C(c0), b = C(c1), t = C();
  for (let i = 0; i < p.count; i++) {
    const u = Math.sin((p.getX(i) + 0.5) * Math.PI / 2), v = p.getY(i) * 2; // vértices densos en la punta
    const prof = Math.pow(Math.sin((Math.min(1, u * (pointed ? 4 : 2.2) + 0.06) * Math.PI) / 2), 0.7) *
      Math.pow(Math.max(0, 1 - Math.pow(u, pointed ? 2.4 : 4)), 0.55);
    p.setXYZ(i, u, 0.07 * u * (1 - u) - 0.06 * v * v * prof + (Math.abs(v) < 0.1 ? 0.012 : 0), v * 0.5 * prof);
    t.copy(a).lerp(b, smooth(0.3, 0.85, u));
    const shade = (1 - 0.3 * smooth(0.45, 1, Math.abs(v)) - 0.14 * smooth(0.75, 1, u)) * (v === 0 ? 1.12 : 1);
    col.push(t.r * shade, t.g * shade, t.b * shade);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  // plumas de contorno: normales casi planas para que no parezcan escamas sueltas
  if (soft) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
  return g;
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = V(), S = V();
const X = V(), Y = V(), Z = V(), ZAXIS = V(0, 0, 1), ID = new THREE.Quaternion();
const basisQuat = (d, n, out) => {
  X.copy(d).normalize();
  Y.copy(n).addScaledVector(X, -n.dot(X)).normalize();
  Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(M4.makeBasis(X, Y, Z));
};

const featherMat = () => new THREE.MeshPhysicalMaterial({
  vertexColors: true, side: THREE.DoubleSide, roughness: 0.78, specularIntensity: 0.35, sheen: 0.2, sheenRoughness: 0.4, sheenColor: C('#2a6f8c'),
});

const instanced = (geo, mat, n, parent) => {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  parent.add(m);
  return m;
};

/* ---------- ave genérica ---------- */
function buildBird(o) {
  const rand = rng(o.seed), group = new THREE.Group(), root = new THREE.Group();
  group.add(root);
  const st = o.stations, N = st.length - 1;
  const PIV = V(0, 0.203, 0.006);
  const headW = (s) => smooth(4.6, 6.9, s);
  const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const mesh = (g, m, parent = root) => {
    const x = new THREE.Mesh(g, m);
    x.castShadow = x.receiveShadow = true;
    parent.add(x);
    return x;
  };

  /* cuerpo continuo cola→coronilla */
  const RINGS = o.rings, SEGS = o.segs;
  const bodyGeo = loft(st, RINGS, SEGS, (s, th) => o.color(s, Math.cos(th), 0.5).multiplyScalar(0.9));
  const rest = bodyGeo.attributes.position.array.slice();
  mesh(bodyGeo, skinMat).frustumCulled = false;

  /* cabeza: ojos, anillo, pico */
  const head = new THREE.Group();
  head.position.copy(PIV);
  root.add(head);
  const soft = [], glossy = [], lids = [], eyePts = [];
  for (const side of [-1, 1]) {
    const th = side * o.eyeTh, p = surf(st, o.eyeS, th);
    const n = normalAt(st, o.eyeS, th);
    const q = new THREE.Quaternion().setFromUnitVectors(ZAXIS, n), r = o.eyeR;
    eyePts.push(p.clone());
    const at = (g, d) => g.applyQuaternion(q).translate(...p.clone().addScaledVector(n, d).sub(PIV).toArray());
    soft.push(at(paint(new THREE.TorusGeometry(r * 1.22, r * 0.26, 6, 18), o.ring), 0.0022));
    glossy.push(at(paint(new THREE.SphereGeometry(r, 16, 10).scale(1, 1, 0.55), o.iris), 0.0012));
    glossy.push(at(paint(new THREE.SphereGeometry(r * 0.66, 12, 8).scale(1, 1, 0.5), '#0b0708'), 0.0012 + r * 0.33));
    glossy.push(at(paint(new THREE.SphereGeometry(r * 0.17, 8, 6).translate(r * 0.3, r * 0.35, 0), '#ffffff'), 0.0014 + r * 0.66));
    const lid = mesh(paint(new THREE.SphereGeometry(r * 1.12, 14, 8).scale(1, 1, 0.75), o.lid), skinMat, head);
    lid.position.copy(p).addScaledVector(n, 0.0018).sub(PIV);
    lid.quaternion.copy(q);
    lids.push(lid);
  }
  for (const b of o.beak) {
    const c = C(b.color), tip = C(b.tip);
    soft.push(loft(b.st, 16, 14, (s) => c.clone().lerp(tip, smooth(1.5, b.st.length - 1, s))).translate(0, -0.228, -0.045).scale(-1.02, 1.04, 1.02).translate(-PIV.x, 0.228 - PIV.y, 0.047 - PIV.z));
    soft[soft.length - 1].computeVertexNormals();
  }
  mesh(mergeGeometries(soft), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.3 }), head);
  mesh(mergeGeometries(glossy), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08 }), head);

  /* plumas de contorno en capas */
  const body = [];
  const mouth = V(0, o.mouthY, st[7][2]);
  let row = 0;
  for (let s = 0.7; s < N - 0.25; row++) {
    const isHead = s > 5.6, len = o.featherLen * (isHead ? 0.55 : 1), wid = len * 0.62;
    const ring = [], a = surf(st, s, Math.PI / 2), c = station(st, s);
    const rx = c[4], ry = Math.hypot(c[2] - c[0], c[3] - c[1]) / 2;
    const count = Math.max(5, Math.round((2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2)) / (wid * 0.52)));
    for (let j = 0; j < count; j++) {
      const th = ((j + (row % 2) * 0.5 + (rand() - 0.5) * 0.25) / count) * Math.PI * 2;
      const ss = s + (rand() - 0.5) * 0.12, p = surf(st, ss, th);
      const dS = surf(st, ss + 0.08, th).sub(surf(st, ss - 0.08, th));
      const n = normalAt(st, ss, th);
      const tipAt = p.clone().addScaledVector(dS.clone().normalize(), -len * 0.8);
      if (eyePts.some((e) => e.distanceTo(p) < o.eyeR * 2 || e.distanceTo(tipAt) < o.eyeR * 1.9) || p.distanceTo(mouth) < 0.011
        || (Math.abs(tipAt.x) < 0.01 && tipAt.z > 0.058 && tipAt.y > 0.21 && tipAt.y < 0.234)) continue; // deja el pico despejado
      const d = dS.clone().normalize().negate().addScaledVector(n, 0.09);
      ring.push({
        s: ss, p: p.addScaledVector(n, 0.0008), q: basisQuat(d, n, new THREE.Quaternion()),
        l: len * (0.85 + rand() * 0.3), w: wid, c: o.color(ss, Math.cos(th), rand()), ph: rand() * 6,
      });
    }
    body.push(...ring);
    // separación en arco constante a lo largo del lomo
    const arc = surf(st, s + 0.1, Math.PI / 2).distanceTo(a) + surf(st, s + 0.1, Math.PI).distanceTo(surf(st, s, Math.PI));
    s += clamp((len * 0.3) / Math.max(arc * 5, 0.004), 0.12, 0.45);
  }
  o.extra?.(body, st, rand);
  const contour = instanced(featherGeo('#ffffff', '#ffffff', false, 4, true), featherMat(), body.length, root);
  body.forEach((f, i) => contour.setColorAt(i, f.c));

  /* alas y cola */
  const flights = [], coverts = [];
  for (const side of [-1, 1]) {
    const m = (x, y, z) => V(side * x, y, z);
    const arm = [m(0.038, 0.172, -0.012), m(0.095, 0.196, -0.035), m(0.15, 0.212, -0.028), m(0.185, 0.205, -0.038)];
    const along = (u) => (u < 0.5 ? arm[0].clone().lerp(arm[1], u * 2) : arm[1].clone().lerp(arm[2], u * 2 - 1));
    // ala plegada: se pega a la superficie del cuerpo (s baja hacia la cola, th rodea costado→dorso)
    const fold = (u, out, th) => {
      const s = 4.9 - 2.6 * u, n = normalAt(st, s, side * th);
      return { p: surf(st, s, side * th).addScaledVector(n, 0.005 + out), n };
    };
    const add = (list, f, k, color) => list.push({ ...f, k, c: color, x: 0, v: 0, side });
    for (let i = 0; i < 9; i++) { // primarias
      const u = i / 8, len = o.wingLen * (0.82 + 0.3 * Math.sin(u * 2.4));
      add(flights, {
        a: { ...fold(0.5 + 0.5 * u, 0.001 + i * 0.0005, 2.15 + 0.35 * u), d: m(-0.07 - 0.03 * u, -0.76 + 0.1 * u, -0.66), l: len * (1.08 - 0.3 * u), w: 0.021 },
        b: { p: arm[2].clone().lerp(arm[3], u).add(m(0, 0, -0.002 - i * 0.0006)), d: m(lerp(0.15, 1, Math.pow(u, 0.9)), lerp(-1, 0.02, u), -0.2), n: m(0, 0, 1), l: len * 1.08, w: 0.027 },
      }, 34 + 30 * (1 - u), 0);
    }
    for (let i = 0; i < 10; i++) { // secundarias
      const u = i / 9;
      add(flights, {
        a: { ...fold(u * 0.75, 0.001 + i * 0.0003, 1.85), d: m(-0.08, -0.74, -0.67), l: o.wingLen * 0.72, w: 0.026 },
        b: { p: along(u).add(m(0, -0.004, -0.001 + i * 0.0003)), d: m(0.18 * u - 0.02, -1, -0.3), n: m(0, 0, 1), l: o.wingLen * lerp(0.62, 0.8, u), w: 0.031 },
      }, 75 - 30 * u, 0);
    }
    // coberteras: 4 filas
    for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) {
      const u = (i + (r % 2) * 0.5) / 12;
      const l = o.wingLen * [0.46, 0.36, 0.28, 0.2][r];
      const bp = u < 0.82 ? along(u / 0.82) : arm[2].clone().lerp(arm[3], (u - 0.82) / 0.18);
      add(coverts, {
        a: { ...fold(u * 0.72, r * 0.0012, 1.45 + r * 0.32), d: m(-0.06 - 0.02 * r, -0.72, -0.69), l: l * 1.15, w: 0.022 - r * 0.002 },
        b: { p: bp.add(m(0, 0.004 * r - 0.004, 0.0025 + r * 0.0018)), d: m(0.1 + 0.6 * u * u, -1, -0.15), n: m(0, 0, 1), l, w: 0.024 - r * 0.002 },
      }, 80 - 30 * u, o.covert(r, rand()));
    }
  }
  const tail = [];
  for (let i = 0; i < 12; i++) {
    const u = (i / 11) * 2 - 1;
    tail.push({ u, k: 40, x: 0, v: 0, side: 0, l: o.tailLen * (1 - 0.14 * u * u), w: 0.025 });
  }
  const flightMesh = instanced(featherGeo(o.flight0, o.flight1, true, 7), featherMat(), flights.length + tail.length, root);
  const covMesh = instanced(featherGeo('#ffffff', '#ffffff', false, 4, true), featherMat(), coverts.length, root);
  coverts.forEach((f, i) => covMesh.setColorAt(i, f.c));

  /* patas zigodáctilas: 2 dedos delante, 2 detrás, abrazando una barra bajo y=0 */
  const feet = [], R = 0.012;
  const onBar = (x, ang, lift = 0.0035) => V(x, -R + (R + lift) * Math.cos(ang), (R + lift) * Math.sin(ang));
  for (const side of [-1, 1]) {
    const x = side * 0.026;
    const leg = new THREE.CatmullRomCurve3([V(x * 0.9, 0.048, -0.012), V(x, 0.022, -0.003), V(x, 0.006, 0)]);
    feet.push(paint(new THREE.TubeGeometry(leg, 6, 0.0062, 8), o.leg));
    feet.push(paint(new THREE.SphereGeometry(0.0068, 10, 8).translate(x, 0.005, 0), o.leg));
    for (const dir of [-1, 1]) for (const toe of [-1, 1]) {
      const reach = dir > 0 ? 1.9 + 0.2 * toe * side : 1.7 - 0.2 * toe * side;
      const pts = [V(x, 0.006, 0), onBar(x + toe * 0.006, dir * 0.45, 0.0042), onBar(x + toe * 0.0085, dir * reach * 0.7), onBar(x + toe * 0.009, dir * reach)];
      const curve = new THREE.CatmullRomCurve3(pts);
      feet.push(paint(new THREE.TubeGeometry(curve, 7, 0.0036, 6), o.leg));
      const claw = new THREE.ConeGeometry(0.0024, 0.009, 6).applyQuaternion(Q.setFromUnitVectors(V(0, 1, 0), curve.getTangent(1).add(V(0, -0.35, 0)).normalize()));
      feet.push(paint(claw.translate(...pts[3].toArray()), '#5a4a46'));
    }
  }
  mesh(mergeGeometries(feet), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));

  /* ---------- animación ---------- */
  const cur = V(), vel = V(), goal = V(); // pitch, yaw, roll
  let nextSac = 0, nextBlink = 1.2, blinkT = -9, fluffT = -9, nextFluff = 4 + rand() * 5;
  const sac = V(), look = V(), ringQ = Array.from({ length: RINGS + 1 }, () => new THREE.Quaternion());
  const headQ = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), qs = new THREE.Quaternion(), D = V(), Nn = V();

  function update(t, dt, state = {}) {
    dt = clamp(dt || 0.016, 0, 0.05);
    const ph = o.seed % 7;
    // sacadas de loro: salto rápido y pausa
    if (t >= nextSac) {
      nextSac = t + 0.45 + rand() * 1.9;
      const tilt = rand() < 0.3;
      sac.set((rand() - 0.5) * 0.45, (rand() - 0.5) * 1.5, tilt ? (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.25) : (rand() - 0.5) * 0.18);
    }
    goal.copy(sac);
    if (state.look) {
      group.updateWorldMatrix(true, false);
      group.worldToLocal(look.copy(state.look)).sub(PIV);
      goal.set(
        clamp(-Math.atan2(look.y, Math.hypot(look.x, look.z)), -0.6, 0.55) + sac.x * 0.15,
        clamp(Math.atan2(look.x, look.z), -1.5, 1.5) + sac.y * 0.08,
        sac.z * 0.7);
    }
    if (state.head) goal.copy(state.head);
    for (let i = 0; i < 2; i++) { // muelle amortiguado en dos subpasos
      vel.addScaledVector(D.copy(goal).sub(cur), 150 * dt / 2).multiplyScalar(Math.exp(-19 * dt / 2));
      cur.addScaledVector(vel, dt / 2);
    }
    headQ.setFromEuler(euler.set(cur.x, cur.y, cur.z));
    head.quaternion.copy(headQ);

    if (t >= nextBlink) { blinkT = t; nextBlink = t + 1.6 + rand() * 3.5; }
    const bl = (t - blinkT) / 0.18, shut = bl > 0 && bl < 1 ? Math.sin(bl * Math.PI) : 0;
    for (const l of lids) { l.visible = shut > 0.05; l.scale.set(1, shut, 1); }

    if (t >= nextFluff) { fluffT = t; nextFluff = t + 7 + rand() * 9; }
    const fl = (t - fluffT) / 1.8, fluff = fl > 0 && fl < 1 ? Math.sin(fl * Math.PI) ** 2 : 0;
    const breath = Math.sin(t * 2.6 + ph);

    // cuerpo: respiración + cuello que sigue a la cabeza
    const pos = bodyGeo.attributes.position.array;
    for (let i = 0; i <= RINGS; i++) {
      const s = (i / RINGS) * N, q = ringQ[i].slerpQuaternions(ID, headQ, headW(s));
      const puff = 1 + (0.018 * breath + 0.07 * fluff) * Math.exp(-((s - 3.8) ** 2) / 4);
      for (let j = 0; j < SEGS; j++) {
        const k = (i * SEGS + j) * 3;
        P.set(rest[k] * puff, rest[k + 1], rest[k + 2] + (puff - 1) * 0.03 * Math.cos((j / SEGS) * 6.283)).sub(PIV).applyQuaternion(q).add(PIV);
        P.toArray(pos, k);
      }
    }
    bodyGeo.attributes.position.needsUpdate = true;
    bodyGeo.computeVertexNormals();

    body.forEach((f, i) => {
      qs.slerpQuaternions(ID, headQ, headW(f.s));
      const bump = Math.exp(-((f.s - 3.8) ** 2) / 4);
      const puff = 1 + (0.018 * breath + 0.07 * fluff) * bump;
      P.set(f.p.x * puff, f.p.y, f.p.z + (puff - 1) * 0.015).sub(PIV).applyQuaternion(qs).add(PIV);
      Q.copy(qs).multiply(f.q).multiply(Q2.setFromAxisAngle(ZAXIS, fluff * (0.22 + 0.1 * Math.sin(f.ph + t * 20)) * (f.s > 7.6 ? 1.3 : 0.9)));
      contour.setMatrixAt(i, M4.compose(P, Q, S.set(f.l, f.l, f.w)));
    });
    contour.instanceMatrix.needsUpdate = true;

    const spread = clamp(state.spread ?? 0, 0, 1);
    const spring = (f) => { // inercia propia de cada pluma
      f.v += ((spread - f.x) * f.k - f.v * Math.sqrt(f.k) * 1.25) * dt;
      f.x += f.v * dt;
      return clamp(f.x, 0, 1.08);
    };
    const place = (m, i, f) => {
      const a = f.a, b = f.b, x = spring(f);
      const flap = x * ((state.flap ?? 0) * Math.sin(t * 34 + ph) * 0.5 + 0.035 * Math.sin(t * 3 + f.b.p.y * 40));
      P.lerpVectors(a.p, b.p, x);
      D.copy(a.d).normalize().lerp(S.copy(b.d).normalize(), x);
      Nn.lerpVectors(a.n, b.n, x).normalize();
      // a medio abrir, el ala se separa del flanco para no atravesar el cuerpo
      P.x += f.side * Math.sin(clamp(x, 0, 1) * Math.PI) * 0.025;
      const dist = Math.abs(P.x) - 0.04;
      P.y += dist * flap;
      P.z += dist * flap * 0.4;
      basisQuat(D, Nn, Q);
      m.setMatrixAt(i, M4.compose(P, Q, S.set(lerp(a.l, b.l, x), lerp(a.l, b.l, x), lerp(a.w, b.w, x))));
    };
    flights.forEach((f, i) => place(flightMesh, i, f));
    coverts.forEach((f, i) => place(covMesh, i, f));
    tail.forEach((f, i) => {
      const x = spring(f), fan = f.u * (0.09 + 0.42 * x + 0.1 * fluff);
      D.set(Math.sin(fan), -0.8 * Math.cos(fan), -0.62 * Math.cos(fan) + Math.sin(t * 1.3 + ph) * 0.025);
      P.set(f.u * 0.014, o.tailY, o.tailZ - 0.004 * (1 - Math.abs(f.u)));
      basisQuat(D, Nn.set(f.u * 0.1, 0.55, -0.8), Q);
      flightMesh.setMatrixAt(flights.length + i, M4.compose(P, Q, S.set(f.l, f.l, f.w)));
    });
    flightMesh.instanceMatrix.needsUpdate = covMesh.instanceMatrix.needsUpdate = true;
    root.position.y = breath * 0.0007;
  }
  update(0, 0.016, {});
  return { group, update };
}

/* ---------- Fiona ---------- */
const FIONA_ST = [
  [-0.072, 0.056, -0.052, 0.038, 0.012],
  [-0.080, 0.072, -0.022, 0.023, 0.031],
  [-0.077, 0.103, 0.018, 0.027, 0.049],
  [-0.066, 0.136, 0.048, 0.062, 0.058],
  [-0.050, 0.167, 0.059, 0.112, 0.056],
  [-0.033, 0.192, 0.053, 0.152, 0.046],
  [-0.028, 0.212, 0.047, 0.184, 0.039],
  [-0.033, 0.234, 0.055, 0.208, 0.042],
  [-0.028, 0.258, 0.058, 0.234, 0.043],
  [-0.012, 0.276, 0.052, 0.256, 0.037],
  [0.008, 0.283, 0.040, 0.270, 0.023],
  [0.022, 0.280, 0.027, 0.278, 0.001],
];
const F = {
  head: C('#2a2274'), headHi: C('#41359c'), white: C('#fffaf0'), teal: C('#137a62'), teal2: C('#27a08a'),
  bronze: C('#8a5a1c'), spot: C('#dcb260'), green: C('#1f7a28'), green2: C('#3f9a26'), nape: C('#18496a'), red: C('#e01c22'),
};
function fionaColor(s, front, r) {
  const jit = (c) => c.clone().offsetHSL((r - 0.5) * 0.025, 0, (r - 0.5) * 0.06);
  if ((s > 8.55 && front > 0.42 - (s - 8.55) * 0.3) || (s > 7.9 && front > 0.8)) return jit(F.white).multiplyScalar(1.9);          // frente
  if (s > 5.75 && s < 7.3 && front > 0.62 + Math.abs(s - 6.4) * 0.22) return jit(F.white).multiplyScalar(1.9); // garganta
  if (s + r * 0.5 > 6.1) return jit(r > 0.72 ? F.headHi : F.head);
  if (s < 2.1 + r * 0.4 && front > -0.1) return jit(F.red);
  if (front < 0.15) {
    if (s > 5.2 + r * 0.4) return jit(F.nape);
    if (s > 3.0 + r * 0.5) return jit(r > 0.76 ? F.spot : F.bronze);
    return jit(r > 0.6 ? F.green2 : F.green);
  }
  if (s > 3.0 + r * 0.6) return jit(r > 0.7 ? F.teal2 : F.teal);
  return jit(r > 0.55 ? F.teal : F.green2);
}

const BEAK_FIONA = [
  { // maxilar superior ganchudo: [zInf,yInf,zSup,ySup,semiancho]
    color: '#e9dcbc', tip: '#bfa985',
    st: [
      [0.040, 0.222, 0.040, 0.254, 0.018],
      [0.054, 0.224, 0.059, 0.254, 0.016],
      [0.064, 0.225, 0.075, 0.247, 0.0125],
      [0.068, 0.219, 0.083, 0.233, 0.0085],
      [0.069, 0.210, 0.081, 0.218, 0.0048],
      [0.0688, 0.201, 0.0712, 0.202, 0.0006],
    ],
  },
  {
    color: '#d7c49c', tip: '#b39c78',
    st: [
      [0.040, 0.207, 0.040, 0.226, 0.0145],
      [0.054, 0.205, 0.059, 0.224, 0.013],
      [0.064, 0.209, 0.069, 0.221, 0.008],
      [0.069, 0.216, 0.070, 0.218, 0.0006],
    ],
  },
];

export function createFiona() {
  const b = buildBird({
    seed: 20231, stations: FIONA_ST, rings: 48, segs: 36, color: fionaColor, featherLen: 0.027,
    eyeS: 8.05, eyeTh: 1.12, eyeR: 0.0066, ring: '#dc9a98', iris: '#4a2a1c', lid: '#c9928e',
    beak: BEAK_FIONA, mouthY: 0.224,
    covert: (r, k) => (r < 2 ? (k > 0.55 ? C('#2f6b3c') : F.green2.clone()) : (k > 0.68 ? F.spot.clone() : F.bronze.clone())).offsetHSL(0, 0, (k - 0.5) * 0.05),
    flight0: '#3b8036', flight1: '#1d4f80', wingLen: 0.138, tailLen: 0.098, tailY: 0.064, tailZ: -0.062,
    leg: '#d3a29c',
    extra(body, st, rand) { // infracobertoras rojas bajo la cola
      for (let i = 0; i < 16; i++) {
        const th = (rand() - 0.5) * 2.4, s = 0.7 + rand() * 0.9, p = surf(st, s, th);
        const n = V(Math.sin(th) * 0.5, -0.5, 0.6).normalize();
        body.push({ s, p, q: basisQuat(V(Math.sin(th) * 0.15, -0.55, -0.8), n, new THREE.Quaternion()), l: 0.036, w: 0.018, c: fionaColor(0.8, 1, rand()), ph: rand() * 6 });
      }
    },
  });
  return { group: b.group, update: (t, dt, state = {}) => b.update(t, dt, { spread: state.spread, look: state.look }) };
}

/* ---------- Agapornis ---------- */
const LOVE_ST = FIONA_ST.map(([zb, yb, zf, yf, w], i) => [zb, yb, zf, yf, w * (i > 5 ? 1.2 : 1.12)]);
const LOVE = [ // cuerpo, cuerpo claro, cara, cara2, obispillo, vuelo
  // personata azul: máscara oscura y collar claro; Zipi y Zape son de talla grande
  { name: 'Zipi', body: '#1f55b8', light: '#3f7fd8', face: '#e9eef2', crown: '#1b1d26', rump: '#1a3f96', tip: '#14265e', mask: true, size: 1.2 },
  { name: 'Zape', body: '#3f9a44', light: '#7abb45', face: '#ffbc86', crown: '#ff8a40', rump: '#2277c0', tip: '#27466f', size: 1.2 },
  { name: 'Franki', body: '#62b7b2', light: '#9ad6cc', face: '#ffe0c8', crown: '#ffc4a0', rump: '#4a7fd0', tip: '#2f5585' },
  { name: 'Loli', body: '#7fb436', light: '#c2d24a', face: '#ffb866', crown: '#ff702c', rump: '#1b90c8', tip: '#275a7a' },
];
const loveColor = (v) => {
  const k = Object.fromEntries(Object.entries(v).filter(([, h]) => typeof h === 'string' && h[0] === '#').map(([n, h]) => [n, C(h)]));
  return (s, front, r) => {
    if (v.mask && s + r * 0.3 > 7.1) return k.crown.clone().offsetHSL(0, 0, r * 0.03);
    let c, gain = 1; // ganancia HDR tras offsetHSL (que no admite valores >1)
    if (s + r * 0.3 > 9.1 || (s > 8 && front > 0.5)) { c = k.crown; gain = 1.25; }
    else if (s + r * 0.3 > 5.95 && front > 0.05 - Math.max(0, s - 6.5) * 0.25) { c = k.face; gain = 1.5; }
    else if (s < 3.2 + r * 0.5 && front < -0.3) c = k.rump;
    else c = front > 0.1 ? k.light : k.body;
    return c.clone().offsetHSL((r - 0.5) * 0.02, 0, (r - 0.5) * 0.06).multiplyScalar(gain);
  };
};
const BEAK_LOVE = [
  {
    color: '#f0dfc0', tip: '#d9b79a',
    st: [
      [0.042, 0.218, 0.042, 0.256, 0.019],
      [0.058, 0.219, 0.064, 0.254, 0.017],
      [0.068, 0.218, 0.079, 0.243, 0.013],
      [0.071, 0.211, 0.083, 0.227, 0.0085],
      [0.069, 0.201, 0.074, 0.206, 0.0036],
      [0.068, 0.198, 0.069, 0.199, 0.0005],
    ],
  },
  { ...BEAK_FIONA[1], color: '#e2cba6' },
];

export function createLovebirds() {
  const group = new THREE.Group();
  const SCALE = 0.5;
  const birds = LOVE.map((v, i) => {
    const color = loveColor(v);
    const b = buildBird({
      seed: 911 + i * 577, stations: LOVE_ST, rings: 24, segs: 20, color, featherLen: 0.045,
      eyeS: 8.1, eyeTh: 1.15, eyeR: 0.0085, ring: '#fbf7ee', iris: '#2a1710', lid: '#e8d8cc',
      beak: BEAK_LOVE, mouthY: 0.228,
      covert: (r, k) => C(k > 0.7 ? v.light : v.body).offsetHSL(0, 0, (k - 0.5) * 0.06 - 0.02),
      flight0: v.body, flight1: v.tip, wingLen: 0.118, tailLen: 0.062, tailY: 0.062, tailZ: -0.066,
      leg: '#b7a09c',
    });
    const perch = i < 2 ? 0 : 1, side = i % 2 ? 1 : -1;
    const holder = new THREE.Group();
    holder.name = v.name;
    holder.scale.set(1.06, 1, 1.06).multiplyScalar(v.size ? SCALE * v.size : SCALE);
    holder.add(b.group);
    group.add(holder);
    const rand = rng(77 + i * 131);
    return {
      b, holder, rand, side, perch, y: perch ? 0.1 : -0.2, x: side * 0.12, from: side * 0.12, to: side * 0.12,
      hop: 1, yaw: -side * 0.3, yawGoal: -side * 0.3, mode: 'idle', until: rand() * 1.5, head: V(), lean: 0, spread: 0,
    };
  });
  const HOP = 0.32;

  function update(t, dt, state = {}) {
    dt = clamp(dt || 0.016, 0, 0.05);
    const ex = clamp(state.excite ?? 0, 0, 1);
    for (const l of birds) {
      const mate = birds.find((m) => m !== l && m.perch === l.perch);
      if (t >= l.until) {
        const r = l.rand();
        l.until = t + (0.8 + l.rand() * 2.6) * (1 - 0.65 * ex);
        l.mode = r < 0.28 ? 'preen' : r < 0.55 + ex * 0.3 ? 'hop' : r < 0.75 ? 'turn' : r < 0.88 ? 'cuddle' : 'idle';
        const min = l.perch ? 0.066 : 0.084, inward = -l.side; // hacia la pareja
        if (l.mode === 'hop' || l.mode === 'cuddle') {
          const gap = l.mode === 'cuddle' ? min : 0.09 + l.rand() * 0.15;
          l.from = l.x;
          // cada ave se queda en su lado de la percha, así nunca se cruzan
          l.to = l.side * clamp(l.side * (mate.to + l.side * gap), 0.04, 0.15);
          if (l.side * (l.to - mate.to) < min) l.to = mate.to + l.side * min;
          l.hop = 0;
          l.yawGoal = inward * (0.35 + l.rand() * 0.8);
        } else if (l.mode === 'turn') l.yawGoal = l.rand() < 0.65 ? inward * (0.7 + l.rand() * 0.6) : (l.rand() - 0.5) * 1.4;
      }
      let y = 0;
      if (l.hop < 1) {
        l.hop = Math.min(1, l.hop + dt / HOP);
        l.x = lerp(l.from, l.to, smooth(0, 1, l.hop));
        y = Math.sin(l.hop * Math.PI) * 0.022;
      }
      l.yaw += (l.yawGoal - l.yaw) * (1 - Math.exp(-dt * 7));
      const close = Math.abs(l.x - mate.x) < 0.08;
      l.lean += ((close && l.mode !== 'hop' ? 0.13 * l.side : 0) - l.lean) * (1 - Math.exp(-dt * 4));
      let head;
      if (l.mode === 'preen') head = l.head.set(0.5 + Math.sin(t * 17) * 0.09, -l.side * 1.45 + Math.sin(t * 11) * 0.12, l.side * 0.25);
      else if (l.mode === 'cuddle' && l.hop >= 1) head = l.head.set(0.15 + Math.sin(t * 13) * 0.07, -l.side * 0.9 - l.yaw * 0.3, l.side * 0.3);
      const flutter = l.hop < 1 ? 0.35 + 0.4 * ex : ex * Math.max(0, Math.sin(t * 2.3 + l.x * 40 + l.side)) ** 2;
      l.holder.position.set(l.x, l.y + y, 0);
      l.holder.rotation.set(l.mode === 'preen' ? 0.1 : 0, l.yaw, l.lean, 'ZYX');
      l.b.update(t + l.side * 0.37, dt, { spread: flutter, flap: flutter > 0.05 ? 1 : 0, head });
    }
  }
  update(0, 0.016, {});
  return { group, update };
}

/* ---------- Guppies ---------- */
function guppyGeometry() {
  // cuerpo: eje z, cabeza +z, unidades = metros
  const st = [ // [z, centroY, semialto, semiancho]
    [-0.012, 0, 0.0028, 0.0012], [-0.006, 0, 0.0036, 0.0019], [0.002, -0.0004, 0.0064, 0.0038],
    [0.01, -0.001, 0.0078, 0.0048], [0.018, -0.0002, 0.006, 0.0042], [0.0235, 0.0008, 0.0034, 0.0026], [0.027, 0.0012, 0.0006, 0.0005],
  ];
  const pos = [], uv = [], idx = [], SEG = 12, R = 18;
  for (let i = 0; i <= R; i++) {
    const [z, cy, h, w] = station(st, (i / R) * (st.length - 1));
    for (let j = 0; j <= SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      pos.push(Math.sin(a) * w, cy + Math.cos(a) * h, z);
      uv.push(i / R, Math.cos(a) * 0.5 + 0.5);
      if (i < R && j < SEG) {
        const p = i * (SEG + 1) + j, q = p + SEG + 1;
        idx.push(p, q + 1, q, p, p + 1, q + 1);
      }
    }
  }
  const make = (p, u, ix) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  };
  const eyes = [-1, 1].map((s) => {
    const g = new THREE.SphereGeometry(0.0019, 10, 8).translate(s * 0.0027, 0.0016, 0.0195);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, 2, s * (g.attributes.position.getX(i) - s * 0.0027) / 0.0019); // uv.x=2 marca ojo, uv.y = cuánto mira hacia fuera
    return g;
  });
  const body = mergeGeometries([make(pos, uv, idx), ...eyes]);

  const fins = [];
  const sheet = (nu, nv, f) => {
    const p = [], u = [], ix = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const a = i / nu, b = j / nv;
      p.push(...f(a, b));
      u.push(a, b);
      if (i < nu && j < nv) {
        const k = i * (nv + 1) + j, m = k + nv + 1;
        ix.push(k, m, k + 1, k + 1, m, m + 1);
      }
    }
    fins.push(make(p, u, ix));
  };
  // velo caudal en abanico
  sheet(14, 16, (a, b) => {
    const v = b * 2 - 1, ang = v * (0.45 + 0.5 * a), len = 0.033 * (1 - 0.12 * v * v + 0.03 * Math.sin(b * 38));
    return [Math.sin(v * 9) * 0.0012 * a, Math.sin(ang) * len * a + v * 0.0028 - 0.002 * a * a, -0.01 - Math.cos(ang * 0.7) * len * a];
  });
  sheet(8, 4, (a, b) => [0, 0.0055 + Math.sin(a * 2.4) * 0.006 * b - 0.002 * a * b, 0.008 - 0.012 * a - 0.012 * b * a]); // dorsal
  sheet(5, 3, (a, b) => [0, -0.0055 - 0.006 * a * b, 0.004 - 0.004 * a - 0.008 * a * b]); // anal
  for (const s of [-1, 1]) sheet(3, 3, (a, b) => [s * (0.0042 + 0.005 * a), -0.002 + (b - 0.5) * 0.006 * a, 0.012 - 0.007 * a]);
  return [body, mergeGeometries(fins)];
}

// Los guppies de verdad: dos machos, tres hembras y sus crías.
// cuerpo, lomo, cola, borde, tipo (2 bicolor, 3 hembra translúcida, 4 cola de llama), escala
const GUPPY = [
  ['#8d9298', '#5d636b', '#0a5cff', '#1fb8ff', 2, 1.12],
  ['#ff8a2a', '#c25a18', '#ff1c08', '#ffd21a', 4, 1.12],
  ['#c3c9cc', '#8f979c', '#c9d0d2', '#dfe6e8', 3, 1.4],
  ['#b9bfc0', '#868c8f', '#c2c8ca', '#d8dee0', 3, 1.3],
  ['#cbcfcd', '#989e9c', '#d0d6d4', '#e4eae8', 3, 1.35],
];
const CRIAS = [
  ['#c9cfd0', '#969da0', '#d0d6d8', '#e2e8ea', 3],
  ['#bfc6ca', '#858d94', '#8fc4ee', '#b8e2ff', 3],
  ['#d6cbbd', '#a2968a', '#f0b98a', '#ffd9a8', 3],
];

export function createGuppies(n = 14) {
  const group = new THREE.Group(), rand = rng(4242);
  const [bodyGeo, finGeo] = guppyGeometry();
  const cols = ['aBody', 'aBack', 'aTail', 'aEdge'].map(() => new Float32Array(n * 3));
  const spot = new Float32Array(n), phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const g = GUPPY[i] || CRIAS[i % CRIAS.length];
    cols.forEach((a, k) => C(g[k]).toArray(a, i * 3));
    spot[i] = g[4];
    phase[i] = rand() * 6.28;
  }
  const phaseAttr = new THREE.InstancedBufferAttribute(phase, 1).setUsage(THREE.DynamicDrawUsage);
  for (const g of [bodyGeo, finGeo]) {
    ['aBody', 'aBack', 'aTail', 'aEdge'].forEach((name, k) => g.setAttribute(name, new THREE.InstancedBufferAttribute(cols[k], 3)));
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 1));
    g.setAttribute('aPhase', phaseAttr);
  }
  const material = (fin) => {
    const m = new THREE.MeshPhysicalMaterial({
      roughness: 0.32, metalness: 0.1, iridescence: 0.5, iridescenceIOR: 1.35, side: fin ? THREE.DoubleSide : THREE.FrontSide,
      transparent: true, depthWrite: !fin,
    });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = `attribute vec3 aBody,aBack,aTail,aEdge; attribute float aSpot,aPhase;
        varying vec3 vBody,vBack,vTail,vEdge,vP; varying vec2 vU; varying float vSpot;\n` +
        sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          vBody=aBody; vBack=aBack; vTail=aTail; vEdge=aEdge; vSpot=aSpot; vU=uv; vP=position;
          ${fin ? 'if(aSpot>2.5&&aSpot<3.5){transformed.y*=mix(1.,.52,smoothstep(0.,-.012,position.z));transformed.z=position.z<-.01?-.01+(position.z+.01)*.5:position.z;}' : 'if(aSpot>2.5&&aSpot<3.5&&uv.x<=1.)transformed.y*=1.+.22*smoothstep(.2,.45,uv.x)*step(position.y,0.);'}
          float back = clamp((0.016 - position.z) / 0.05, 0.0, 1.2);
          transformed.x += sin(aPhase + position.z * 135.0) * back * back * 0.0095;
          ${fin ? 'transformed.y += sin(aPhase * 0.7 + position.y * 300.0) * back * back * 0.0018;' : ''}`);
      sh.fragmentShader = `varying vec3 vBody,vBack,vTail,vEdge,vP; varying vec2 vU; varying float vSpot;\n` +
        sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float blot = sin(vP.z*820.0 + sin(vP.y*610.0)*2.0) * sin(vP.y*760.0 + sin(vP.z*530.0)*2.0);
          ${fin ? `
          float ray = 0.82 + 0.18 * sin(vU.y * 150.0);
          float lado = abs(vU.y*2.0-1.0), llama = step(3.5, vSpot);
          float borde = mix(smoothstep(0.45, 0.95, vU.x), smoothstep(0.42, 0.8, max(lado, vU.x*0.92 + 0.07*sin(vU.y*26.0))), llama);
          diffuseColor.rgb = mix(vTail, vEdge, borde) * ray;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015,0.008,0.004), step(0.5, vSpot) * step(vSpot, 1.5) * step(0.3, blot));
          diffuseColor.a = mix(0.96, 0.72, vU.x) * (vSpot>2.5&&vSpot<3.5 ? 0.42 : 1.0);
          ` : `
          diffuseColor.rgb = mix(vBody, vBack, smoothstep(0.55, 0.95, vU.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75,0.72,0.66), smoothstep(0.35, 0.02, vU.y) * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vTail, vSpot>1.5&&vSpot<2.5 ? smoothstep(0.58, 0.44, vU.x) : smoothstep(0.55, 0.15, vU.x));
          diffuseColor.a = vSpot>2.5&&vSpot<3.5&&vU.x<1.5 ? 0.6 : 1.0;
          diffuseColor.rgb *= 0.9 + 0.1 * sin(vU.x*130.0) * sin(vU.y*60.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015,0.008,0.004), step(0.5, vSpot) * step(vSpot, 1.5) * step(0.4, blot) * step(vU.x, 0.6));
          if (vU.x > 1.5) diffuseColor.rgb = mix(vec3(0.75,0.6,0.25), vec3(0.006), smoothstep(0.66, 0.74, vU.y));
          `}`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb * 0.14;`);
    };
    m.customProgramCacheKey = () => 'guppy' + fin;
    return m;
  };
  const body = instanced(bodyGeo, material(false), n, group), fins = instanced(finGeo, material(true), n, group);
  fins.castShadow = false;
  body.renderOrder = fins.renderOrder = 3; // después del fondo de agua (1-2) y antes de las burbujas (4)

  const HALF = V(0.575, 0.25, 0.18), LIM = V(HALF.x - 0.045, HALF.y - 0.025, HALF.z - 0.04);
  const fish = Array.from({ length: n }, (_, i) => {
    const p = V((rand() - 0.5) * 0.8, (rand() - 0.5) * 0.32, (rand() - 0.5) * 0.22);
    const v = V(rand() < 0.5 ? -1 : 1, (rand() - 0.5) * 0.2, (rand() - 0.5) * 0.6).setLength(0.05);
    return { p, v, q: new THREE.Quaternion().setFromUnitVectors(ZAXIS, v.clone().normalize()), s: GUPPY[i] ? GUPPY[i][5] : 0.24 + rand() * 0.2, k: rand() * 100, i };
  });
  const acc = V(), tmp = V(), school = V(), fwd = V(), euler = new THREE.Euler(0, 0, 0, 'YXZ');

  function update(t, dt, state = {}) {
    dt = clamp(dt || 0.016, 0, 0.05);
    school.set(Math.sin(t * 0.17) * 0.34, Math.sin(t * 0.23 + 2) * 0.1, Math.sin(t * 0.31) * 0.07);
    for (const f of fish) {
      acc.set(Math.sin(t * 0.9 + f.k), Math.sin(t * 0.7 + f.k * 2) * 0.45, Math.sin(t * 1.1 + f.k * 3)).multiplyScalar(0.06);
      acc.addScaledVector(tmp.copy(school).sub(f.p), 0.1);
      for (const g of fish) {
        if (g === f || (f.i < 5 && g.i >= 5)) continue; // los adultos no se apartan de las crías
        const d = f.p.distanceTo(g.p);
        if (d < 0.085) acc.addScaledVector(tmp.copy(f.p).sub(g.p), (0.085 - d) * 30 / (d + 0.01) * 0.2);
        else if (d < 0.22) acc.addScaledVector(tmp.copy(g.v).sub(f.v), 0.12);
      }
      if (state.attract) { // curiosidad: cada uno orbita a su distancia
        tmp.copy(state.attract).clamp(S.copy(LIM).negate(), LIM);
        const o = f.i < 5 ? 1 : 3;
        tmp.x += Math.sin(f.i * 1.26 + t * 0.35) * 0.1 * o;
        tmp.y += Math.cos(f.i * 1.26 + t * 0.35) * 0.06 * o;
        acc.addScaledVector(tmp.sub(f.p), f.i < 5 ? 1.3 : 0.5);
      }
      for (const a of ['x', 'y', 'z']) { // cristales
        const margin = a === 'x' ? 0.14 : 0.08, over = Math.abs(f.p[a] + f.v[a] * 0.8) - (LIM[a] - margin);
        if (over > 0) acc[a] -= Math.sign(f.p[a]) * over * 3.5;
      }
      f.v.addScaledVector(acc, dt);
      f.v.y *= Math.exp(-dt * 0.8);
      const sp = f.v.length(), max = state.attract ? 0.14 : 0.095;
      f.v.setLength(clamp(sp, 0.028, max));
      f.p.addScaledVector(f.v, dt).clamp(S.copy(LIM).negate(), LIM);
      fwd.copy(f.v).normalize();
      euler.set(clamp(-Math.asin(fwd.y), -0.5, 0.5), Math.atan2(fwd.x, fwd.z), 0);
      f.q.slerp(Q.setFromEuler(euler), 1 - Math.exp(-dt * 6));
      phase[f.i] += dt * (6 + sp * 130);
      M4.compose(f.p, f.q, S.setScalar(f.s));
      body.setMatrixAt(f.i, M4);
      fins.setMatrixAt(f.i, M4);
    }
    body.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = phaseAttr.needsUpdate = true;
  }
  update(0, 0.016, {});
  return { group, update };
}
