/**
 * ForjaPack — ponto de entrada.
 * Monta a navegação, liga o roteador e mostra a página atual.
 */
import { ROUTES, renderRoute } from './router.js';
import { icon, hydrateIcons } from './ui/icons.js';

const app = document.getElementById('app');
const nav = document.querySelector('[data-nav]');
const bottom = document.querySelector('[data-bottomnav]');

function buildNav() {
  const entries = Object.entries(ROUTES).filter(([, r]) => !r.hidden);
  nav.innerHTML = entries
    .map(([key, r]) => `<a href="#/${key}" data-route-link="${key}">${icon(r.icon)}<span>${r.title === 'Pré-visualização 3D' ? 'Prévia 3D' : r.title}</span></a>`)
    .join('');
  bottom.innerHTML = entries
    .map(([key, r]) => `<a href="#/${key}" data-route-link="${key}">${icon(r.icon)}<span>${r.short || r.title}</span></a>`)
    .join('');
  hydrateIcons(document);
}

function markActive(name) {
  document.querySelectorAll('[data-route-link]').forEach((a) => {
    const active = a.getAttribute('data-route-link') === name;
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

buildNav();
window.addEventListener('hashchange', () => renderRoute(app, markActive));
renderRoute(app, markActive);
