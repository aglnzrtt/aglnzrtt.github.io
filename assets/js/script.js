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

  lanyard.addEventListener('click', () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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

document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initLanyard();
  initImageFallback();
  initPhotoCycle(document.getElementById('photoCycle'));
});
