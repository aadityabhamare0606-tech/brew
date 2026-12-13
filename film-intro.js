import { createWordmarkParticles } from "./wordmark-particles.js";

/* Opening film — wordmark title card, loader, panel split, dolly-zoom into the 3D scene, letterbox out. */
export function playFilmIntro({ gsap, state, whenReady, reduced }) {
  const root = document.getElementById("film");
  const html = document.documentElement;
  state.film = 1;
  if (!root) return;
  if (reduced || window.scrollY > 80) { root.remove(); return; }

  state.film = 0;
  html.classList.add("film-lock");
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  const q = (s) => root.querySelector(s);
  const word = q(".film-word");
  word.innerHTML = [..."brownombre"].map((c) => `<span class="ch"><i>${c}</i></span>`).join("");
  const chars = word.querySelectorAll(".ch i");
  const bars = root.querySelectorAll(".film-bar");
  const barText = root.querySelectorAll(".film-bar span");
  const line = q(".film-line"), sub = q(".film-sub"), center = q(".film-center");
  const count = q(".film-count"), meta = q(".film-meta"), skip = q(".film-skip");
  const top = q(".film-top"), bottom = q(".film-bottom"), tcEl = q(".film-tc");
  const counter = { v: 0 };
  const paint = () => { count.textContent = String(Math.round(counter.v)).padStart(3, "0"); };
  const t0 = performance.now();
  const tick = () => {
    const s = (performance.now() - t0) / 1000;
    tcEl.textContent = `00:0${Math.min(9, Math.floor(s))}:${String(Math.floor((s % 1) * 24)).padStart(2, "0")}`;
  };
  gsap.ticker.add(tick);

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    gsap.ticker.remove(tick);
    killParticles();
    state.film = 1;
    root.remove();
    html.classList.remove("film-lock");
    const cue = document.querySelector(".scroll-cue");
    if (cue) { cue.style.animation = "none"; void cue.offsetWidth; cue.style.animation = "cue-in 1.2s ease .2s forwards"; }
    ScrollTriggerRefresh();
  };
  const ScrollTriggerRefresh = () => window.dispatchEvent(new Event("resize"));

  gsap.set(chars, { yPercent: 118 });
  gsap.set(".hero-story", { autoAlpha: 0 });

  /* the logotype is built from ~30k GPU particles; the DOM letters remain as a fallback */
  let particles = null;
  const family = getComputedStyle(word).fontFamily;
  const tickParticles = () => particles && particles.render();
  createWordmarkParticles(root, { mobile: window.innerWidth <= 800, family }).then((p) => {
    particles = p;
    word.style.visibility = "hidden";
    gsap.ticker.add(tickParticles);
    gsap.to(p.uniforms.uAssemble, { value: 1, duration: 3.4, ease: "power2.inOut", delay: .15 });
  }).catch(() => { particles = null; });
  const killParticles = () => { gsap.ticker.remove(tickParticles); if (particles) { particles.dispose(); particles = null; } };

  let master;
  const intro = gsap.timeline({ onComplete: () => whenReady.then(playOut) })
    .to(bars, { scaleY: 1, duration: .8, ease: "power3.inOut" }, 0)
    .to(barText, { opacity: 1, duration: .6 }, .55)
    .to(chars, { yPercent: 0, duration: 1.15, ease: "expo.out", stagger: .055 }, .3)
    .fromTo(word, { letterSpacing: ".18em" }, { letterSpacing: ".04em", duration: 2.2, ease: "power2.out" }, .3)
    .to(line, { scaleX: 1, duration: 1.2, ease: "power3.inOut" }, .9)
    .fromTo(sub, { y: 10 }, { opacity: 1, y: 0, duration: .9, ease: "power3.out" }, 1.3)
    .to(counter, { v: 92, duration: 2.4, ease: "power1.inOut", onUpdate: paint }, 0)
    .to({}, { duration: .1 }, 3.7);
  master = intro;

  function playOut() {
    if (finished) return;
    const T = particles ? 7.7 : 0;                        /* dots → blocks → box → lid closes → box slides to the hero spot */
    const out = gsap.timeline({ onComplete: finish })
      .to(counter, { v: 100, duration: .4, ease: "none", onUpdate: paint }, 0)
      .to(meta, { opacity: 0, duration: .3 }, .2)
      .to(skip, { opacity: 0, duration: .3 }, T)
      .to(state, { film: 1, duration: 1.2, ease: "none" }, .2)      /* the real scene is already in its hero framing, hidden behind the film */
      .add(() => {
        if (!particles) return;
        const u = particles.uniforms;
        gsap.to(u.uCollapse, { value: 1, duration: 1.4, ease: "power2.inOut" });
        gsap.to(u.uBlocks, { value: 1, duration: 1.4, ease: "none", delay: .9 });
        gsap.to(u.uMorph, { value: 1, duration: 2.9, ease: "power2.inOut", delay: 3.3 });
        gsap.to(u.uClose, { value: 1, duration: 1.1, ease: "power2.inOut", delay: 6.3 });
        gsap.to(u.uSettle, { value: 1, duration: 1.5, ease: "power3.inOut", delay: 6.6 });
      }, .1)
      .to(center, { opacity: 0, duration: .01 }, T)
      .to(top, { yPercent: -101, duration: 1.5, ease: "expo.inOut" }, T + .3)
      .to(bottom, { yPercent: 101, duration: 1.5, ease: "expo.inOut" }, T + .3)
      .to(canvasEl(), { opacity: 0, duration: 1.1, ease: "power2.inOut" }, T + .9)
      .to(".hero-story", { autoAlpha: 1, duration: 1.3, ease: "power3.out" }, T + 1.2)
      .add(() => { const cue = document.querySelector(".scroll-cue"); if (cue) { cue.style.visibility = "visible"; } }, T + 2.4)
      .to(bars, { scaleY: 0, duration: 1, ease: "power3.inOut" }, T + 2.2)
      .add(killParticles, T + 2.2);
    master = out;
  }
  const canvasEl = () => root.querySelector("canvas");

  const skipIt = () => { if (master) master.timeScale(6); skip.style.pointerEvents = "none"; if (master === intro) { intro.eventCallback("onComplete", null); gsap.delayedCall(.2, () => { whenReady.then(() => { playOut(); master.timeScale(6); }); }); } };
  skip.addEventListener("click", skipIt);
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") skipIt(); }, { once: true });

  /* failsafe: never leave the page covered */
  window.setTimeout(() => { if (!finished) { gsap.to(state, { film: 1, duration: .6 }); gsap.to(root, { autoAlpha: 0, duration: .5, onComplete: finish }); } }, 17000);
}
