document.documentElement.classList.add('js');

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
 * Lanyard: kartu digantung di tali, sudutnya disimulasikan sebagai pegas teredam.
 * - Selama kursor mouse di atas kartu, ada gaya pendorong pelan sehingga kartu terus berayun.
 * - Gerakan kursor ke samping ikut mendorong kartu.
 * - Saat kursor pergi, gaya pendorong hilang dan ayunan mereda sendiri.
 * - Tap / klik / Enter memberi satu dorongan (dipakai di layar sentuh).
 */
function initLanyard(button) {
  const swing = button && button.querySelector('.lanyard__swing');
  if (!swing) return;

  const STIFFNESS = 26; // makin besar makin cepat ayunan
  const DAMPING_HOVER = 1.6; // redaman selama di-hover
  const DAMPING_FREE = 2.6; // redaman setelah dilepas: berhenti dalam ~3 ayunan
  const DRIVE_DEG = 5; // amplitudo dorongan saat hover
  const DRIVE_PERIOD = 1.7; // detik per ayunan saat hover
  const MAX_DEG = 14;

  let angle = 0;
  let velocity = 0;
  let hovering = false;
  let lastPointerX = null;
  let lastTime = 0;
  let clock = 0;
  let frame = 0;

  function render() {
    swing.style.transform = Math.abs(angle) < 0.01 ? '' : `rotate(${angle.toFixed(3)}deg)`;
  }

  function step(now) {
    const dt = Math.min((now - lastTime) / 1000, 1 / 30);
    lastTime = now;
    clock += dt;

    const target = hovering ? DRIVE_DEG * Math.sin((clock * 2 * Math.PI) / DRIVE_PERIOD) : 0;
    const accel = STIFFNESS * (target - angle) - (hovering ? DAMPING_HOVER : DAMPING_FREE) * velocity;
    velocity += accel * dt;
    angle = Math.max(-MAX_DEG, Math.min(MAX_DEG, angle + velocity * dt));
    render();

    const resting = !hovering && Math.abs(angle) < 0.05 && Math.abs(velocity) < 0.05;
    if (resting) {
      angle = 0;
      velocity = 0;
      render();
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(step);
  }

  function wake() {
    if (prefersReducedMotion() || frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(step);
  }

  function push(degPerSecond) {
    if (prefersReducedMotion()) return;
    velocity = Math.max(-60, Math.min(60, velocity + degPerSecond));
    wake();
  }

  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    lastPointerX = event.clientX;
    wake();
  });

  button.addEventListener('pointermove', (event) => {
    if (!hovering) return;
    if (lastPointerX !== null) push((event.clientX - lastPointerX) * 0.35);
    lastPointerX = event.clientX;
  });

  button.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = false;
    lastPointerX = null;
  });

  button.addEventListener('click', () => {
    push(angle >= 0 ? 38 : -38);
  });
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
  initLanyard(document.getElementById('lanyard'));
  initImageFallback();
  initPhotoStack(document.getElementById('photoCycle'));

  const carousel = initCarousel(document.getElementById('carousel'));
  initFilter(document.getElementById('projectFilters'), (cat) => carousel.setCategory(cat));

  const certs = initCertificates(document.getElementById('certGrid'));
  initFilter(document.getElementById('certFilters'), (cat) => certs.setCategory(cat));
});
