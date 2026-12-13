/* Second-section 3D: drifting wooden blocks behind the collection, 3D heading reveal,
   a drum-like lean on the product cards and a pointer tilt with glare. */
import * as THREE from "three";

export function initShop3D({ gsap, ScrollTrigger, reduced }) {
  const section = document.querySelector(".shop-section");
  if (!section || reduced) return;
  const mobile = window.innerWidth <= 800;

  /* ── 1. heading: words flip up out of the page ── */
  const h2 = section.querySelector(".shop-heading h2");
  if (h2) {
    const words = [];
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(document.createTextNode(" ")); return; }
            const s = document.createElement("span");
            s.className = "word3d"; s.textContent = part; words.push(s); frag.append(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(h2);
    h2.classList.add("has-words3d");
    gsap.set(words, { rotationX: -88, yPercent: 55, opacity: 0, transformOrigin: "50% 100%" });
    ScrollTrigger.create({
      trigger: h2, start: "top 88%",
      onEnter: () => gsap.to(words, { rotationX: 0, yPercent: 0, opacity: 1, duration: 1.15, ease: "expo.out", stagger: .09, overwrite: "auto" }),
      onLeaveBack: () => gsap.set(words, { rotationX: -88, yPercent: 55, opacity: 0, overwrite: "auto" })
    });
  }

  /* ── 2. drifting wooden blocks (own tiny WebGL scene, rendered only while the section is on screen) ── */
  const wrap = document.createElement("div");
  wrap.className = "shop-blocks";
  section.prepend(wrap);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch (e) { wrap.remove(); renderer = null; }
  let visible = false;
  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
    wrap.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, .1, 80);
    camera.position.set(0, 0, 16);
    scene.add(new THREE.HemisphereLight("#fff3e6", "#b9987c", .9));
    const key = new THREE.DirectionalLight("#fff0dc", 2.4); key.position.set(-5, 8, 9); scene.add(key);
    const rim = new THREE.DirectionalLight("#ffd9b8", .9); rim.position.set(7, 1, -3); scene.add(rim);

    const N = mobile ? 12 : 30;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: .5, metalness: 0 });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    scene.add(mesh);
    const tones = ["#4b2616", "#5c301c", "#6b3a22", "#7a4628", "#8a5532", "#c9a77f", "#e6d6bd"].map((c) => new THREE.Color(c));
    const items = Array.from({ length: N }, (_, i) => {
      const far = Math.random() < .3;                                  /* a few small ones far behind the grid */
      const z = far ? -9 + Math.random() * 3 : -3 + Math.random() * 5;
      const side = Math.random() < .5 ? -1 : 1;
      mesh.setColorAt(i, tones[(Math.random() * tones.length) | 0]);
      return {
        x: far ? (Math.random() * 2 - 1) * .7 : side * (.84 + Math.random() * .2), y: Math.random(), z,
        s: (far ? .22 + Math.random() * .25 : .3 + Math.random() * .45) * (1 + (z + 9) * .04), par: .25 + (z + 9) / 11 * .9,
        rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
        vx: (Math.random() - .5) * .5, vy: (Math.random() - .5) * .5, vz: (Math.random() - .5) * .5, ph: Math.random() * 6.28
      };
    });
    const dummy = new THREE.Object3D();
    const resize = () => {
      const w = wrap.clientWidth || window.innerWidth, h = wrap.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener("resize", resize);
    let lastY = window.scrollY, vel = 0, spinAcc = 0, mx = 0, my = 0, tmx = 0, tmy = 0;
    window.addEventListener("pointermove", (e) => { tmx = e.clientX / window.innerWidth - .5; tmy = e.clientY / window.innerHeight - .5; }, { passive: true });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "120px" }).observe(section);

    const t0 = performance.now();
    gsap.ticker.add(() => {
      if (!visible || document.hidden) return;
      const t = (performance.now() - t0) / 1000;
      const y = window.scrollY, dy = y - lastY; lastY = y;
      vel += (dy - vel) * .12;
      spinAcc += vel * .004;
      mx += (tmx - mx) * .05; my += (tmy - my) * .05;
      const halfH = Math.tan(THREE.MathUtils.degToRad(17.5)) * 16, halfW = halfH * camera.aspect;
      for (let i = 0; i < N; i++) {
        const it = items[i];
        /* blocks drift at different speeds as the page scrolls (parallax), wrapping top to bottom */
        let yy = ((it.y * 2.6 - (y / window.innerHeight) * it.par * .9 + 1000) % 2.6) / 2.6;   /* 0..1 */
        dummy.position.set(
          it.x * halfW * 1.02 + Math.sin(t * .4 + it.ph) * .25 + mx * 1.6 * it.par,
          (.5 - yy) * halfH * 2.6 + Math.cos(t * .35 + it.ph) * .2 - my * .8 * it.par,
          it.z
        );
        dummy.rotation.set(it.rx + t * it.vx + spinAcc * it.par * 3, it.ry + t * it.vy + spinAcc * it.par * 2, it.rz + t * it.vz);
        const edge = Math.min(1, Math.min(yy, 1 - yy) * 8);           /* fade by scaling at the wrap edges */
        dummy.scale.setScalar(it.s * edge);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    });
  }

  /* ── 3. product cards: drum lean on scroll + pointer tilt with glare ── */
  const cards = [...section.querySelectorAll(".product-card")];
  const st = cards.map((card) => ({
    card, img: card.querySelector(".product-image"), lean: 0, tz: 0, rx: 0, ry: 0, trx: 0, try_: 0, glare: 0, tg: 0, gx: 50, gy: 50
  }));
  st.forEach((s) => {
    s.card.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = s.img.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      s.try_ = (px - .5) * 13; s.trx = -(py - .5) * 11; s.tg = 1; s.gx = px * 100; s.gy = py * 100;
    });
    s.card.addEventListener("pointerleave", () => { s.try_ = 0; s.trx = 0; s.tg = 0; });
  });
  let shopVisible = false;
  new IntersectionObserver(([e]) => { shopVisible = e.isIntersecting; }, { rootMargin: "100px" }).observe(section);
  gsap.ticker.add(() => {
    if (!shopVisible) return;
    const vh = window.innerHeight;
    st.forEach((s) => {
      const r = s.img.getBoundingClientRect();
      const tt = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - vh * .5) / (vh * .55)));
      const targetLean = tt * (mobile ? 3.5 : 6), targetTz = -Math.abs(tt) * (mobile ? 14 : 30);
      s.lean += (targetLean - s.lean) * .14; s.tz += (targetTz - s.tz) * .14;
      s.rx += (s.trx - s.rx) * .14; s.ry += (s.try_ - s.ry) * .14; s.glare += (s.tg - s.glare) * .14;
      const st_ = s.img.style;
      st_.setProperty("--lean", `${s.lean.toFixed(2)}deg`);
      st_.setProperty("--tz", `${s.tz.toFixed(1)}px`);
      st_.setProperty("--rx", `${s.rx.toFixed(2)}deg`);
      st_.setProperty("--ry", `${s.ry.toFixed(2)}deg`);
      st_.setProperty("--glare", s.glare.toFixed(3));
      st_.setProperty("--gx", `${s.gx.toFixed(1)}%`);
      st_.setProperty("--gy", `${s.gy.toFixed(1)}%`);
    });
  });
}
