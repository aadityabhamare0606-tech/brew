import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { playFilmIntro } from "./film-intro.js";
import { initShop3D } from "./shop-3d.js";
import albumBoxImage from "./brownombre-feed-2.png";
import classicBoxImage from "./brownombre-feed-1.png";
import customKeepsakeImage from "./brownombre-feed-5.png";
import giftSetImage from "./brownombre-feed-10.png";
import namePlaqueImage from "./brownombre-feed-4.png";
import roundSignImage from "./brownombre-feed-3.png";

gsap.registerPlugin(ScrollTrigger);

const refreshScrollLayout = () => requestAnimationFrame(() => ScrollTrigger.refresh());
document.fonts.ready.then(refreshScrollLayout);
window.addEventListener("load", refreshScrollLayout, { once: true });
document.querySelectorAll("img").forEach((image) => {
  image.addEventListener("load", refreshScrollLayout, { once: true });
  image.addEventListener("error", refreshScrollLayout, { once: true });
});

const products = {
  "album-box": { name: "Heirloom Album Box", detail: "Personalised · Natural wood", price: 450, image: albumBoxImage },
  "round-sign": { name: "Round Keepsake Sign", detail: "Custom engraving · Teak", price: 320, image: roundSignImage },
  "name-plaque": { name: "Engraved Name Plaque", detail: "Made to order · Natural wood", price: 290, image: namePlaqueImage },
  "classic-box": { name: "Classic Memory Box", detail: "Personalised · Walnut finish", price: 390, image: classicBoxImage },
  "gift-set": { name: "Personalised Gift Set", detail: "Custom details · Gift-ready", price: 520, image: giftSetImage },
  "custom-keepsake": { name: "The Custom Keepsake", detail: "Made to order · Your design", price: 590, image: customKeepsakeImage }
};

const storageKeys = { cart: "brownombre-cart" };
const bagCount = document.querySelector(".bag-count");
const drawerCount = document.querySelector(".drawer-count");
const cartDrawer = document.querySelector(".cart-drawer");
const overlay = document.querySelector(".overlay");
const cartItems = document.querySelector(".cart-items");
const emptyCart = document.querySelector(".empty-cart");
const cartBottom = document.querySelector(".cart-bottom");
const toast = document.querySelector(".toast");
const checkoutModal = document.querySelector(".checkout-modal");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const hero3DState = {
  intro: 1,
  film: 0,
  story: 0,
  yaw: 0,
  pitch: 0,
  handoff: [0, 0, 0, 0, 0, 0],
  cardScreen: Array.from({ length: 3 }, () => ({ x: 0, y: 0, w: 0, rx: 0, ry: 0, rz: 0 })),
  cardImages: [],
  cardCount: 1,
  reducedMotion: reducedMotion.matches
};
const heroCanvasRoot = document.querySelector("#hero-canvas-root");
const heroStaticFallback = document.querySelector(".hero-static-fallback");
const heroSceneStatus = document.querySelector(".hero-scene-status");
let heroSceneReady = heroCanvasRoot.classList.contains("is-ready")
  || heroCanvasRoot.classList.contains("has-error");
let pendingHeroIntro;

function startPendingHeroIntro() {
  heroSceneReady = true;
  const startIntro = pendingHeroIntro;
  pendingHeroIntro = undefined;
  startIntro?.();
}

heroCanvasRoot.addEventListener("hero-scene-ready", startPendingHeroIntro, { once: true });
heroCanvasRoot.addEventListener("hero-scene-error", startPendingHeroIntro, { once: true });
let cart = loadCart();
let toastTimer;

import("./hero3d.jsx")
  .then(({ mountHeroScene }) => {
    mountHeroScene(heroCanvasRoot, hero3DState);
  })
  .catch((error) => {
    console.error("Could not load the Brownombre 3D preview.", error);
    heroCanvasRoot.parentElement.classList.add("has-error");
    heroSceneStatus.hidden = false;
    startPendingHeroIntro();
  });

heroCanvasRoot.addEventListener("hero-scene-error", (event) => {
  console.error("The Brownombre 3D preview could not be rendered.", event.detail);
  heroCanvasRoot.parentElement.classList.add("has-error");
  heroSceneStatus.hidden = false;
  startPendingHeroIntro();
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (error) {
    showToast("Browser storage is unavailable. Your changes may not be saved.");
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    showToast("Could not save this preview data in browser storage.");
    return false;
  }
}

function loadCart() {
  const saved = readStorage(storageKeys.cart, []);
  if (!Array.isArray(saved)) return [];
  return saved.filter((line) => products[line.id] && Number.isInteger(line.quantity) && line.quantity > 0);
}

function formatPrice(value) {
  return `AED ${Number(value).toLocaleString("en-AE")}`;
}

function saveCart() {
  writeStorage(storageKeys.cart, cart);
  renderCart();
}

function renderCart() {
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + products[item.id].price * item.quantity, 0);
  bagCount.textContent = String(count);
  drawerCount.textContent = `(${count})`;
  cartItems.replaceChildren();

  cart.forEach((line) => {
    const product = products[line.id];
    const element = document.createElement("article");
    element.className = "cart-line";

    const image = document.createElement("img");
    image.src = product.image;
    image.alt = "";
    image.width = 78;
    image.height = 88;
    const details = document.createElement("div");
    const name = document.createElement("h3");
    name.textContent = product.name;
    const detail = document.createElement("p");
    detail.textContent = product.detail;
    const quantity = document.createElement("div");
    quantity.className = "quantity-control";

    const decrease = document.createElement("button");
    decrease.type = "button";
    decrease.textContent = "−";
    decrease.setAttribute("aria-label", `Remove one ${product.name}`);
    decrease.addEventListener("click", () => changeQuantity(line.id, -1));
    const quantityText = document.createElement("span");
    quantityText.textContent = String(line.quantity);
    const increase = document.createElement("button");
    increase.type = "button";
    increase.textContent = "+";
    increase.setAttribute("aria-label", `Add one ${product.name}`);
    increase.addEventListener("click", () => changeQuantity(line.id, 1));
    quantity.append(decrease, quantityText, increase);
    details.append(name, detail, quantity);

    const price = document.createElement("strong");
    price.className = "line-price";
    price.textContent = formatPrice(product.price * line.quantity);
    element.append(image, details, price);
    cartItems.append(element);
  });

  document.querySelector(".cart-subtotal").textContent = formatPrice(subtotal);
  document.querySelector(".checkout-subtotal").textContent = formatPrice(subtotal);
  emptyCart.classList.toggle("is-visible", cart.length === 0);
  cartBottom.hidden = cart.length === 0;
}

function changeQuantity(id, amount) {
  cart = cart
    .map((line) => line.id === id ? { ...line, quantity: line.quantity + amount } : line)
    .filter((line) => line.quantity > 0);
  saveCart();
}

function addToCart(id) {
  const existing = cart.find((line) => line.id === id);
  if (existing) existing.quantity += 1;
  else cart.push({ id, quantity: 1 });
  saveCart();
  showToast(`${products[id].name} added to your bag.`);
}

function openCart() {
  cartDrawer.classList.add("is-open");
  cartDrawer.setAttribute("aria-hidden", "false");
  overlay.hidden = false;
  requestAnimationFrame(() => overlay.classList.add("is-visible"));
  document.body.classList.add("locked");
  document.querySelector(".close-cart").focus();
}

function closeCart() {
  cartDrawer.classList.remove("is-open");
  cartDrawer.setAttribute("aria-hidden", "true");
  overlay.classList.remove("is-visible");
  document.body.classList.remove("locked");
  window.setTimeout(() => { overlay.hidden = true; }, reducedMotion.matches ? 0 : 300);
}

function openCheckout() {
  closeCart();
  checkoutModal.classList.add("is-open");
  checkoutModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("locked");
  window.setTimeout(() => document.querySelector('[name="name"]').focus(), 80);
}

function closeCheckout() {
  checkoutModal.classList.remove("is-open");
  checkoutModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("locked");
}

document.querySelectorAll(".quick-add").forEach((button) => {
  button.addEventListener("click", () => addToCart(button.dataset.product));
});

document.querySelector(".bag-button").addEventListener("click", openCart);
document.querySelector(".close-cart").addEventListener("click", closeCart);
overlay.addEventListener("click", closeCart);
document.querySelector(".continue-shopping").addEventListener("click", closeCart);
document.querySelector(".checkout-button").addEventListener("click", openCheckout);
document.querySelector(".close-checkout").addEventListener("click", closeCheckout);
checkoutModal.addEventListener("click", (event) => {
  if (event.target === checkoutModal) closeCheckout();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (checkoutModal.classList.contains("is-open")) closeCheckout();
    else if (cartDrawer.classList.contains("is-open")) closeCart();
  }
});

document.querySelector(".checkout-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!cart.length) {
    closeCheckout();
    showToast("Add an item to your bag before placing an order.");
    return;
  }

  const formData = new FormData(event.currentTarget);
  const customerDetails = [
    `Name: ${String(formData.get("name")).trim()}`,
    `Email: ${String(formData.get("email")).trim()}`,
    `Phone: ${String(formData.get("phone")).trim()}`,
    `Delivery address: ${String(formData.get("address")).trim()}`,
    `Personalisation: ${String(formData.get("personalisation") || "").trim() || "Not specified"}`
  ];
  const itemDetails = cart.map((line) => {
    const product = products[line.id];
    return `${line.quantity} × ${product.name} — ${formatPrice(product.price * line.quantity)}`;
  });
  const total = cart.reduce((sum, line) => sum + products[line.id].price * line.quantity, 0);
  const subject = "Brownombre keepsake order enquiry";
  const body = [
    "Hello Brownombre,",
    "",
    "I would like to enquire about the following keepsakes:",
    ...itemDetails,
    `Estimated sample total: ${formatPrice(total)}`,
    "",
    ...customerDetails,
    "",
    "Please confirm availability, final pricing and delivery details."
  ].join("\n");
  window.location.href = `mailto:hello@brownombre.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  showToast("Your enquiry is ready in your email app; it has not been submitted.");
});

document.querySelectorAll(".category-chip").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".category-chip").forEach((chip) => chip.classList.remove("is-active"));
    button.classList.add("is-active");
    const category = button.dataset.filter;
    document.querySelectorAll(".product-card").forEach((card) => {
      card.classList.toggle("is-filtered", category !== "all" && card.dataset.category !== category);
    });
    ScrollTrigger.refresh();
  });
});

const menuButton = document.querySelector(".mobile-menu-button");
menuButton.addEventListener("click", () => {
  const nav = document.querySelector(".main-nav");
  const open = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!open));
  menuButton.setAttribute("aria-label", open ? "Open navigation" : "Close navigation");
  nav.classList.toggle("is-open", !open);
});

document.querySelectorAll(".main-nav a").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelector(".main-nav").classList.remove("is-open");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "Open navigation");
  });
});

const productCards = Array.from(document.querySelectorAll(".product-card"));
const gridColumns = () => Math.max(1, getComputedStyle(document.querySelector(".product-grid")).gridTemplateColumns.split(" ").length);
const handoffProductIds = productCards.slice(0, 1).map((card) => card.querySelector(".quick-add").dataset.product);
hero3DState.cardImages = productCards.slice(0, 4).map((card) => products[card.querySelector(".quick-add").dataset.product].image);
const photoHandoffLayer = document.querySelector(".photo-handoff-layer");
const photoHandoffs = handoffProductIds.map((id, index) => {
  const figure = document.createElement("figure");
  figure.className = "photo-handoff";
  figure.dataset.handoffIndex = String(index);

  const image = document.createElement("img");
  image.src = products[id].image;
  image.alt = "";
  image.width = 1080;
  image.height = 1350;
  image.decoding = "async";
  image.addEventListener("load", refreshScrollLayout, { once: true });

  figure.append(image);
  photoHandoffLayer.append(figure);
  return figure;
});

const pageRevealMotion = gsap.matchMedia();
pageRevealMotion.add("(prefers-reduced-motion: no-preference)", () => {
  const sectionCopy = gsap.utils.toArray(".shop-heading > *, .category-row, .price-note");
  gsap.set(sectionCopy, { autoAlpha: 0, y: 22 });
  ScrollTrigger.batch(sectionCopy, {
    start: "top 90%",
    once: false,
    onEnter: (batch) => gsap.to(batch, {
      autoAlpha: 1,
      y: 0,
      duration: 0.78,
      ease: "power3.out",
      stagger: 0.1,
      overwrite: "auto"
    }),
    onLeaveBack: (batch) => gsap.set(batch, {
      autoAlpha: 0,
      y: 22,
      overwrite: "auto"
    })
  });
});

pageRevealMotion.add("(prefers-reduced-motion: no-preference)", () => {
  const rest = productCards.slice(Math.max(2, gridColumns()));
  gsap.set(rest, { autoAlpha: 0, y: 90, rotationX: -18, transformPerspective: 1100, transformOrigin: "50% 100%" });
  ScrollTrigger.batch(rest, {
    start: "top 93%",
    onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, rotationX: 0, duration: 1.15, ease: "power3.out", stagger: .14, overwrite: "auto" }),
    onLeaveBack: (batch) => gsap.set(batch, { autoAlpha: 0, y: 90, rotationX: -18, overwrite: "auto" })
  });
});

const shopHero = document.querySelector(".shop-hero");
const heroStage = document.querySelector(".hero-stage");
const heroBrandLockup = document.querySelector(".hero-brand-lockup");
const heroBrandName = document.querySelector(".hero-brand-name");
const heroCopy = document.querySelector(".hero-copy");
const heroEyebrow = document.querySelector(".hero-eyebrow");
const heroHeadline = document.querySelector(".hero-headline");
const heroDescription = document.querySelector(".hero-description");
const heroCta = heroCopy.querySelector(".button");
const storeHeader = document.querySelector(".store-header");
const storyFrames = Array.from(document.querySelectorAll(".story-frame"));
const storyDots = Array.from(document.querySelectorAll(".story-dot"));
const storyRail = document.querySelector(".story-rail");
const storyStarts = [0, .22, .44, .66];
const storyFramesEnd = .77;

let heroIntroTimeline;
let heroRevealTimeline;
let heroScrollTimeline;
let heroIntroComplete = true;
let heroWordmarkReady = false;
let activeStoryFrame = 0;

function setHeroStartState() {
  gsap.set(heroStage, {
    autoAlpha: 1,
    clearProps: "transform"
  });
  gsap.set(heroBrandLockup, {
    autoAlpha: 0,
    y: 0,
    scale: 1
  });
  gsap.set(heroCopy, { autoAlpha: 0, x: 0 });
  gsap.set([heroDescription, heroCta], {
    autoAlpha: 0,
    y: 28,
    z: -24,
    rotationX: -16,
    transformPerspective: 1100
  });
  gsap.set([heroCanvasRoot, heroStaticFallback], {
    clearProps: "opacity,visibility,transition"
  });
  hero3DState.intro = 1;
  hero3DState.story = 0;
  hero3DState.yaw = 0;
  hero3DState.pitch = 0;
  gsap.set(storeHeader, { autoAlpha: 0, y: -20 });
  gsap.set(photoHandoffLayer, { autoAlpha: 1 });
  hero3DState.handoff.fill(0);
  gsap.set(storyFrames, { autoAlpha: 0, y: 22, z: -28, rotationX: -7 });
  gsap.set(storyFrames[0], { autoAlpha: 1, y: 0, z: 0, rotationX: 0 });
  storyFrames.forEach((frame, index) => {
    frame.setAttribute("aria-hidden", String(index !== 0));
  });
  storyDots.forEach((dot, index) => dot.classList.toggle("is-active", index === 0));
  activeStoryFrame = 0;
  storyRail?.setAttribute("aria-label", "Story frame 1 of 4");
}

function getHandoffSource() {
  const viewportWidth = document.documentElement.clientWidth;
  const mobile = viewportWidth <= 800;
  return {
    x: viewportWidth * (mobile ? .5 : .72),
    y: window.innerHeight * (mobile ? .68 : .55)
  };
}

function getDocumentRect(element) {
  let left = 0;
  let top = 0;
  for (let node = element; node && node !== document.body; node = node.offsetParent) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  const style = getComputedStyle(element);
  return {
    left,
    top,
    width: parseFloat(style.width),
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   THE ONE FLOATING CARD
   The 3D card hands over to a DOM twin at the same screen pose. The twin then
   stays stuck in one place while the page scrolls (hero → shop), and when the
   first product slot rises up to it, it turns flat, grows and lands there.
   Everything is a pure function of scroll position, so it scrubs both ways.
   ───────────────────────────────────────────────────────────────────────── */
const HANDOFF_AT = .82;
const heroCard = photoHandoffs[0];
const slotCard = productCards[0];
const slotImage = slotCard.querySelector(".product-image img");
const rowRest = () => productCards.slice(1, Math.max(2, gridColumns()));
const slotBox = { top: 0, left: 0, w: 1, h: 1 };
const lerp = (a, b, t) => a + (b - a) * t;
const hSmooth = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const easeIO = gsap.parseEase("power2.inOut");
const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
let heroCardOn = false;
let rowShown = false;

function measureSlot() {
  const holder = slotCard.style.transform;
  const rect = getDocumentRect(slotImage);
  slotBox.left = rect.left;
  slotBox.top = rect.top;
  slotBox.w = rect.width || 300;
  slotBox.h = slotBox.w * 1.25;
  heroCard.style.width = `${slotBox.w}px`;
  void holder;
}

window.addEventListener("pointermove", (event) => {
  tilt.tx = event.clientX / window.innerWidth - .5;
  tilt.ty = event.clientY / window.innerHeight - .5;
}, { passive: true });

function setRowShown(show) {
  if (show === rowShown) return;
  rowShown = show;
  const cards = rowRest();
  if (show) {
    gsap.to(cards, { autoAlpha: 1, y: 0, rotationX: 0, duration: 1.15, ease: "power3.out", stagger: .13, overwrite: "auto" });
  } else {
    gsap.to(cards, { autoAlpha: 0, y: 90, rotationX: -18, duration: .35, ease: "power2.in", overwrite: "auto" });
  }
}

function updateHeroCard() {
  const reduced = hero3DState.reducedMotion;
  const on = !reduced && hero3DState.story >= HANDOFF_AT;
  if (on !== heroCardOn) {
    heroCardOn = on;
    hero3DState.handoff[0] = on ? 1 : 0;
    if (!on) {
      gsap.set(heroCard, { autoAlpha: 0 });
      gsap.set(slotCard, { autoAlpha: 0 });
      setRowShown(false);
    }
  }
  if (!on) return;

  const src = hero3DState.cardScreen[0];
  if (!src || !src.w) return;
  const vh = window.innerHeight;
  const slotCx = slotBox.left + slotBox.w / 2;
  const slotCy = slotBox.top - window.scrollY + slotBox.h / 2;
  const q = Math.min(1, Math.max(0, 1 - (slotCy - src.y) / (vh * .62)));
  const e = easeIO(q);

  tilt.x = lerp(tilt.x, tilt.tx, .08);
  tilt.y = lerp(tilt.y, tilt.ty, .08);
  const free = 1 - e;                                   /* pointer tilt only while it floats */
  const arc = Math.sin(q * Math.PI);

  gsap.set(heroCard, {
    x: lerp(src.x, slotCx, e) - slotBox.w / 2,
    y: Math.min(src.y, slotCy) - slotBox.h / 2,
    scale: lerp(src.w / slotBox.w, 1, e),
    z: arc * 70,
    rotationY: lerp(src.ry * 57.3, 0, e) + tilt.x * 14 * free,
    rotationX: lerp(-src.rx * 57.3, 0, e) - tilt.y * 10 * free,
    rotationZ: lerp(-src.rz * 57.3, 0, e) + arc * (slotCx > src.x ? 3 : -3),
    transformOrigin: "50% 50%",
    transformPerspective: 1400,
    autoAlpha: 1 - hSmooth(q, .94, 1)
  });
  heroCard.style.setProperty("--sheen", `${(q * 140 - 20).toFixed(1)}%`);
  gsap.set(slotCard, { autoAlpha: hSmooth(q, .94, 1) });
  setRowShown(q > .55);
}
gsap.ticker.add(updateHeroCard);

function createHeroScrollTimeline() {
  if (heroScrollTimeline) {
    if (heroScrollTimeline.scrollTrigger) heroScrollTimeline.scrollTrigger.kill();
    heroScrollTimeline.kill();
  }

  heroScrollTimeline = gsap.timeline({
    scrollTrigger: {
      id: "brownombre-hero-scroll",
      trigger: shopHero,
      start: "top top",
      end: "bottom bottom",
      pin: heroStage,
      // The hero section reserves the full scroll track itself.
      pinSpacing: false,
      anticipatePin: 1,
      scrub: .9,
      invalidateOnRefresh: true,
      onRefresh: measureSlot,
      onLeave: () => {
        gsap.killTweensOf(storeHeader);
        gsap.to(storeHeader, { autoAlpha: 1, y: 0, duration: .55, ease: "power3.out", overwrite: "auto" });
      },
      onEnterBack: () => {
        gsap.killTweensOf(storeHeader);
        gsap.set(storeHeader, { autoAlpha: 0, y: -20 });
      },
      onLeaveBack: () => {
        gsap.killTweensOf(storeHeader);
        gsap.set(storeHeader, { autoAlpha: 0, y: -20 });
      }
    }
  })
    .to(hero3DState, { story: 1, duration: 1, ease: "none" }, 0)
    .fromTo(heroCopy,
      { autoAlpha: 0, y: 20, z: -24, rotationX: -8 },
      { autoAlpha: 1, y: 0, z: 0, rotationX: 0, duration: .08, ease: "power2.out" },
      storyFramesEnd
    )
    ;

  for (let index = 1; index < storyFrames.length; index += 1) {
    const start = storyStarts[index];
    heroScrollTimeline
      .to(storyFrames[index - 1], {
        autoAlpha: 0,
        y: -14,
        z: 18,
        rotationX: 5,
        duration: .045,
        ease: "none"
      }, start)
      .fromTo(storyFrames[index],
        { autoAlpha: 0, y: 24, z: -32, rotationX: -8, rotationY: -2 },
        { autoAlpha: 1, y: 0, z: 0, rotationX: 0, rotationY: 0, duration: .065, ease: "power2.out" },
        start + .012
      );
  }
  heroScrollTimeline
    .to(storyFrames[storyFrames.length - 1], {
      autoAlpha: 0,
      y: -14,
      duration: .05,
      ease: "none"
    }, storyFramesEnd - .01)
    .to(document.querySelector(".story-scroll"), {
      autoAlpha: 0,
      duration: .05,
      ease: "none"
    }, storyFramesEnd - .01);

  heroScrollTimeline.eventCallback("onUpdate", () => {
    const progress = hero3DState.story;
    const nextFrame = Math.min(3, Math.floor(progress / .22));
    if (nextFrame === activeStoryFrame) return;
    activeStoryFrame = nextFrame;
    storyFrames.forEach((frame, index) => {
      frame.setAttribute("aria-hidden", String(index !== activeStoryFrame));
    });
    storyDots.forEach((dot, index) => dot.classList.toggle("is-active", index === activeStoryFrame));
    storyRail?.setAttribute("aria-label", `Story frame ${activeStoryFrame + 1} of 4`);
  });

  measureSlot();
  hero3DState.cardCount = 1;
  gsap.set(slotCard, { autoAlpha: 0 });
  gsap.set(rowRest(), { autoAlpha: 0, y: 90, rotationX: -18, transformPerspective: 1100, transformOrigin: "50% 100%" });
  rowShown = false;
  heroCardOn = false;
  gsap.set(heroCard, { autoAlpha: 0 });
}

const heroMotion = gsap.matchMedia();
heroMotion.add(
  { reduceMotion: "(prefers-reduced-motion: reduce)", always: "all" },
  ({ conditions }) => {
    hero3DState.reducedMotion = conditions.reduceMotion;
    if (conditions.reduceMotion) {
      pendingHeroIntro = undefined;
      if (heroIntroTimeline) {
        heroIntroTimeline.kill();
        heroIntroTimeline = undefined;
      }
      if (heroRevealTimeline) {
        heroRevealTimeline.kill();
        heroRevealTimeline = undefined;
      }
      if (heroScrollTimeline) {
        if (heroScrollTimeline.scrollTrigger) heroScrollTimeline.scrollTrigger.kill();
        heroScrollTimeline.kill();
        heroScrollTimeline = undefined;
      }
      heroIntroComplete = true;
      heroWordmarkReady = false;
      document.documentElement.classList.remove("hero-intro-pending");
      document.body.classList.remove("locked");
      setHeroStartState();
      hero3DState.story = 1;
      gsap.set(heroCopy, { autoAlpha: 1, x: 0 });
      gsap.set(storyFrames, { autoAlpha: 0 });
      storyFrames.forEach((frame) => frame.setAttribute("aria-hidden", "true"));
      gsap.set([heroEyebrow, heroHeadline, heroDescription, heroCta], { clearProps: "transform,opacity,visibility" });
      gsap.set(storeHeader, { autoAlpha: 1, y: 0 });
      gsap.set(photoHandoffLayer, { autoAlpha: 0 });
      gsap.set(productCards, { clearProps: "opacity,visibility,transform" });
      ScrollTrigger.refresh();
      return;
    }

    if (heroIntroComplete) {
      document.documentElement.classList.remove("hero-intro-pending");
      document.body.classList.remove("locked");
      setHeroStartState();
      gsap.set(heroCopy, { autoAlpha: 0, x: 0 });
      gsap.set([heroEyebrow, heroHeadline, heroDescription, heroCta], { clearProps: "transform,opacity,visibility" });
      gsap.set(storeHeader, { autoAlpha: 0, y: -20 });
      document.querySelector(".hero-scene-status").setAttribute("aria-live", "polite");
      createHeroScrollTimeline();
      ScrollTrigger.refresh();
      return;
    }

    hero3DState.intro = 0;
    hero3DState.story = 0;
    hero3DState.yaw = 0;
    hero3DState.pitch = 0;
    heroWordmarkReady = false;
    setHeroStartState();
    hero3DState.intro = 0;
    createHeroScrollTimeline();
    const revealScene = () => {
      if (!heroSceneReady || !heroWordmarkReady || heroIntroComplete || heroRevealTimeline || conditions.reduceMotion) return;
      pendingHeroIntro = undefined;
      const introVisual = heroCanvasRoot.classList.contains("has-error")
        ? heroStaticFallback
        : heroCanvasRoot;
      gsap.set(introVisual, { autoAlpha: 0, transition: "none" });
      gsap.set(heroCopy, { autoAlpha: 1, x: 0 });
      heroRevealTimeline = gsap.timeline({
        onStart: () => document.documentElement.classList.remove("hero-intro-pending"),
        onComplete: () => {
          heroRevealTimeline = undefined;
          heroIntroComplete = true;
          document.documentElement.classList.remove("hero-intro-pending");
          document.body.classList.remove("locked");
          hero3DState.intro = 1;
          gsap.set(introVisual, { clearProps: "opacity,visibility,transition" });
          ScrollTrigger.refresh();
        }
      })
        .to(heroBrandLockup, {
          autoAlpha: 0,
          y: -12,
          scale: 1.025,
          duration: 0.72,
          ease: "power2.in"
        }, 0)
        .to(introVisual, { autoAlpha: 1, duration: 1.15, ease: "power2.out" }, 0.55)
        .to(hero3DState, { intro: 1, duration: 1.45, ease: "power2.inOut" }, 0.7)
        .fromTo(heroEyebrow,
          { autoAlpha: 0, y: 24, rotationX: -26, transformPerspective: 1000 },
          { autoAlpha: 1, y: 0, rotationX: 0, duration: .72, ease: "power3.out" },
          .76
        )
        .fromTo(heroHeadline,
          { autoAlpha: 0, y: 58, z: -35, rotationX: -18, transformPerspective: 1200, transformOrigin: "0% 100%" },
          { autoAlpha: 1, y: 0, z: 0, rotationX: 0, duration: .9, ease: "power3.out" },
          .88
        );
    };

    pendingHeroIntro = revealScene;
    heroIntroTimeline = gsap.timeline({
      onComplete: () => {
        heroIntroTimeline = undefined;
        heroWordmarkReady = true;
        revealScene();
      }
    })
      .fromTo(
        heroBrandLockup,
        { autoAlpha: 0, y: 12, scale: 0.96 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.85, ease: "power3.out" },
        0.2
      )
      .fromTo(
        heroBrandName,
        { letterSpacing: ".18em" },
        { letterSpacing: ".08em", duration: 0.9, ease: "power2.out" },
        0.2
      );
    if (heroSceneReady) revealScene();

    return () => {
      if (pendingHeroIntro === revealScene) pendingHeroIntro = undefined;
      if (heroIntroTimeline) {
        heroIntroTimeline.kill();
        heroIntroTimeline = undefined;
      }
      if (heroRevealTimeline) {
        heroRevealTimeline.kill();
        heroRevealTimeline = undefined;
      }
    };
  }
);

renderCart();

const scrollCue = document.querySelector(".scroll-cue");
if (scrollCue) {
  const syncCue = () => scrollCue.classList.toggle("is-hidden", window.scrollY > 24);
  window.addEventListener("scroll", syncCue, { passive: true });
  syncCue();
}

/* opening film (covers the page until the 3D scene is ready) */
playFilmIntro({
  gsap,
  state: hero3DState,
  reduced: reducedMotion.matches,
  whenReady: new Promise((resolve) => {
    if (heroSceneReady) resolve();
    heroCanvasRoot.addEventListener("hero-scene-ready", resolve, { once: true });
    heroCanvasRoot.addEventListener("hero-scene-error", resolve, { once: true });
    window.setTimeout(resolve, 6500);
  })
});

initShop3D({ gsap, ScrollTrigger, reduced: reducedMotion.matches });
