/* Opening film, 3D part:
   1. brown dots swirl in and spell "brownombre"
   2. the dots condense into chunky wooden blocks — every letter is a few bars (a tall stem + short bars)
   3. those blocks fly apart and stack into a wooden box with its lid ajar
   4. the blocks burst past the lens into the real scene                                                  */
import * as THREE from "three";

const smooth = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const backOut = (x) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };

/* letters as bars: [x, y, w, h] in grid units (baseline y = 0, x-height 4, ascender 6) */
const LETTERS = {
  b: { w: 4, r: [[0, 0, 1, 6], [1, 3, 2, 1], [1, 0, 2, 1], [3, 1, 1, 2]] },
  r: { w: 3, r: [[0, 0, 1, 4], [1, 3, 2, 1]] },
  o: { w: 4, r: [[0, 1, 1, 2], [3, 1, 1, 2], [1, 3, 2, 1], [1, 0, 2, 1]] },
  w: { w: 5, r: [[0, 1, 1, 3], [4, 1, 1, 3], [1, 0, 1, 1], [3, 0, 1, 1], [2, 1, 1, 2]] },
  n: { w: 4, r: [[0, 0, 1, 4], [1, 3, 2, 1], [3, 0, 1, 3]] },
  m: { w: 5, r: [[0, 0, 1, 4], [1, 3, 4, 1], [2, 0, 1, 3], [4, 0, 1, 3]] },
  e: { w: 4, r: [[0, 3, 4, 1], [0, 0, 1, 3], [1, 2, 3, 1], [1, 0, 3, 1], [3, 2, 1, 1]] }
};

const DOT_VERT = /* glsl */`
  uniform float uAssemble, uCollapse, uBlocks, uBurst, uTime, uSize, uScale;
  uniform vec3 uPointer;
  attribute vec3 aStart; attribute vec3 aTarget; attribute vec3 aBlock; attribute vec4 aSeed;
  varying float vAlpha; varying float vMix;
  float ease(float x) { return x * x * (3.0 - 2.0 * x); }
  void main() {
    float a = ease(clamp((uAssemble - aSeed.x * .38) / .62, 0.0, 1.0));
    float c = ease(clamp((uCollapse - aSeed.y * .35) / .65, 0.0, 1.0));
    float t = uTime;
    vec3 swirl = vec3(sin(t * .7 + aSeed.y * 31.0), cos(t * .6 + aSeed.z * 27.0), sin(t * .5 + aSeed.w * 23.0)) * (1.0 - a) * 1.6;
    vec3 p = mix(aStart, aTarget, a) + swirl;
    p += vec3(sin(t * 1.3 + aSeed.y * 40.0), cos(t * 1.1 + aSeed.z * 33.0), sin(t * .9 + aSeed.w * 17.0)) * .02 * a * (1.0 - c);
    vec2 dp = p.xy - uPointer.xy;
    float push = smoothstep(1.5, 0.0, length(dp)) * a * (1.0 - c);
    p.xy += normalize(dp + 1e-4) * push * .55; p.z += push * .6;
    p = mix(p, aBlock, c);
    float b2 = uBurst * uBurst;
    p += normalize(vec3((aSeed.y - .5) * 2.2, (aSeed.z - .5) * 1.6, 1.1 + aSeed.w)) * b2 * (10.0 + aSeed.x * 22.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uSize * (.55 + aSeed.x * .9) * uScale / max(.2, -mv.z), 1.0, 70.0);
    vAlpha = (.45 + .55 * smoothstep(0.0, .35, a)) * (1.0 - smoothstep(.15, .85, uBlocks)) * (1.0 - smoothstep(.55, 1.0, uBurst));
    vMix = aSeed.y;
  }
`;
const DOT_FRAG = /* glsl */`
  varying float vAlpha; varying float vMix;
  void main() {
    float r = length(gl_PointCoord - .5);
    if (r > .5) discard;
    vec3 dark = vec3(.16, .07, .04), warm = vec3(.62, .38, .22);
    gl_FragColor = vec4(mix(dark, warm, vMix * vMix), smoothstep(.5, .12, r) * vAlpha);
  }
`;

export async function createWordmarkParticles(host, { mobile, family }) {
  const W = host.clientWidth || window.innerWidth, H = host.clientHeight || window.innerHeight;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;";
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  host.prepend(canvas);

  const scene = new THREE.Scene();
  const fov = 35, camZ = 11;
  const camera = new THREE.PerspectiveCamera(fov, W / H, .1, 90);
  camera.position.set(0, 0, camZ);
  const halfH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * camZ, halfW = halfH * (W / H);
  const worldW = Math.min(halfW * 2 * (mobile ? .86 : .56), 11);

  /* ── the block letters ── */
  const word = "brownombre", GAP = 1;
  let totalU = 0;
  [...word].forEach((ch, i) => { totalU += LETTERS[ch].w + (i ? GAP : 0); });
  const u = worldW / totalU, depth = u * 1.25;
  const blocks = [];
  let cursor = 0;
  [...word].forEach((ch, i) => {
    if (i) cursor += GAP;
    LETTERS[ch].r.forEach(([x, y, w, h]) => {
      blocks.push({
        ax: (cursor + x + w / 2 - totalU / 2) * u, ay: (y + h / 2 - 3) * u, az: 0,
        adim: [w * u, h * u, depth]
      });
    });
    cursor += LETTERS[ch].w;
  });

  /* ── the box, made of planks ── */
  const boxW = Math.min(halfW * 2 * (mobile ? .62 : .27), 4.4), sc = boxW / 3.2;
  const BW = 3.2, BD = 2.2, T = .14, LID = (64 * Math.PI) / 180;
  const qId = new THREE.Quaternion(), qLid = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -LID);
  const planks = [];
  const add = (pos, dim, q = qId, tone = "wood", lid = null) => planks.push({ pos: new THREE.Vector3(...pos).multiplyScalar(sc), dim: dim.map((d) => d * sc), q, tone, lid });
  for (let k = 0; k < 3; k++) add([0, -.4 + T / 2, (k - 1) * (BD / 3)], [BW, T, BD / 3 - .02]);
  add([0, -.4 + T + .02, 0], [BW - 2 * T - .02, .04, BD - 2 * T - .02], qId, "linen");
  for (let k = 0; k < 4; k++) {
    const y = -.4 + T + (k + .5) * .165;
    add([0, y, BD / 2 - T / 2], [BW, .162, T]);
    add([0, y, -BD / 2 + T / 2], [BW, .162, T]);
    add([-(BW / 2 - T / 2), y, 0], [T, .162, BD - 2 * T]);
    add([(BW / 2 - T / 2), y, 0], [T, .162, BD - 2 * T]);
  }
  const hinge = new THREE.Vector3(0, .4, -BD / 2);
  const lidPlace = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(qLid).add(hinge).toArray();
  for (let k = 0; k < 8; k++) add(lidPlace(0, .075, (k + .5) * (BD / 8)), [BW, .15, BD / 8 - .012], qLid, "wood", new THREE.Vector3(0, .075, (k + .5) * (BD / 8)));
  [-1, 1].forEach((s) => add(lidPlace(s * 1.0, .2, BD / 2), [.3, .1, BD * .92], qLid, "dark", new THREE.Vector3(s * 1.0, .2, BD / 2)));
  add([0, .12, BD / 2 + .05], [.34, .3, .1], qId, "bronze");
  [-1, 1].forEach((s) => add([s * 1.0, .38, -BD / 2 - .06], [.3, .12, .12], qId, "bronze"));
  /* pair letters and planks left → right so the word peels apart in order */
  planks.sort((a, b) => a.pos.x - b.pos.x);
  blocks.sort((a, b) => a.ax - b.ax);
  const NB = Math.max(blocks.length, planks.length);

  /* ── dots: text pixels → block faces ── */
  try { await document.fonts.load(`400 200px ${family}`); } catch (e) { /* fall back */ }
  const CW = 1600, CH = 360;
  const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH;
  const cx = cv.getContext("2d");
  cx.fillStyle = "#000"; cx.textAlign = "center"; cx.textBaseline = "middle";
  cx.font = `400 270px ${family}`;
  cx.fillText(word, CW / 2, 190);
  const tw = Math.max(300, cx.measureText(word).width), img = cx.getImageData(0, 0, CW, CH).data;
  const pts = [];
  for (let y = 0; y < CH; y += 2) for (let x = 0; x < CW; x += 2) if (img[(y * CW + x) * 4 + 3] > 140) pts.push(x, y);
  if (pts.length < 200) { renderer.dispose(); canvas.remove(); throw new Error("no glyph pixels"); }
  const k = worldW / tw;
  const N = mobile ? 14000 : 26000;
  const totalArea = blocks.reduce((s, b) => s + b.adim[0] * b.adim[1], 0);
  const aStart = new Float32Array(N * 3), aTarget = new Float32Array(N * 3), aBlock = new Float32Array(N * 3), aSeed = new Float32Array(N * 4), pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const j = ((Math.random() * (pts.length / 2)) | 0) * 2;
    aTarget[i * 3] = (pts[j] - CW / 2) * k; aTarget[i * 3 + 1] = -(pts[j + 1] - 190) * k; aTarget[i * 3 + 2] = (Math.random() - .5) * .06;
    let r = Math.random() * totalArea, b = blocks[0];
    for (const bl of blocks) { r -= bl.adim[0] * bl.adim[1]; if (r <= 0) { b = bl; break; } }
    aBlock[i * 3] = b.ax + (Math.random() - .5) * b.adim[0]; aBlock[i * 3 + 1] = b.ay + (Math.random() - .5) * b.adim[1]; aBlock[i * 3 + 2] = depth / 2 + .02;
    const a1 = Math.random() * Math.PI * 2, a2 = Math.acos(2 * Math.random() - 1), rr = 4 + Math.random() * 10;
    aStart[i * 3] = Math.sin(a2) * Math.cos(a1) * rr * 1.5; aStart[i * 3 + 1] = Math.sin(a2) * Math.sin(a1) * rr * .9; aStart[i * 3 + 2] = Math.cos(a2) * rr - 5;
    for (let q = 0; q < 4; q++) aSeed[i * 4 + q] = Math.random();
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  dGeo.setAttribute("aStart", new THREE.BufferAttribute(aStart, 3));
  dGeo.setAttribute("aTarget", new THREE.BufferAttribute(aTarget, 3));
  dGeo.setAttribute("aBlock", new THREE.BufferAttribute(aBlock, 3));
  dGeo.setAttribute("aSeed", new THREE.BufferAttribute(aSeed, 4));
  const uniforms = {
    uAssemble: { value: 0 }, uCollapse: { value: 0 }, uBlocks: { value: 0 }, uMorph: { value: 0 }, uClose: { value: 0 }, uSettle: { value: 0 }, uBurst: { value: 0 },
    uTime: { value: 0 }, uSize: { value: mobile ? .03 : .05 }, uScale: { value: 0 }, uPointer: { value: new THREE.Vector3(99, 99, 0) }
  };
  const dMat = new THREE.ShaderMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms, transparent: true, depthWrite: false, depthTest: false });
  const dots = new THREE.Points(dGeo, dMat); dots.frustumCulled = false; scene.add(dots);

  /* ── block meshes ── */
  scene.add(new THREE.HemisphereLight("#fff1e3", "#b58f72", .6));
  const key = new THREE.DirectionalLight("#fff0dc", 2.1); key.position.set(-5, 7, 9); scene.add(key);
  const rim = new THREE.DirectionalLight("#ffd9b8", .9); rim.position.set(6, 2, -4); scene.add(rim);
  const grain = (() => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(60,30,15,${.05 + Math.random() * .12})`; g.fillRect(0, Math.random() * 128, 256, .6 + Math.random() * 1.8); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const tones = { wood: ["#5a2e1b", "#683620", "#744024", "#4c2616", "#7d4a2b"], linen: ["#e3d3b8"], bronze: ["#7a5a36"], dark: ["#3f2013"] };
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const group = new THREE.Group(); scene.add(group);
  const items = [];
  for (let i = 0; i < NB; i++) {
    const A = blocks[i], P = planks[i];
    const cA = new THREE.Color(pick(tones.wood)).multiplyScalar(.9 + Math.random() * .2);
    const cB = P ? new THREE.Color(pick(tones[P.tone])).multiplyScalar(.9 + Math.random() * .2) : cA.clone();
    const mat = new THREE.MeshStandardMaterial({ color: cA.clone(), map: grain, roughness: .5, metalness: P && P.tone === "bronze" ? .6 : 0 });
    const mesh = new THREE.Mesh(bGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    items.push({
      mesh, mat, cA, cB,
      ax: A ? A.ax : 0, ay: A ? A.ay : 0, az: 0, adim: A ? A.adim : [0, 0, 0],
      bp: P ? P.pos.clone() : new THREE.Vector3(0, 0, 0), bd: P ? P.dim : [0, 0, 0], bq: P ? P.q.clone() : qId, lid: P ? P.lid : null,
      d1: i / NB * .5 + Math.random() * .2, d2: i / NB * .45 + Math.random() * .15, r1: Math.random(), r2: Math.random() - .5, r3: Math.random() - .5, r4: Math.random() - .5,
      axis: new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize()
    });
  }
  const spinQ = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), AX_X = new THREE.Vector3(1, 0, 0);
  const lerp = THREE.MathUtils.lerp;
  const FRX = mobile ? .42 : .34, FRY = mobile ? -.4 : -.38, FRZ = 0, FSC = mobile ? .82 : .84;

  const pointer = uniforms.uPointer.value;
  const onMove = (e) => pointer.set((e.clientX / window.innerWidth * 2 - 1) * halfW, -(e.clientY / window.innerHeight * 2 - 1) * halfH, 0);
  window.addEventListener("pointermove", onMove, { passive: true });
  const t0 = performance.now();
  const resize = () => {
    const w = host.clientWidth || window.innerWidth, h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    uniforms.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
  };
  resize();
  window.addEventListener("resize", resize);

  return {
    uniforms,
    render() {
      const t = (performance.now() - t0) / 1000;
      uniforms.uTime.value = t;
      const bl = uniforms.uBlocks.value, mo = uniforms.uMorph.value, bu = uniforms.uBurst.value;
      const mm = smooth(clamp01(mo));
      const cl = smooth(clamp01(uniforms.uClose.value)), se = smooth(clamp01(uniforms.uSettle.value));
      const lidAngle = LID * (1 - cl);
      qTmp.setFromAxisAngle(AX_X, -lidAngle);
      /* the box ends up exactly where the hero box sits (right side), same size and viewing angle */
      const FX = mobile ? .5 : .668, FY = mobile ? .70 : .535;
      const fxw = (FX * 2 - 1) * halfW, fyw = (1 - FY * 2) * halfH;
      const idle = mm * (1 - se);
      group.rotation.set(
        lerp(.36 * mm, FRX, se),
        lerp(mm * (-.55 + Math.sin(t * .5) * .2 * (1 - cl)), FRY, se),
        lerp(0, FRZ, se)
      );
      group.position.set(lerp(0, fxw, se), lerp(-.15 * mm, fyw, se), 0);
      group.scale.setScalar(lerp(1, FSC, se));
      void idle;
      for (const it of items) {
        const pop = clamp01((bl - it.d1 * .6) / .4);
        const m = smooth(clamp01((mo - it.d2) / .55));
        const arc = Math.sin(m * Math.PI);
        const b2 = bu * bu;
        const hasA = it.adim[0] > 0, hasB = it.bd[0] > 0;
        const show = hasA ? pop > 0 : m > 0;
        it.mesh.visible = show && bu < .98;
        if (!it.mesh.visible) continue;
        if (it.lid) {
          it.bq.copy(qTmp);
          it.bp.copy(it.lid).applyQuaternion(qTmp).add(hinge).multiplyScalar(sc);
        }
        const aScale = hasA ? backOut(pop) : 0;
        const k1 = hasA ? aScale : 0;
        let x = it.ax + (it.bp.x - it.ax) * m, y = it.ay + (it.bp.y - it.ay) * m, z = it.az + (it.bp.z - it.az) * m;
        y += arc * (1.1 + it.r1 * 1.3); z += arc * it.r2 * 2.4; x += arc * it.r3 * 1.6;
        x += it.r3 * b2 * 30; y += it.r4 * b2 * 24; z += (1.2 + it.r1) * b2 * 28;
        it.mesh.position.set(x, y, z);
        spinQ.setFromAxisAngle(it.axis, arc * 2.2 + bu * 5);
        it.mesh.quaternion.copy(it.bq).slerp(qId, 1 - m).multiply(spinQ);
        const sa = hasA ? 1 : 0, sb = hasB ? 1 : 0;
        const wA = (hasA ? it.adim[0] : it.bd[0] * .0) * k1, hA = (hasA ? it.adim[1] : 0) * k1, dA = (hasA ? it.adim[2] : 0) * k1;
        const fadeB = hasB ? 1 : 1 - m;
        const grow = hasA ? 1 : m;
        it.mesh.scale.set(
          Math.max(.0001, (wA + ((hasB ? it.bd[0] * grow : 0) - wA) * m) * fadeB * (1 - smooth(clamp01((bu - .8) / .2)))),
          Math.max(.0001, (hA + ((hasB ? it.bd[1] * grow : 0) - hA) * m) * fadeB),
          Math.max(.0001, (dA + ((hasB ? it.bd[2] * grow : 0) - dA) * m) * fadeB)
        );
        void sa; void sb;
        it.mat.color.copy(it.cA).lerp(it.cB, m);
      }
      camera.position.x = Math.sin(t * .25) * .2 * (1 - bu);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    },
    dispose() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", resize);
      dGeo.dispose(); dMat.dispose(); bGeo.dispose(); grain.dispose();
      items.forEach((it) => it.mat.dispose());
      renderer.dispose(); canvas.remove();
    }
  };
}
