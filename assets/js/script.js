document.documentElement.classList.add('js');

/*
 * Menu burger (tampil di layar sempit, diatur CSS). Tertutup saat link dipilih,
 * Escape, tap di luar header, atau layar melebar.
 */
function initMenu() {
  const header = document.querySelector('.site-header');
  const button = header && header.querySelector('.nav-toggle');
  const nav = header && header.querySelector('.site-nav');
  if (!button || !nav) return;

  const isOpen = () => button.getAttribute('aria-expanded') === 'true';

  function setOpen(open) {
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    header.classList.toggle('is-menu-open', open);
  }

  button.addEventListener('click', () => setOpen(!isOpen()));

  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return;
    setOpen(false);
    button.focus();
  });

  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !header.contains(event.target)) setOpen(false);
  });

  window.matchMedia('(max-width: 900px)').addEventListener('change', (event) => {
    if (!event.matches) setOpen(false);
  });
}

function initNav() {
  const navLinks = Array.from(document.querySelectorAll('.site-nav a[href^="#"]'));
  if (!navLinks.length) return;

  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  function setActive(id) {
    for (const link of navLinks) {
      if (link.getAttribute('href') === `#${id}`) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  }

  function updateFromScroll() {
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      setActive(sections[sections.length - 1].id);
      return;
    }
    const threshold = window.innerHeight * 0.65;
    let current = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= threshold) {
        current = section;
      }
    }
    if (current) {
      setActive(current.id);
    }
  }

  let ticking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        updateFromScroll();
        ticking = false;
      });
    },
    { passive: true }
  );

  for (const link of navLinks) {
    link.addEventListener('click', () => {
      const targetId = link.getAttribute('href').slice(1);
      setActive(targetId);
    });
  }

  updateFromScroll();
}

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/*
 * Lanyard: simulasi Verlet sederhana.
 * - Tali = rantai titik ringan dari jangkar di atas sampai tepi atas kartu.
 * - Kartu = dua titik berat (atas & bawah) dengan jarak tetap, jadi bisa berputar.
 * - Kartu bisa digenggam dan diseret; saat dilepas momentumnya tersisa sehingga berayun.
 * - Selama kursor di atas kartu ada dorongan pelan supaya kartu terus bergoyang,
 *   dan gerakan kursor ikut mendorong kartu.
 */
function initLanyard(button) {
  const swing = button && button.querySelector('.lanyard__swing');
  const card = button && button.querySelector('.lanyard__card');
  if (!swing || !card) return;

  const SEGMENTS = 10;
  const STEP = 1 / 120; // detik per langkah simulasi
  const GRAVITY = 4200; // px/s^2
  const DAMPING = 0.985; // sisa kecepatan kartu per langkah
  const ROPE_DAMPING = 0.95; // tali lebih cepat tenang supaya tidak menggulung
  const ITERATIONS = 14;
  const ROPE_INV_MASS = 1;
  const CARD_INV_MASS = 0.15;
  const HOVER_DRIVE = 320; // px/s^2 dorongan selama hover
  const BEND = 0.6; // kekakuan tekuk tali (0 = benang, 1 = batang)

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'lanyard__rope');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  svg.appendChild(path);
  swing.insertBefore(svg, card);
  button.classList.add('is-live');

  let pts = []; // {x, y, px, py, w}
  let segLen = 0;
  let cardW = 0;
  let cardH = 0;
  let anchorX = 0;
  let ropeLen = 0;
  let hovering = false;
  let grab = null; // {id, t, x, y, moved, startX, startY}
  let suppressClick = false;
  let clock = 0;
  let acc = 0;
  let last = 0;
  let frame = 0;

  const reduced = () => prefersReducedMotion();
  const top = () => pts[SEGMENTS];
  const bottom = () => pts[SEGMENTS + 1];

  function build() {
    cardW = card.offsetWidth;
    cardH = card.offsetHeight;
    ropeLen = button.offsetHeight - cardH;
    anchorX = button.offsetWidth / 2;
    segLen = ropeLen / SEGMENTS;
    pts = [];
    for (let i = 0; i <= SEGMENTS; i += 1) {
      const y = i * segLen;
      pts.push({ x: anchorX, y, px: anchorX, py: y, w: i === 0 ? 0 : ROPE_INV_MASS });
    }
    top().w = CARD_INV_MASS;
    pts.push({ x: anchorX, y: ropeLen + cardH, px: anchorX, py: ropeLen + cardH, w: CARD_INV_MASS });
    render();
  }

  // Jaga jarak titik i dan i+2 agar tali tidak menekuk tajam seperti benang.
  function solveBend(a, b, length) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    if (dist >= length) return;
    const total = a.w + b.w;
    if (!total) return;
    const diff = ((dist - length) / dist / total) * BEND;
    a.x += dx * diff * a.w;
    a.y += dy * diff * a.w;
    b.x -= dx * diff * b.w;
    b.y -= dy * diff * b.w;
  }

  function solveDistance(a, b, length) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const total = a.w + b.w;
    if (!total) return;
    const diff = (dist - length) / dist / total;
    a.x += dx * diff * a.w;
    a.y += dy * diff * a.w;
    b.x -= dx * diff * b.w;
    b.y -= dy * diff * b.w;
  }

  // Titik genggam G = T + t (B - T) dipaksa ke posisi kursor; T dan B dikoreksi
  // sebanding dengan t sehingga kartu bisa berputar di sekitar titik genggam.
  function solveGrab() {
    const T = top();
    const B = bottom();
    const t = grab.t;
    const gx = T.x + (B.x - T.x) * t;
    const gy = T.y + (B.y - T.y) * t;
    const s = (1 - t) * (1 - t) + t * t;
    const dx = (grab.x - gx) / s;
    const dy = (grab.y - gy) / s;
    T.x += dx * (1 - t);
    T.y += dy * (1 - t);
    B.x += dx * t;
    B.y += dy * t;
  }

  function simulate(dt) {
    clock += dt;
    const omega = Math.sqrt(GRAVITY / (ropeLen + cardH * 0.6));
    const drive = hovering && !grab && !reduced() ? HOVER_DRIVE * Math.sin(clock * omega) : 0;
    for (let i = 1; i < pts.length; i += 1) {
      const p = pts[i];
      const damping = p.w === ROPE_INV_MASS ? ROPE_DAMPING : DAMPING;
      const vx = (p.x - p.px) * damping;
      const vy = (p.y - p.py) * damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + (i === SEGMENTS + 1 ? drive : 0) * dt * dt;
      p.y += vy + GRAVITY * dt * dt;
    }
    for (let k = 0; k < ITERATIONS; k += 1) {
      for (let i = 0; i < SEGMENTS; i += 1) solveDistance(pts[i], pts[i + 1], segLen);
      for (let i = 0; i < SEGMENTS - 1; i += 1) solveBend(pts[i], pts[i + 2], segLen * 1.9);
      solveDistance(top(), bottom(), cardH);
      if (grab) solveGrab();
    }
    // Lintasan terakhir dari jangkar ke bawah: tali boleh kendur, tapi tidak boleh melar.
    for (let i = 1; i <= SEGMENTS; i += 1) {
      const a = pts[i - 1];
      const p = pts[i];
      const dist = Math.hypot(p.x - a.x, p.y - a.y);
      if (dist > segLen) {
        p.x = a.x + ((p.x - a.x) / dist) * segLen;
        p.y = a.y + ((p.y - a.y) / dist) * segLen;
      }
    }
    if (!grab) solveDistance({ ...top(), w: 0 }, bottom(), cardH);
  }

  function cardAngle() {
    const T = top();
    const B = bottom();
    return Math.atan2(-(B.x - T.x), B.y - T.y);
  }

  function render() {
    const T = top();
    const deg = (cardAngle() * 180) / Math.PI;
    card.style.transform = `translate(${(T.x - cardW / 2).toFixed(2)}px, ${T.y.toFixed(2)}px) rotate(${deg.toFixed(3)}deg)`;
    // tali halus: kurva kuadratik melalui titik tengah antar titik
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < SEGMENTS; i += 1) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    d += ` L ${T.x.toFixed(1)} ${T.y.toFixed(1)}`;
    // ujung tali diteruskan ke balik kartu (searah sumbu kartu) supaya tali
    // tetap terlihat menyambung ke tepi kartu walau kartu miring tajam
    const B = bottom();
    const len = Math.hypot(B.x - T.x, B.y - T.y) || 1;
    const tuck = cardH * 0.06;
    d += ` L ${(T.x + ((B.x - T.x) / len) * tuck).toFixed(1)} ${(T.y + ((B.y - T.y) / len) * tuck).toFixed(1)}`;
    path.setAttribute('d', d);
  }

  function energy() {
    let e = 0;
    for (let i = 1; i < pts.length; i += 1) {
      e += Math.abs(pts[i].x - pts[i].px) + Math.abs(pts[i].y - pts[i].py);
    }
    return e;
  }

  function atRest() {
    return !hovering && !grab && energy() < 0.02 && Math.abs(cardAngle()) < 0.002;
  }

  function tick(now) {
    acc += Math.min((now - last) / 1000, 0.05);
    last = now;
    while (acc >= STEP) {
      simulate(STEP);
      acc -= STEP;
    }
    if (atRest()) {
      build(); // kembali tepat ke posisi menggantung
      frame = 0;
      return;
    }
    render();
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    acc = 0;
    frame = requestAnimationFrame(tick);
  }

  // dorong kartu ke samping (px per langkah)
  function nudge(vx) {
    if (reduced()) return;
    for (const p of [top(), bottom()]) p.px -= vx;
    wake();
  }

  function localPoint(event) {
    const rect = button.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, rect };
  }

  // batasi target agar tali tidak melar dan kartu tetap di dalam layar
  function clampTarget(x, y, t, rect) {
    const reach = ropeLen + cardH * t;
    const dx = x - anchorX;
    const dy = y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach) {
      x = anchorX + (dx / dist) * reach;
      y = (dy / dist) * reach;
    }
    const minX = -rect.left + cardW / 2;
    const maxX = document.documentElement.clientWidth - rect.left - cardW / 2;
    return { x: Math.min(Math.max(x, minX), maxX), y };
  }

  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse' || reduced()) return;
    hovering = true;
    wake();
  });

  button.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = false;
  });

  button.addEventListener('pointermove', (event) => {
    if (grab || !hovering) return;
    nudge(event.movementX * 0.12);
  });

  card.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const { x, y } = localPoint(event);
    const T = top();
    const B = bottom();
    const vx = B.x - T.x;
    const vy = B.y - T.y;
    const t = Math.min(0.95, Math.max(0.05, ((x - T.x) * vx + (y - T.y) * vy) / (vx * vx + vy * vy)));
    grab = { id: event.pointerId, t, x, y, moved: false, startX: event.clientX, startY: event.clientY };
    card.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  card.addEventListener('pointermove', (event) => {
    if (!grab || event.pointerId !== grab.id) return;
    if (!grab.moved && Math.hypot(event.clientX - grab.startX, event.clientY - grab.startY) < 4) return;
    if (!grab.moved) {
      grab.moved = true;
      button.classList.add('is-grabbing');
    }
    const { x, y, rect } = localPoint(event);
    const target = clampTarget(x, y, grab.t, rect);
    grab.x = target.x;
    grab.y = target.y;
    wake();
  });

  function release(event) {
    if (!grab || event.pointerId !== grab.id) return;
    if (grab.moved) suppressClick = true;
    grab = null;
    button.classList.remove('is-grabbing');
    if (reduced()) {
      build();
      return;
    }
    wake();
  }

  card.addEventListener('pointerup', release);
  card.addEventListener('pointercancel', release);

  button.addEventListener('click', () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    nudge(cardAngle() >= 0 ? -5 : 5);
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (!grab) build();
    }, 120);
  });

  build();
}

/*
 * Animasi masuk per section: elemen ber-[data-anim] muncul berurutan saat terlihat,
 * dan diputar ulang setelah section-nya sepenuhnya keluar layar.
 * Isi hanya disembunyikan kalau script ini jalan (kelas .anim-ready), sehingga tanpa
 * JavaScript, tanpa IntersectionObserver, atau saat reduced motion semua langsung tampil.
 */
function initSectionAnimations() {
  if (!('IntersectionObserver' in window) || prefersReducedMotion()) return;
  const items = Array.from(document.querySelectorAll('main [data-anim]'));
  const sections = Array.from(document.querySelectorAll('main .section'));
  const header = document.querySelector('.site-header');
  if (!items.length) return;

  // area di balik header tidak dihitung sebagai "terlihat"
  const top = (header ? header.offsetHeight : 0) + 24;

  function reveal(list) {
    list
      .filter((el) => !el.classList.contains('is-in'))
      .forEach((el, i) => {
        el.style.setProperty('--anim-i', Math.min(i, 6));
        el.classList.add('is-in');
      });
  }

  const enter = new IntersectionObserver(
    (entries) => reveal(entries.filter((e) => e.isIntersecting).map((e) => e.target)),
    { rootMargin: `-${top}px 0px -10% 0px` }
  );

  const leave = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) continue;
        for (const el of entry.target.querySelectorAll('[data-anim]')) el.classList.remove('is-in');
      }
    },
    { rootMargin: `-${top}px 0px 0px 0px` }
  );

  document.documentElement.classList.add('anim-ready');
  // yang sudah ada di layar saat dibuka langsung diputar, termasuk yang mepet tepi bawah
  reveal(
    items.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > top;
    })
  );
  items.forEach((el) => enter.observe(el));
  sections.forEach((section) => leave.observe(section));
}

/*
 * Nama di Home diketik sekali saat halaman pertama dibuka.
 * Seluruh teks tetap ada di layout (bagian yang belum diketik hanya disembunyikan),
 * jadi tidak ada elemen yang bergeser. Setelah selesai markup dikembalikan semula.
 */
function initTypedName(el) {
  if (!el || prefersReducedMotion()) return;
  const text = el.textContent;
  const START = 350; // ms, memberi waktu sapaan muncul dulu
  const PER_CHAR = 110;
  const CARET_LINGER = 1400;

  const done = document.createElement('span');
  const caret = document.createElement('span');
  const rest = document.createElement('span');
  caret.className = 'type-caret';
  caret.setAttribute('aria-hidden', 'true');
  rest.className = 'type-rest';
  rest.textContent = text;

  el.setAttribute('aria-label', text);
  el.replaceChildren(done, caret, rest);

  let count = 0;
  function type() {
    count += 1;
    done.textContent = text.slice(0, count);
    rest.textContent = text.slice(count);
    if (count < text.length) {
      window.setTimeout(type, PER_CHAR);
      return;
    }
    window.setTimeout(() => {
      el.textContent = text;
      el.removeAttribute('aria-label');
    }, CARET_LINGER);
  }

  window.setTimeout(type, START);
}

function initImageFallback() {
  const images = document.querySelectorAll('img');
  for (const img of images) {
    const parent = img.parentElement;
    if (!parent) continue;

    const syncState = () => {
      const isHidden = img.hidden;
      const isBroken = img.complete && img.naturalWidth === 0;
      img.classList.toggle('is-broken', isBroken);
      if (!isHidden) {
        parent.classList.toggle('has-broken-image', isBroken);
      }
    };

    img.addEventListener('error', syncState);
    img.addEventListener('load', syncState);
    syncState();
  }
}

/*
 * Tumpukan foto About. Kartu depan (data-pos="0") bisa:
 * - diseret ke kiri/kanan; lewat ambang, kartu terlempar lalu pindah ke belakang tumpukan
 * - diklik / Enter / Space / panah untuk ganti foto tanpa menyeret
 */
function initPhotoStack(stack) {
  if (!stack) return;
  const cards = Array.from(stack.querySelectorAll('.photo-card'));
  const counter = document.getElementById('photoCount');
  if (!cards.length) return;

  const total = cards.length;
  let order = cards.slice(); // order[0] = kartu depan
  let shown = 0; // indeks foto asli yang sedang di depan, untuk penghitung
  let drag = null;
  let suppressClick = false;
  const flyTimers = new Map();

  function settle(card) {
    window.clearTimeout(flyTimers.get(card));
    flyTimers.delete(card);
    card.style.zIndex = '';
    card.style.transform = '';
  }

  function layout() {
    order.forEach((card, pos) => {
      card.dataset.pos = String(pos);
      card.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
    });
    if (counter) counter.textContent = `${shown + 1} / ${total}`;
  }

  function advance(direction) {
    const front = order[0];
    const flyX = direction < 0 ? -130 : 130;

    order = order.slice(1).concat(front);
    shown = (shown + 1) % total;
    // kartu yang baru maju ke depan mungkin masih dalam lemparan sebelumnya
    settle(order[0]);
    layout();

    if (prefersReducedMotion()) {
      front.style.transform = '';
      return;
    }
    // Lempar kartu lama keluar dulu, baru biarkan CSS menaruhnya di belakang.
    // posisi awal lemparan = posisi terakhir saat diseret (atau posisi depan)
    front.style.transition = 'none';
    if (!front.style.transform) front.style.transform = 'translateX(0) rotate(0deg)';
    front.style.zIndex = '4';
    void front.offsetWidth;
    front.style.transition = '';
    front.style.transform = `translateX(${flyX}%) rotate(${direction < 0 ? -14 : 14}deg)`;
    window.clearTimeout(flyTimers.get(front));
    flyTimers.set(front, window.setTimeout(() => settle(front), 260));
  }

  stack.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const card = order[0];
    drag = { card, id: event.pointerId, startX: event.clientX, startY: event.clientY, dx: 0, lastX: event.clientX, lastT: event.timeStamp, vx: 0, moved: false };
  });

  stack.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      // gerakan dominan vertikal di layar sentuh = scroll halaman, bukan seret
      if (event.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx)) {
        drag = null;
        return;
      }
      drag.moved = true;
      drag.card.classList.add('is-dragging');
      stack.setPointerCapture(drag.id);
    }
    const dt = Math.max(event.timeStamp - drag.lastT, 1);
    drag.vx = (event.clientX - drag.lastX) / dt;
    drag.lastX = event.clientX;
    drag.lastT = event.timeStamp;
    drag.dx = dx;
    drag.card.style.transform = `translate(${dx}px, ${dy * 0.15}px) rotate(${dx * 0.06}deg)`;
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const current = drag;
    current.card.classList.remove('is-dragging');
    if (current.moved) {
      suppressClick = true;
      const width = stack.getBoundingClientRect().width;
      const farEnough = Math.abs(current.dx) > width * 0.22;
      const flicked = Math.abs(current.vx) > 0.6 && Math.abs(current.dx) > 30;
      if (farEnough || flicked) {
        advance(current.dx < 0 ? -1 : 1);
      } else {
        current.card.style.transform = '';
      }
    }
    drag = null;
  }

  stack.addEventListener('pointerup', endDrag);
  stack.addEventListener('pointercancel', (event) => {
    if (drag && event.pointerId === drag.id) {
      drag.card.classList.remove('is-dragging');
      drag.card.style.transform = '';
      drag = null;
    }
  });

  stack.addEventListener('click', () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    advance(1);
  });

  stack.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      advance(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  layout();
}

/*
 * Galeri layar di halaman detail proyek. Tanpa JavaScript semua layar tampil
 * bertumpuk; dengan JavaScript satu layar tampil dan sisanya dipilih lewat
 * thumbnail, tombol sebelumnya/berikutnya, atau panah kiri/kanan.
 */
function initGallery(root) {
  if (!root) return;
  const shots = Array.from(root.querySelectorAll('.shot'));
  if (shots.length < 2) return;

  const nav = document.createElement('div');
  nav.className = 'gallery__nav';
  const strip = document.createElement('div');
  strip.className = 'gallery__thumbs';
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Choose a screen');
  const status = document.createElement('p');
  status.className = 'sr-only';
  status.setAttribute('aria-live', 'polite');

  function arrow(direction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `gallery__btn gallery__btn--${direction}`;
    btn.setAttribute('aria-label', direction === 'prev' ? 'Previous screen' : 'Next screen');
    const tri = document.createElement('span');
    tri.className = `carousel-tri carousel-tri--${direction}`;
    tri.setAttribute('aria-hidden', 'true');
    btn.appendChild(tri);
    return btn;
  }
  const prev = arrow('prev');
  const next = arrow('next');

  const thumbs = shots.map((shot, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gallery__thumb';
    btn.setAttribute('aria-label', shot.dataset.title);
    const img = document.createElement('img');
    const main = shot.querySelector('img');
    img.src = main.getAttribute('src').replace(/\/([^/]+)$/, '/thumbs/$1');
    img.alt = '';
    img.width = 320;
    img.height = Math.round((320 * main.height) / main.width) || 180;
    img.loading = 'lazy';
    btn.appendChild(img);
    btn.addEventListener('click', () => show(i));
    strip.appendChild(btn);
    return btn;
  });

  nav.append(prev, strip, next);
  root.append(nav, status);
  root.classList.add('is-enhanced');

  let current = -1;
  function show(i, { focus = false } = {}) {
    const index = (i + shots.length) % shots.length;
    const first = current === -1;
    current = index;
    shots.forEach((shot, n) => {
      shot.hidden = n !== index;
    });
    thumbs.forEach((btn, n) => {
      btn.setAttribute('aria-pressed', n === index ? 'true' : 'false');
      btn.tabIndex = n === index ? 0 : -1;
    });
    const btn = thumbs[index];
    strip.scrollTo({
      left: btn.offsetLeft - (strip.clientWidth - btn.offsetWidth) / 2,
      behavior: first || prefersReducedMotion() ? 'auto' : 'smooth',
    });
    if (focus) btn.focus();
    status.textContent = first ? '' : `${shots[index].dataset.title}, ${index + 1} of ${shots.length}`;
  }

  prev.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  strip.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      show(current + 1, { focus: true });
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      show(current - 1, { focus: true });
    } else if (event.key === 'Home') {
      event.preventDefault();
      show(0, { focus: true });
    } else if (event.key === 'End') {
      event.preventDefault();
      show(shots.length - 1, { focus: true });
    }
  });

  show(0);
}

function initFilter(group, onChange) {
  if (!group) return;
  const buttons = Array.from(group.querySelectorAll('[data-filter]'));
  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const category = btn.dataset.filter || 'all';
      for (const b of buttons) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      }
      onChange(category);
    });
  }
}

function initCarousel(root) {
  if (!root) return { setCategory() {} };
  const prevBtn = root.querySelector('[data-prev]');
  const nextBtn = root.querySelector('[data-next]');
  const emptyEl = root.querySelector('[data-empty]');

  let currentCategory = 'all';
  let index = 0;

  function getMatching() {
    const cards = Array.from(root.querySelectorAll('.project-card[data-category]'));
    return {
      all: cards,
      matching: cards.filter(
        (c) => currentCategory === 'all' || c.dataset.category === currentCategory
      ),
    };
  }

  function render(direction) {
    const { all, matching } = getMatching();
    if (index >= matching.length) index = 0;

    for (const card of all) {
      card.hidden = true;
      card.removeAttribute('data-dir');
    }

    if (matching.length > 0) {
      const active = matching[index];
      if (direction) {
        active.setAttribute('data-dir', direction);
      }
      active.hidden = false;
    }

    if (emptyEl) {
      emptyEl.hidden = matching.length > 0;
    }

    const disableNav = matching.length <= 1;
    if (prevBtn) prevBtn.disabled = disableNav;
    if (nextBtn) nextBtn.disabled = disableNav;
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const { matching } = getMatching();
      if (matching.length <= 1) return;
      index = (index - 1 + matching.length) % matching.length;
      render('prev');
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const { matching } = getMatching();
      if (matching.length <= 1) return;
      index = (index + 1) % matching.length;
      render('next');
    });
  }

  render('');

  // ?project=<slug> (dipakai tautan "kembali" dari halaman detail) membuka kartu itu
  const wanted = new URLSearchParams(window.location.search).get('project');
  if (wanted) {
    const at = getMatching().matching.findIndex((c) => c.dataset.slug === wanted);
    if (at > 0) {
      index = at;
      render('');
    }
  }

  return {
    setCategory(category) {
      currentCategory = category || 'all';
      index = 0;
      render('next');
    },
  };
}

function initCertificates(root) {
  if (!root) return { setCategory() {} };
  const emptyEl = root.querySelector('[data-empty]');

  function render(category) {
    const cards = Array.from(root.querySelectorAll('.cert-card[data-category]'));
    let visibleCount = 0;
    for (const card of cards) {
      const match = category === 'all' || card.dataset.category === category;
      card.hidden = !match;
      if (match) visibleCount += 1;
    }
    if (emptyEl) {
      emptyEl.hidden = visibleCount > 0;
    }
  }

  render('all');

  return {
    setCategory(category) {
      render(category || 'all');
    },
  };
}

document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initMenu();
  initGallery(document.getElementById('gallery'));
  initSectionAnimations();
  initTypedName(document.querySelector('.home-name'));
  initLanyard(document.getElementById('lanyard'));
  initImageFallback();
  initPhotoStack(document.getElementById('photoCycle'));

  const carousel = initCarousel(document.getElementById('carousel'));
  initFilter(document.getElementById('projectFilters'), (cat) => carousel.setCategory(cat));

  const certs = initCertificates(document.getElementById('certGrid'));
  initFilter(document.getElementById('certFilters'), (cat) => certs.setCategory(cat));
});
