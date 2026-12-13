/**
 * Roteador por hash (#/pagina?param=valor).
 * Funciona no GitHub Pages, Netlify e Vercel sem nenhuma configuração de servidor.
 * Cada página é um módulo com `export async function render(el, params)` que pode
 * devolver uma função de limpeza (chamada ao sair da página).
 */

export const ROUTES = {
  inicio: { title: 'Início', icon: 'home', load: () => import('./pages/home.js') },
  criar: { title: 'Criar pack', short: 'Criar', icon: 'hammer', load: () => import('./pages/creator.js') },
  'meus-packs': { title: 'Meus Packs', short: 'Packs', icon: 'box', load: () => import('./pages/mypacks.js') },
  biblioteca: { title: 'Biblioteca', icon: 'library', load: () => import('./pages/library.js') },
  preview: { title: 'Pré-visualização 3D', short: '3D', icon: 'cube', load: () => import('./pages/preview.js') },
  ajuda: { title: 'Ajuda', icon: 'help', load: () => import('./pages/help.js') },
  config: { title: 'Configurações', icon: 'settings', load: () => import('./pages/settings.js'), hidden: true },
};

let cleanup = null;
let renderToken = 0;

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const name = ROUTES[path] ? path : 'inicio';
  const params = Object.fromEntries(new URLSearchParams(query));
  return { name, params };
}

export function navigate(name, params = {}) {
  const q = new URLSearchParams(params).toString();
  const target = `#/${name}${q ? `?${q}` : ''}`;
  if (location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = target;
}

export async function renderRoute(appEl, onRouteChange) {
  const token = ++renderToken;
  const { name, params } = parseHash();
  const route = ROUTES[name];
  if (cleanup) {
    try { cleanup(); } catch { /* ignora */ }
    cleanup = null;
  }
  onRouteChange?.(name);
  document.title = `${route.title} — ForjaPack`;
  appEl.innerHTML = '<div class="spinner" role="status" aria-label="Carregando"></div>';
  try {
    const mod = await route.load();
    if (token !== renderToken) return; // o usuário já mudou de página
    appEl.innerHTML = '';
    const page = document.createElement('div');
    page.className = 'page';
    appEl.appendChild(page);
    const result = await mod.render(page, params);
    if (token !== renderToken) {
      if (typeof result === 'function') result();
      return;
    }
    cleanup = typeof result === 'function' ? result : null;
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  } catch (err) {
    console.error(err);
    appEl.innerHTML = `<div class="card"><h2>Ops, algo deu errado</h2><p class="muted">Não foi possível abrir esta página: ${String(err.message || err).replace(/</g, '&lt;')}</p><a class="btn" href="#/inicio">Voltar ao início</a></div>`;
  }
}
