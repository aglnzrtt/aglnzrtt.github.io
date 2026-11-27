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

function initLanyard() {
  const lanyard = document.getElementById('lanyard');
  const swingEl = lanyard ? lanyard.querySelector('.lanyard__swing') : null;
  if (!lanyard || !swingEl) return;

  const reducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  lanyard.addEventListener('mousemove', (event) => {
    if (reducedMotion()) return;
    const rect = lanyard.getBoundingClientRect();
    const normX = ((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2));
    const clamped = Math.max(-1, Math.min(1, normX));
    // Cursor from left (-1) pushes card right (+6deg)
    lanyard.style.setProperty('--tilt', `${(-clamped * 6).toFixed(2)}deg`);
  });

  lanyard.addEventListener('mouseleave', () => {
    lanyard.style.setProperty('--tilt', '0deg');
  });

  lanyard.addEventListener('click', () => {
    const flipped = lanyard.classList.toggle('is-flipped');
    lanyard.setAttribute('aria-pressed', flipped ? 'true' : 'false');
    if (reducedMotion()) return;
    lanyard.classList.remove('is-swinging');
    void lanyard.offsetWidth;
    lanyard.classList.add('is-swinging');
  });

  swingEl.addEventListener('animationend', (event) => {
    if (event.animationName === 'swing') {
      lanyard.classList.remove('is-swinging');
    }
  });
}

function initSectionReveal() {
  const sections = Array.from(document.querySelectorAll('main .section'));
  if (!sections.length) return;

  const revealVisible = () => {
    for (const section of sections) {
      if (section.getBoundingClientRect().top < window.innerHeight * 0.95) {
        section.classList.add('is-visible');
      }
    }
  };

  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const s of sections) s.classList.add('is-visible');
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.02 }
  );

  for (const section of sections) {
    observer.observe(section);
  }

  window.addEventListener('scroll', revealVisible, { passive: true });
  window.addEventListener('hashchange', revealVisible);
  revealVisible();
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

function initPhotoCycle(button) {
  if (!button) return;
  const imgs = Array.from(button.querySelectorAll('img'));
  const counter = document.getElementById('photoCount');
  if (!imgs.length) return;

  let index = imgs.findIndex((img) => !img.hidden);
  if (index < 0) index = 0;

  function render() {
    imgs.forEach((img, i) => {
      img.hidden = i !== index;
    });
    const activeImg = imgs[index];
    const isBroken = activeImg.complete && activeImg.naturalWidth === 0;
    activeImg.classList.toggle('is-broken', isBroken);
    button.classList.toggle('has-broken-image', isBroken);
    if (counter) {
      counter.textContent = `${index + 1} / ${imgs.length}`;
    }
  }

  button.addEventListener('click', () => {
    index = (index + 1) % imgs.length;
    render();
  });

  render();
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
  initLanyard();
  initSectionReveal();
  initImageFallback();
  initPhotoCycle(document.getElementById('photoCycle'));

  const carousel = initCarousel(document.getElementById('carousel'));
  initFilter(document.getElementById('projectFilters'), (cat) => carousel.setCategory(cat));

  const certs = initCertificates(document.getElementById('certGrid'));
  initFilter(document.getElementById('certFilters'), (cat) => certs.setCategory(cat));
});
