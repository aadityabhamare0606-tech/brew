/**
 * hero3d.jsx — Brownombre "The Heirloom Reveal" · clean studio edition
 *
 * Quiet, premium, light. One walnut keepsake box in warm studio light.
 *
 *   0 – 16   The box rests. The lid breathes open a hair — a quiet invitation to scroll.
 *   16 – 42  Slow dolly in. The lid opens on a soft spring; warm light fills the linen.
 *   40 – 62  Three product prints rise out of the box and lock in a calm row.
 *   62 – 84  Hold. Nothing moves but the light.
 *   84 – 100 The same prints leave the 3D scene (script.js takes over, using the live
 *            screen position of each card) and glide down into the shop grid.
 *
 * Light weight on purpose: native MSAA, no post-processing, no reflections, procedural
 * wood + studio light (no downloads), and rendering stops once the hero scrolls away.
 *
 * Contract with script.js:
 *   state = { intro, story, yaw, pitch, handoff[], cardScreen[], cardImages[], cardCount, reducedMotion }
 *   mountHeroScene(container, state) → unmount()
 */

import React, { Component, Suspense, useEffect, useMemo, useRef, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const { clamp, lerp, damp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;
const MAX_CARDS = 4;

// ─────────────────────────────────────────────────────────────────────────────
// PROCEDURAL TEXTURES
// ─────────────────────────────────────────────────────────────────────────────

function makeValueNoise(seed) {
  const N = 256, g = new Float32Array(N * N);
  let s = seed >>> 0;
  for (let i = 0; i < g.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; g[i] = s / 4294967296; }
  const at = (x, y) => g[((y & 255) << 8) | (x & 255)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/* Walnut: warped growth rings, long fibres, pores, a soft ombré. One height field
   drives colour, roughness and bump. Calm contrast — the wood should whisper. */
function buildWoodTextures(mobile) {
  const W = mobile ? 1024 : 1280, H = W >> 1;
  const n1 = makeValueNoise(41), n2 = makeValueNoise(977), n3 = makeValueNoise(5003);
  const fbm = (x, y) => .5 * n1(x, y) + .25 * n1(x * 2.03 + 11, y * 2.03 + 7) + .125 * n1(x * 4.1 + 3, y * 4.1 + 19) + .0625 * n1(x * 8.3 + 5, y * 8.3 + 2);

  const mk = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
  const cc = mk(), cr = mk(), cb = mk();
  const ic = cc.getContext("2d").createImageData(W, H);
  const ir = cr.getContext("2d").createImageData(W, H);
  const ib = cb.getContext("2d").createImageData(W, H);

  const stops = [[0, 20, 12, 8], [.3, 46, 28, 19], [.6, 78, 49, 34], [.85, 110, 73, 53], [1, 140, 98, 74]];
  const ramp = t => {
    t = clamp(t, 0, 1);
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const a = stops[i - 1], b = stops[i], k = (t - a[0]) / (b[0] - a[0]);
        return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
      }
    }
    return [172, 122, 90];
  };

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const r = v * 8 + 2.1 * fbm(u * 1.6 + 3.1, v * 2.2) + .3 * fbm(u * 6, v * 8);
      const ring = Math.pow(.5 + .5 * Math.sin(r * TAU), 1.5);
      const r2 = v * 27 + 3 * fbm(u * 2 + 9, v * 3) + .5 * fbm(u * 9, v * 14);
      const ring2 = .5 + .5 * Math.sin(r2 * TAU);
      const fibre = n2(u * 6, v * 300);
      const fibre2 = n2(u * 15, v * 600);
      const pore = n3(u * 110, v * 840) > .89 ? 1 : 0;
      let val = .5 + .12 * ring + .08 * ring2 + .15 * (fibre - .5) + .07 * (fibre2 - .5) - .16 * pore;
      val *= lerp(1.08, .86, u);
      const [R, G, B] = ramp(val);
      const i = (y * W + x) * 4;
      ic.data[i] = R; ic.data[i + 1] = G; ic.data[i + 2] = B; ic.data[i + 3] = 255;
      const rough = clamp(165 + (fibre - .5) * 60 + pore * 50 - ring * 24, 80, 240);
      ir.data[i] = rough; ir.data[i + 1] = rough; ir.data[i + 2] = rough; ir.data[i + 3] = 255;
      const hgt = clamp(val * 255 - pore * 36, 0, 255);
      ib.data[i] = hgt; ib.data[i + 1] = hgt; ib.data[i + 2] = hgt; ib.data[i + 3] = 255;
    }
  }
  cc.getContext("2d").putImageData(ic, 0, 0);
  cr.getContext("2d").putImageData(ir, 0, 0);
  cb.getContext("2d").putImageData(ib, 0, 0);

  const color = new THREE.CanvasTexture(cc); color.colorSpace = THREE.SRGBColorSpace;
  const roughness = new THREE.CanvasTexture(cr);
  const bump = new THREE.CanvasTexture(cb);
  [color, roughness, bump].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; });
  return { color, roughness, bump };
}

/* wordmark pressed into the lid: dark ink with a hairline highlight below */
function buildBrandTexture() {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 256;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => {
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, 1024, 256);
    ctx.font = "500 132px 'Cormorant Garamond',Georgia,serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.letterSpacing = "6px";
    ctx.fillStyle = "rgba(255,226,196,.28)"; ctx.fillText("brownombre", 512, 132);
    ctx.fillStyle = "rgba(18,8,3,.9)"; ctx.fillText("brownombre", 512, 128);
    t.needsUpdate = true;
  };
  draw();
  return { texture: t, redraw: draw };
}

function buildShadowBlob() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 512;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(256, 256, 8, 256, 256, 256);
  g.addColorStop(0, "rgba(0,0,0,.9)"); g.addColorStop(.35, "rgba(0,0,0,.45)");
  g.addColorStop(.7, "rgba(0,0,0,.1)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(cv);
}

function buildGlowTexture() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,226,170,.95)"); g.addColorStop(.4, "rgba(255,200,130,.4)"); g.addColorStop(1, "rgba(255,180,100,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* a photographer's studio, built from emissive softboxes — gives the walnut, linen and cards crisp, believable reflections */
function buildStudioEnv() {
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(new THREE.BoxGeometry(34, 18, 34), new THREE.MeshBasicMaterial({ color: new THREE.Color("#b89f88"), side: THREE.BackSide })));
  const panel = (w, h, pos, power, col = "#fff3e3") => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); sc.add(m);
  };
  panel(10, 7, [-9, 7.5, 8], 14);            /* key softbox  */
  panel(2.6, 11, [10, 4.5, 3.5], 10, "#ffe6cf");   /* strip light  */
  panel(14, 6, [0, 10, -2], 7);              /* overhead     */
  panel(9, 5, [4, 3, -11], 6, "#ffe9d6");    /* rim from behind */
  panel(16, 3, [0, -7.5, 7], 2.2, "#e8c9a9");/* warm floor bounce */
  return sc;
}

function RBox({ args, radius, smooth = 3, ...p }) {
  const geo = useMemo(() => new RoundedBoxGeometry(args[0], args[1], args[2], smooth, radius),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [args[0], args[1], args[2], radius, smooth]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} {...p} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// THE BOX
// ─────────────────────────────────────────────────────────────────────────────

const BODY_H = .94;   /* top of the walls */

function Box({ brand, rig, mats, glowTex }) {
  const lid = useRef();
  const glow = useRef();
  const light = useRef();
  const spring = useRef({ a: 0, v: 0 });
  const { wood, lidWood, linen, brass } = mats;

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30);
    const sp = spring.current;
    const target = -1.86 * rig.openTarget - rig.idle * (.05 + .025 * Math.sin(rig.time * 1.5));
    sp.v += ((target - sp.a) * 46 - sp.v * 8.2) * dt;   /* soft spring, a hint of overshoot */
    sp.a += sp.v * dt;
    if (lid.current) lid.current.rotation.x = sp.a;
    if (light.current) light.current.intensity = 5.5 * rig.lightFx;
    if (glow.current) glow.current.material.opacity = rig.lightFx * .55;
    linen.emissiveIntensity = rig.lightFx * .5;
  });

  return (
    <group>
      {/* body */}
      <RBox args={[3.3, .14, 2.2]} radius={.05} position={[0, .07, 0]} castShadow receiveShadow material={wood} />
      <RBox args={[3.3, .8, .16]} radius={.04} position={[0, .54, 1.02]} castShadow receiveShadow material={wood} />
      <RBox args={[3.3, .8, .16]} radius={.04} position={[0, .54, -1.02]} castShadow receiveShadow material={wood} />
      <RBox args={[.16, .8, 1.88]} radius={.04} position={[-1.57, .54, 0]} castShadow receiveShadow material={wood} />
      <RBox args={[.16, .8, 1.88]} radius={.04} position={[1.57, .54, 0]} castShadow receiveShadow material={wood} />

      {/* linen lining */}
      <mesh position={[0, .152, 0]} rotation={[-Math.PI / 2, 0, 0]} material={linen}><planeGeometry args={[2.98, 1.88]} /></mesh>
      <mesh position={[0, .55, .93]} rotation={[0, Math.PI, 0]} material={linen}><planeGeometry args={[2.96, .78]} /></mesh>
      <mesh position={[0, .55, -.93]} material={linen}><planeGeometry args={[2.96, .78]} /></mesh>
      <mesh position={[-1.48, .55, 0]} rotation={[0, Math.PI / 2, 0]} material={linen}><planeGeometry args={[1.86, .78]} /></mesh>
      <mesh position={[1.48, .55, 0]} rotation={[0, -Math.PI / 2, 0]} material={linen}><planeGeometry args={[1.86, .78]} /></mesh>

      {/* soft light pooled inside */}
      <mesh ref={glow} position={[0, .19, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[2.9, 1.8]} />
        <meshBasicMaterial map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0, .85, .1]} intensity={0} distance={7} decay={2} color="#ffd9aa" />

      {/* hardware: two barrel hinges and a small clasp, dark satin brass */}
      {[-.95, .95].map(x => (
        <mesh key={x} position={[x, BODY_H + .005, -1.12]} rotation={[0, 0, Math.PI / 2]} castShadow material={brass}>
          <cylinderGeometry args={[.036, .036, .34, 20]} />
        </mesh>
      ))}
      <RBox args={[.15, .21, .035]} radius={.014} smooth={2} position={[0, .8, 1.115]} castShadow material={brass} />

      {/* lid, hinged on the back top edge */}
      <group ref={lid} position={[0, BODY_H + .005, -1.1]}>
        <RBox args={[3.3, .2, 2.2]} radius={.06} smooth={4} position={[0, .1, 1.1]} castShadow receiveShadow material={lidWood} />
        <mesh position={[0, .2015, 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.1, .525]} />
          <meshStandardMaterial map={brand} transparent roughness={.7} metalness={0} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
        <RBox args={[.15, .1, .035]} radius={.014} smooth={2} position={[0, .06, 2.215]} castShadow material={brass} />
      </group>
    </group>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PRINTS — the three product photos: rise, lock, hand off to the shop grid
// ─────────────────────────────────────────────────────────────────────────────

const CARD_W = 1.08, CARD_H = 1.35, CARD_T = .026;
const SAT = [
  { x: -2.05, y: 2.0, z: -.45, ry: .45, rz: .1, sc: .8, ph: 0, dir: 1 },
  { x: 2.2, y: 2.75, z: -1.0, ry: -.5, rz: -.12, sc: .7, ph: 2.1, dir: -1 },
  { x: -1.2, y: 3.45, z: -1.8, ry: .28, rz: .16, sc: .58, ph: 4.2, dir: 1 }
];

function Cards({ state, rig, photos }) {
  const { camera, size } = useThree();
  const groups = useRef([]);
  const pv = useMemo(() => new THREE.Vector3(), []);
  const geo = useMemo(() => new RoundedBoxGeometry(CARD_W, CARD_H, CARD_T, 2, .012), []);
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f6ede1", roughness: .85 }), []);
  const photoMats = useMemo(() => photos.map(t => new THREE.MeshStandardMaterial({
    map: t, emissiveMap: t, emissive: new THREE.Color("#ffffff"), emissiveIntensity: .22, roughness: .7
  })), [photos]);
  const sheen = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 512; c.height = 64;
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.38, "rgba(255,255,255,0)");
    g.addColorStop(.5, "rgba(255,250,240,.55)"); g.addColorStop(.62, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 512, 64);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(.5, 1);
    return { tex: t, mat: new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) };
  }, []);
  useEffect(() => () => { geo.dispose(); bodyMat.dispose(); photoMats.forEach(m => m.dispose()); sheen.tex.dispose(); sheen.mat.dispose(); }, [geo, bodyMat, photoMats, sheen]);

  useFrame(() => {
    const s = rig.story;
    const rm = state.reducedMotion;
    const n = MAX_CARDS;
    const t = rig.time;

    groups.current.forEach((g, i) => {
      if (!g) return;
      const handoff = state.handoff[i] || 0;
      if (i >= n) { g.visible = false; return; }
      if (i > 0) {
        /* satellite prints: rise with the hero card, drift in a loose floating orbit, return into the box as the lid closes */
        const c = SAT[i - 1];
        const ps = rm ? 1 : smoothstep(s, .35 + i * .03, .6 + i * .03);
        const es = 1 - Math.pow(1 - ps, 3), es2 = ps * ps * (3 - 2 * ps);
        const ret = rm ? 0 : smoothstep(s, .86, .965);
        const ar = Math.sin(Math.min(1, ps * 1.15) * Math.PI);
        const ph = c.ph, tt = rig.time;
        let px = lerp(0, c.x, es) + Math.sin(tt * .55 + ph) * .14 * ps;
        let py = lerp(.62 + (rig.lift || 0), c.y, es) + ar * .45 + Math.sin(tt * .75 + ph * 1.3) * .12 * ps;
        let pz = lerp(-.2, c.z, es2) + ar * .6 + Math.cos(tt * .5 + ph) * .1 * ps;
        px = lerp(px, 0, ret); py = lerp(py, .7, ret); pz = lerp(pz, 0, ret);
        g.position.set(px, py, pz);
        g.rotation.set(
          -.08 + Math.sin(tt * .6 + ph) * .06 - ar * .2,
          c.ry + Math.sin(tt * .45 + ph) * .12 - (1 - es2) * TAU * c.dir + ret * 2.4 * c.dir,
          c.rz + Math.sin(tt * .8 + ph) * .04
        );
        g.scale.setScalar(Math.max(.001, c.sc * (1 - ret)));
        g.visible = ps > .002 && ret < .995;
        return;
      }
      let p = 1;
      if (!rm) p = smoothstep(s, .33, .62);
      const e = 1 - Math.pow(1 - p, 3);                            /* fast out, soft settle */
      const e2 = p * p * (3 - 2 * p);
      const calm = 1 - smoothstep(s, .66, .8);                     /* motion fades out before the hold */
      const lift = rig.lift || 0;

      /* from the linen → up through the open lid → a floating hold above the box, one full turn on the way */
      const arc = Math.sin(Math.min(1, p * 1.15) * Math.PI);
      const x = Math.sin(p * Math.PI * 2) * .22 * (1 - p);
      const y = lerp(.62 + lift, 2.42, e) + arc * .32 + Math.sin(t * .9) * .03 * calm * p;
      const z = lerp(-.25, .42, e2) + arc * .55;
      g.position.set(x, y, z);
      g.rotation.set(
        lerp(-.1, -.06, e) - arc * .22,
        -.2 - (1 - e2) * TAU * 1.0 + Math.sin(t * .7) * .04 * calm,
        lerp(.22, .03, e) + Math.sin(t * 1.1) * .012 * calm
      );

      sheen.tex.offset.x = .25 + Math.sin(g.rotation.y) * .55 + (1 - p) * .8;
      g.visible = handoff < .5 && p > .002;
      g.scale.setScalar(1);

      if (i === 0 && state.cardScreen && state.cardScreen[i]) {
        g.updateWorldMatrix(true, false);
        pv.setFromMatrixPosition(g.matrixWorld);
        const dist = camera.position.distanceTo(pv);
        pv.project(camera);
        const cs = state.cardScreen[i];
        const f = size.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        cs.x = (pv.x * .5 + .5) * size.width;
        cs.y = (-pv.y * .5 + .5) * size.height;
        cs.w = CARD_W * g.parent.scale.x * f / dist;
        cs.rx = g.rotation.x; cs.ry = g.rotation.y; cs.rz = g.rotation.z;
      }
    });
  });

  return (
    <>
      {photos.map((tex, i) => (
        <group key={i} ref={el => { groups.current[i] = el; }} visible={false}>
          <mesh geometry={geo} castShadow material={bodyMat} />
          <mesh position={[0, 0, CARD_T / 2 + .0005]}>
            <planeGeometry args={[CARD_W * .955, CARD_H * .956]} />
            <primitive object={photoMats[i]} attach="material" />
          </mesh>
          {i === 0 && (
            <mesh position={[0, 0, CARD_T / 2 + .0012]} material={sheen.mat}>
              <planeGeometry args={[CARD_W * .955, CARD_H * .956]} />
            </mesh>
          )}
          <mesh position={[0, 0, -CARD_T / 2 - .0005]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[CARD_W * .955, CARD_H * .956]} />
            <meshStandardMaterial color="#efe3d3" roughness={.9} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SATIN RIBBON — a live strip that drifts in a lazy S, spirals round the floating
// card as the lid opens, then lifts away
// ─────────────────────────────────────────────────────────────────────────────

const RIB_N = 160;
const _v = {
  p: Array.from({ length: RIB_N }, () => new THREE.Vector3()),
  T: new THREE.Vector3(), S0: new THREE.Vector3(), S1: new THREE.Vector3(), B: new THREE.Vector3(), N: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0), alt: new THREE.Vector3(1, 0, 0)
};

function Ribbon({ rig, mobile }) {
  const mesh = useRef();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RIB_N * 6), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(RIB_N * 6), 3));
    const idx = [];
    for (let i = 0; i < RIB_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    return g;
  }, []);
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: "#5a2e1c", roughness: .34, metalness: 0, sheen: 1, sheenColor: new THREE.Color("#e8c3a0"), sheenRoughness: .35,
    side: THREE.DoubleSide, envMapIntensity: 1
  }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  useFrame(() => {
    const s = rig.story, t = rig.time;
    const m = smoothstep(s, .12, .6);                       /* lazy S  →  spiral round the card */
    const out = smoothstep(s, .86, .975);                   /* lifts away after the hand-off   */
    const len = lerp(.62, 1, smoothstep(s, .05, .55)) * (.4 + .6 * (rig.film === undefined ? 1 : rig.film));
    const sc = mobile ? .7 : 1;
    const W = (mobile ? .21 : .26);
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
    for (let i = 0; i < RIB_N; i++) {
      const f = i / (RIB_N - 1), u = f * len;
      /* A: lazy S across the front */
      const ax = lerp(-2.7, 2.9, u) * sc;
      const ay = .5 + .95 * Math.sin(u * Math.PI * 1.25) + u * .55;
      const az = 1.9 - u * 1.3 + Math.sin(u * 6 + t * .8) * .25;
      /* B: spiral round the floating card */
      const a = u * TAU * 1.35 + .5 + t * .14;
      const r = lerp(2.0, .95, Math.min(1, u * 1.1)) * (mobile ? .8 : 1);
      const bx = r * Math.cos(a), bz = .4 + r * Math.sin(a) * .85, by = lerp(.6, 3.75, u);
      let x = lerp(ax, bx, m), y = lerp(ay, by, m), z = lerp(az, bz, m);
      y += Math.sin(u * 9 - t * 1.5) * .07 + out * out * 3.4 * f;
      x += Math.cos(u * 7 + t * 1.1) * .06 + out * f * 1.8;
      _v.p[i].set(x, y, z);
    }
    for (let i = 0; i < RIB_N; i++) {
      const f = i / (RIB_N - 1), u = f * len;
      const a = _v.p[Math.max(0, i - 1)], b = _v.p[Math.min(RIB_N - 1, i + 1)];
      _v.T.subVectors(b, a).normalize();
      _v.S0.crossVectors(_v.T, Math.abs(_v.T.y) > .96 ? _v.alt : _v.up).normalize();
      _v.S1.crossVectors(_v.T, _v.S0);
      const tw = Math.sin(u * 5 + t * .6) * 1.1 + u * 2.2;
      _v.B.copy(_v.S0).multiplyScalar(Math.cos(tw)).addScaledVector(_v.S1, Math.sin(tw));
      _v.N.crossVectors(_v.T, _v.B).normalize();
      const taper = smoothstep(f, 0, .07) * (1 - smoothstep(f, .9, 1)) * (1 - out);
      const hw = W * .5 * Math.max(.0001, taper);
      const o = i * 6, p = _v.p[i];
      pos[o] = p.x - _v.B.x * hw; pos[o + 1] = p.y - _v.B.y * hw; pos[o + 2] = p.z - _v.B.z * hw;
      pos[o + 3] = p.x + _v.B.x * hw; pos[o + 4] = p.y + _v.B.y * hw; pos[o + 5] = p.z + _v.B.z * hw;
      nor[o] = nor[o + 3] = _v.N.x; nor[o + 1] = nor[o + 4] = _v.N.y; nor[o + 2] = nor[o + 5] = _v.N.z;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    geo.computeBoundingSphere();
  });

  return <mesh ref={mesh} geometry={geo} material={mat} castShadow frustumCulled={false} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// DUST + BOKEH — tiny motes drifting up through the scene, a few big soft discs
// close to the lens for depth
// ─────────────────────────────────────────────────────────────────────────────

function softSprite() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const x = cv.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.45, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

function Dust({ rig, mobile }) {
  const sprite = useMemo(softSprite, []);
  const N1 = mobile ? 38 : 70, N2 = mobile ? 5 : 9;
  const mk = (n, zr, seed) => {
    let a = seed; const rnd = () => (a = (a * 1664525 + 1013904223) >>> 0) / 4294967296;
    return {
      pos: new Float32Array(n * 3),
      b: Array.from({ length: n }, () => ({ x: (rnd() - .5) * 8, y: rnd() * 5, z: zr[0] + rnd() * (zr[1] - zr[0]), v: .12 + rnd() * .22, ph: rnd() * 6.28 }))
    };
  };
  const small = useMemo(() => mk(N1, [-2.5, 2.2], 7), [N1]);
  const big = useMemo(() => mk(N2, [3, 5], 19), [N2]);
  const gS = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(small.pos, 3)); return g; }, [small]);
  const gB = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(big.pos, 3)); return g; }, [big]);
  const mS = useMemo(() => new THREE.PointsMaterial({ map: sprite, size: mobile ? .2 : .24, color: "#a8704a", transparent: true, opacity: 0, depthWrite: false }), [sprite, mobile]);
  const mB = useMemo(() => new THREE.PointsMaterial({ map: sprite, size: mobile ? 1.2 : 1.7, color: "#f0bf9b", transparent: true, opacity: 0, depthWrite: false }), [sprite, mobile]);
  useEffect(() => () => { sprite.dispose(); gS.dispose(); gB.dispose(); mS.dispose(); mB.dispose(); }, [sprite, gS, gB, mS, mB]);

  useFrame(() => {
    const t = rig.time, s = rig.story;
    const fill = (set, g, H) => {
      for (let i = 0; i < set.b.length; i++) {
        const o = set.b[i];
        const y = ((o.y + t * o.v) % H) - .3;
        set.pos[i * 3] = o.x + Math.sin(t * .35 + o.ph) * .35;
        set.pos[i * 3 + 1] = y;
        set.pos[i * 3 + 2] = o.z + Math.cos(t * .3 + o.ph) * .25;
      }
      g.attributes.position.needsUpdate = true;
    };
    fill(small, gS, 5.2); fill(big, gB, 6);
    const out = 1 - smoothstep(s, .9, 1), on = rig.intro;
    mS.opacity = (.35 + .4 * smoothstep(s, .12, .4)) * out * on * rig.film;
    mB.opacity = (.2 + .1 * smoothstep(s, .15, .5)) * out * on * rig.film;
  });

  return (
    <>
      <points geometry={gS} material={mS} frustumCulled={false} />
      <points geometry={gB} material={mB} frustumCulled={false} renderOrder={5} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CAMERA PATH — one slow move, then it holds perfectly still
// ─────────────────────────────────────────────────────────────────────────────

const CAM_POS = [[3.1, 2.15, 8.8], [2.0, 1.7, 7.5], [1.1, 3.4, 7.3], [0, 2.3, 9.6]];
const CAM_TGT = [[0, .55, 0], [0, .62, 0], [0, .95, 0], [0, 1.5, 0]];

// ─────────────────────────────────────────────────────────────────────────────
// SCENE
// ─────────────────────────────────────────────────────────────────────────────

function SceneContents({ state, rig, photos, onReady }) {
  const { camera, size, gl, scene } = useThree();
  const mobile = size.width <= 800;
  const boxGroup = useRef();
  const boxSpin = useRef();
  const blobMesh = useRef();

  const wood = useMemo(() => buildWoodTextures(mobile), [mobile]);
  const brandObj = useMemo(buildBrandTexture, []);
  const blob = useMemo(buildShadowBlob, []);
  const glowTex = useMemo(buildGlowTexture, []);
  const path = useMemo(() => ({
    pos: new THREE.CatmullRomCurve3(CAM_POS.map(p => new THREE.Vector3(...p)), false, "centripetal"),
    tgt: new THREE.CatmullRomCurve3(CAM_TGT.map(p => new THREE.Vector3(...p)), false, "centripetal")
  }), []);

  const mats = useMemo(() => {
    const wood_ = new THREE.MeshPhysicalMaterial({
      map: wood.color, roughnessMap: wood.roughness, bumpMap: wood.bump, bumpScale: 1.1,
      roughness: 1, metalness: 0, clearcoat: .14, clearcoatRoughness: .55, envMapIntensity: .55
    });
    const lidWood = wood_.clone();
    return {
      wood: wood_, lidWood,
      linen: new THREE.MeshStandardMaterial({ color: "#bda57f", roughness: 1, emissive: new THREE.Color("#ffc98a"), emissiveIntensity: 0 }),
      brass: new THREE.MeshStandardMaterial({ color: "#5d4730", metalness: .9, roughness: .42, envMapIntensity: .9 })
    };
  }, [wood]);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(buildStudioEnv(), .03).texture;
    scene.environment = env;
    scene.environmentIntensity = .9;
    pmrem.dispose();
    return () => { scene.environment = null; env.dispose(); };
  }, [gl, scene]);

  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => { if (live) brandObj.redraw(); });
    return () => { live = false; };
  }, [brandObj]);

  useEffect(() => () => {
    wood.color.dispose(); wood.roughness.dispose(); wood.bump.dispose();
    brandObj.texture.dispose(); blob.dispose(); glowTex.dispose();
    Object.values(mats).forEach(m => m.dispose && m.dispose());
  }, [wood, brandObj, blob, glowTex, mats]);

  useEffect(() => {
    let done = false;
    const go = () => { if (!done) { done = true; onReady(); } };
    const tm = setTimeout(go, 3000);
    (gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve()).catch(() => {}).then(() => { clearTimeout(tm); go(); });
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mouseLight = useRef();
  const cs = useRef({ yaw: 0, pitch: 0, mx: 0, my: 0 });
  const vTarget = useMemo(() => new THREE.Vector3(), []);
  const vPos = useMemo(() => new THREE.Vector3(), []);
  const vOff = useMemo(() => new THREE.Vector3(), []);
  const perf = useRef({ n: 0, sum: 0, low: false });

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const rm = state.reducedMotion;
    const intro = clamp(state.intro, 0, 1);

    /* adaptive quality: step the pixel ratio down once if the GPU struggles */
    const pf = perf.current;
    pf.n++; pf.sum += dtRaw;
    if (pf.n >= 90) {
      const avg = pf.sum / pf.n; pf.n = 0; pf.sum = 0;
      if (!pf.low && avg > 1 / 40 && gl.getPixelRatio() > 1) { pf.low = true; gl.setPixelRatio(1); }
    }

    rig.time += rm ? dt * .1 : dt;
    rig.story = rm ? .78 : damp(rig.story, clamp(state.story, 0, 1), 7, dt);
    const s = rig.story;

    const closing = 1 - smoothstep(s, .88, .985);              /* after the gift is handed off the lid closes again */
    rig.openTarget = rm ? 1 : smoothstep(s, .16, .42) * closing;
    rig.light = damp(rig.light, rm ? 1 : smoothstep(s, .2, .44) * closing, 4, dt);
    rig.lift = rm ? .2 : smoothstep(s, .12, .5) * .3 * closing;
    rig.idle = rm ? 0 : (1 - smoothstep(state.story, 0, .03)) * smoothstep(intro, .85, 1) * smoothstep(rig.film, .75, 1);
    rig.idleSm = damp(rig.idleSm, rig.idle, 5, dt);
    rig.lightFx = rig.light + rig.idleSm * (.1 + .05 * Math.sin(rig.time * 1.5));
    rig.intro = intro;
    const filmRaw = state.film === undefined ? 1 : clamp(state.film, 0, 1);
    rig.film = rm ? 1 : smoothstep(filmRaw, 0, 1);
    const kf = 1 - rig.film;

    const c = cs.current;
    c.mx = damp(c.mx, rig.mouse.x, 2.4, dt);
    c.my = damp(c.my, rig.mouse.y, 2.4, dt);
    c.yaw = damp(c.yaw, state.yaw, 4, dt);
    c.pitch = damp(c.pitch, state.pitch, 4, dt);

    const u = clamp(s / .75, 0, 1) * .999999;   /* path ends at s = .75, then holds still */
    path.pos.getPoint(u, vPos);
    path.tgt.getPoint(u, vTarget);
    if (mobile) {
      vOff.copy(vPos).sub(vTarget).multiplyScalar(1.75);
      vPos.copy(vTarget).add(vOff);
    }

    vOff.copy(vPos).sub(vTarget);
    const k = 1 - intro;
    vOff.multiplyScalar((1 + k * .6) * (1 + kf * 1.4));
    const hold = 1 - smoothstep(s, .66, .78);               /* parallax fades out during the hold */
    const yaw = c.yaw + c.mx * .05 * hold + k * .45 + kf * 1.05;
    const pitch = c.pitch + c.my * .025 * hold - k * .05 - kf * .5;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const rx = vOff.x * cy - vOff.z * sy, rz = vOff.x * sy + vOff.z * cy;
    vOff.x = rx; vOff.z = rz;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const ry = vOff.y * cp - vOff.z * sp, rz2 = vOff.y * sp + vOff.z * cp;
    vOff.y = ry; vOff.z = rz2;
    vPos.copy(vTarget).add(vOff);

    camera.position.lerp(vPos, 1 - Math.exp(-dt * 7));
    camera.lookAt(vTarget);

    if (camera.isPerspectiveCamera) {
      const fov0 = (mobile ? 36 : 33) + k * 8;
      /* dolly-zoom: the lens narrows as the camera pulls away, so the opening shot is flat and cinematic */
      const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov0) / 2) / (1 + kf * 1.4)));
      if (Math.abs(camera.fov - fov) > .01) camera.fov = fov;
      const W = size.width, H = size.height;
      /* place the subject in the right-hand 58% (desktop) or the upper-middle (phone) */
      if (mobile) camera.setViewOffset(W, H, 0, -H * .19, W, H);
      else camera.setViewOffset(W, H, -W * .16, 0, W, H);
      camera.updateProjectionMatrix();
    }

    if (boxGroup.current) {
      const sc = mobile ? .8 : .8;
      boxGroup.current.scale.setScalar(sc);
      boxGroup.current.position.y = 0;
    }
    if (mouseLight.current) {
      const ml = mouseLight.current;
      ml.position.set(c.mx * 5.5, 3.4 - c.my * 2.4, 4.6);
      ml.intensity = 20 * smoothstep(rig.film, .6, 1) * (1 - smoothstep(s, .86, .98));
    }
    if (boxSpin.current) {
      /* the box turns toward you while it opens, floats up a little, then turns away and sinks once the gift is gone */
      const out = rm ? 0 : smoothstep(s, .86, 1);
      const turn = rm ? 0 : smoothstep(s, 0, .5);
      const float_ = Math.sin(rig.time * .8) * .025 * (1 - out);
      boxSpin.current.position.set(0, rig.lift + float_ - out * 1.1, -out * 1.4);
      boxSpin.current.rotation.set(out * .18, lerp(-.7, .1, turn) + out * .75 + (1 - rig.film) * .6 + c.mx * .06 * hold, 0);
      boxSpin.current.scale.setScalar(1 - out * .22);
    }
    if (blobMesh.current) {
      const sh = 1 - rig.lift / .3 * .0;
      const k2 = rig.lift / .3;
      blobMesh.current.scale.setScalar(1 + k2 * .35);
      blobMesh.current.material.opacity = .5 * (1 - k2 * .4) * (1 - smoothstep(s, .88, 1));
    }
  }, -2);

  return (
    <>
      <directionalLight
        position={[-4.2, 7.5, 5.2]} intensity={2.4} color="#fff1e0" castShadow
        shadow-mapSize-width={1024} shadow-mapSize-height={1024}
        shadow-camera-near={1} shadow-camera-far={22}
        shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5}
        shadow-bias={-.0004} shadow-normalBias={.025} shadow-radius={5}
      />
      <directionalLight position={[5, 3, 3.5]} intensity={.5} color="#ffe3c8" />
      <pointLight ref={mouseLight} color="#ffe0bd" intensity={0} distance={18} decay={2} />
      <directionalLight position={[2, 4, -6]} intensity={.7} color="#fff6ec" />
      <hemisphereLight args={["#fff4e6", "#c9a68a", .42]} />

      {/* ground: real soft shadow + a baked contact blob */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[16, 16]} />
        <shadowMaterial opacity={.22} color="#3a2112" />
      </mesh>
      <mesh ref={blobMesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, .003, 0]} renderOrder={1}>
        <planeGeometry args={[6.4, 4.8]} />
        <meshBasicMaterial map={blob} color="#2a1509" transparent opacity={.5} depthWrite={false} />
      </mesh>

      <group ref={boxGroup}>
        <group ref={boxSpin}><Box brand={brandObj.texture} rig={rig} mats={mats} glowTex={glowTex} /></group>
        <Cards state={state} rig={rig} photos={photos} />
        <Ribbon rig={rig} mobile={mobile} />
        <Dust rig={rig} mobile={mobile} />
      </group>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ROOT
// ─────────────────────────────────────────────────────────────────────────────

function usePhotos(urls) {
  return useMemo(() => {
    const loader = new THREE.TextureLoader();
    return Array.from({ length: MAX_CARDS }, (_, i) => {
      const t = new THREE.Texture();
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      if (urls[i]) loader.load(urls[i], img => { t.image = img.image; t.needsUpdate = true; });
      return t;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function HeroScene({ state, container, onReady }) {
  const rig = useRef({
    time: 0, film: 1, story: 0, lift: 0, intro: 0, light: 0, lightFx: 0, openTarget: 0, idle: 0, idleSm: 0, mouse: { x: 0, y: 0 }
  }).current;
  const photos = usePhotos(state.cardImages || []);
  const [visible, setVisible] = useState(true);
  useEffect(() => () => photos.forEach(t => t.dispose()), [photos]);

  /* stop rendering the moment the hero scrolls away */
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "80px" });
    io.observe(container);
    return () => io.disconnect();
  }, [container]);

  /* drag, keys, pointer parallax */
  useEffect(() => {
    let activePtr = null, lastX = 0, lastY = 0, dragging = false;
    const onDown = e => { if (!e.target.closest("canvas") || e.button > 0) return; activePtr = e.pointerId; lastX = e.clientX; lastY = e.clientY; dragging = false; };
    const onMove = e => {
      if (e.pointerId !== activePtr) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
      if (e.pointerType === "touch" && !dragging && Math.abs(dx) < Math.abs(dy)) return;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      dragging = true; e.preventDefault();
      state.yaw = clamp(state.yaw + dx * .004, -.4, .4);
      state.pitch = clamp(state.pitch + dy * .0016, -.1, .1);
    };
    const onUp = e => { if (e.pointerId !== activePtr) return; activePtr = null; dragging = false; };
    const onWin = e => {
      if (e.pointerType === "touch") return;
      rig.mouse.x = (e.clientX / window.innerWidth - .5) * 2;
      rig.mouse.y = (e.clientY / window.innerHeight - .5) * 2;
    };
    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove, { passive: false });
    container.addEventListener("pointerup", onUp);
    container.addEventListener("pointercancel", onUp);
    window.addEventListener("pointermove", onWin, { passive: true });
    return () => {
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerup", onUp);
      container.removeEventListener("pointercancel", onUp);
      window.removeEventListener("pointermove", onWin);
    };
  }, [container, state, rig]);

  const handleReady = useCallback(() => onReady(), [onReady]);
  const mobile = typeof window !== "undefined" && window.innerWidth <= 800;

  return (
    <Canvas
      camera={{ position: [3.1, 2.15, 8.8], fov: 33, near: .1, far: 60 }}
      dpr={[1, mobile ? 1.5 : 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", stencil: false }}
      shadows="percentage"
      frameloop={visible ? "always" : "never"}
      tabIndex={0}
      role="img"
      aria-label="3D walnut keepsake box opening to reveal three printed photographs. Drag to rotate."
      onKeyDown={e => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        state.yaw = clamp(state.yaw + (e.key === "ArrowRight" ? .1 : -.1), -.4, .4);
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.02;
        gl.setClearColor(0x000000, 0);
      }}
    >
      <Suspense fallback={null}>
        <SceneContents state={state} rig={rig} photos={photos} onReady={handleReady} />
      </Suspense>
    </Canvas>
  );
}

class SceneErrorBoundary extends Component {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err) { this.props.onError(err); }
  render() { return this.state.hasError ? null : this.props.children; }
}

export function mountHeroScene(container, state) {
  const root = createRoot(container);
  const onReady = () => {
    container.classList.add("is-ready");
    container.parentElement?.classList.add("is-ready");
    container.dispatchEvent(new CustomEvent("hero-scene-ready"));
  };
  const onError = err => {
    container.classList.add("has-error");
    container.parentElement?.classList.add("has-error");
    container.dispatchEvent(new CustomEvent("hero-scene-error", { detail: err }));
  };
  root.render(
    <SceneErrorBoundary onError={onError}>
      <HeroScene state={state} container={container} onReady={onReady} />
    </SceneErrorBoundary>
  );
  return () => root.unmount();
}
