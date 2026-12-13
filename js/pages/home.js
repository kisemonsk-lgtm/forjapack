/**
 * Página inicial: apresentação, botão "Criar pack", exemplos prontos e como funciona.
 */
import { EXAMPLE_PACKS } from '../data/examples.js';
import { esc, fmtDate } from '../ui/dom.js';
import { icon, hydrateIcons } from '../ui/icons.js';
import { listPacks } from '../state/storage.js';
import { navigate } from '../router.js';
import { LOADER_NAMES } from '../services/planner.js';

const FEATURES = [
  { ic: 'sparkles', t: 'Plano feito por IA', d: 'Descreva o pack em português. A IA (ou o planejador automático) escolhe mods, addons e o que criar do zero.' },
  { ic: 'shield', t: 'Tudo verificado', d: 'Versão, loader, dependências, conflitos conhecidos e licenças conferidos direto no Modrinth e no CurseForge.' },
  { ic: 'wand', t: 'Conteúdo novo', d: 'Itens, blocos, criaturas, receitas e scripts com texturas pixel art e modelos 3D editáveis.' },
  { ic: 'download', t: 'Pronto para jogar', d: '.mrpack, CurseForge, perfil de launcher, .mcaddon e .mcpack — com LEIA-ME de instalação.' },
];

function editionTags(p) {
  const ed = p.edition === 'java'
    ? `<span class="tag tag--java">${icon('coffee')}Java</span>`
    : `<span class="tag tag--bedrock">${icon('phone')}Bedrock</span>`;
  const loader = p.edition === 'java' && p.loader ? `<span class="tag">${esc(LOADER_NAMES[p.loader] || p.loader)}</span>` : '';
  return `${ed}<span class="tag">${esc(p.versionName || p.version)}</span>${loader}`;
}

const HERO_ART = `
<svg class="cube-stack float" viewBox="0 0 320 320" aria-hidden="true">
  <defs>
    <linearGradient id="hg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset="1" stop-color="#059669"/></linearGradient>
    <linearGradient id="hg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a444c"/><stop offset="1" stop-color="#1c2226"/></linearGradient>
  </defs>
  <g transform="translate(160 58)">
    <path d="M0 0 L88 44 L0 88 L-88 44 Z" fill="#6ee7b7"/>
    <path d="M-88 44 L0 88 L0 188 L-88 144 Z" fill="url(#hg1)"/>
    <path d="M88 44 L0 88 L0 188 L88 144 Z" fill="#047857"/>
    <path d="M-44 66 L0 88 L0 138 L-44 116 Z" fill="#a7f3d0" opacity=".25"/>
    <path d="M20 98 L56 80 L56 108 L20 126 Z" fill="#d1fae5" opacity=".18"/>
  </g>
  <g transform="translate(160 236)">
    <path d="M-118 0 L118 0 L96 22 L-96 22 Z" fill="url(#hg2)"/>
    <path d="M-60 22 L60 22 L48 52 L-48 52 Z" fill="#2a3238"/>
    <path d="M-92 52 L92 52 L92 66 L-92 66 Z" fill="#20262b"/>
  </g>
  <g fill="#fbbf24">
    <rect x="58" y="80" width="8" height="8" opacity=".9"/><rect x="250" y="120" width="6" height="6"/><rect x="270" y="60" width="5" height="5" opacity=".7"/>
    <rect x="40" y="170" width="5" height="5" opacity=".6"/>
  </g>
</svg>`;

export async function render(el) {
  el.innerHTML = `
    <section class="hero">
      <div>
        <div class="hero__badges">
          <span class="tag tag--java">${icon('coffee')}Java · Forge · NeoForge · Fabric</span>
          <span class="tag tag--bedrock">${icon('phone')}Bedrock / PE</span>
          <span class="tag tag--ok">${icon('heart')}Grátis, sem cadastro</span>
        </div>
        <h1>Descreva o pack. <em>O ForjaPack monta.</em></h1>
        <p class="lead">Modpacks para Minecraft Java e addonpacks para Bedrock a partir da edição, da versão e de uma descrição do que você quer.
          Mods prontos verificados, conteúdo criado do zero e arquivos prontos para importar.</p>
        <div class="hero__actions">
          <a class="btn btn--primary btn--lg" href="#/criar">${icon('hammer')}Criar pack</a>
          <a class="btn btn--lg" href="#exemplos" data-scroll="exemplos">${icon('sparkles')}Ver exemplos</a>
        </div>
      </div>
      <div class="hero__art">${HERO_ART}</div>
    </section>

    <section class="features">
      ${FEATURES.map((f) => `<div class="feature"><div class="ic">${icon(f.ic)}</div><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></div>`).join('')}
    </section>

    <div data-recent></div>

    <div class="section-title" id="exemplos">
      <div><h2>Packs de exemplo</h2><p class="muted" style="margin:4px 0 0">Clique para abrir no criador já preenchido.</p></div>
    </div>
    <section class="examples">
      ${EXAMPLE_PACKS.map((p, i) => `
        <article class="example">
          <div class="row" style="justify-content:space-between;align-items:center">
            <span class="emoji-art" aria-hidden="true">${p.emoji}</span>
            <div class="example__top">${editionTags(p)}</div>
          </div>
          <h3>${esc(p.name)}</h3>
          <p>${esc(p.description)}</p>
          <button class="btn btn--sm" data-example="${i}">${icon('wand')}Usar este exemplo</button>
        </article>`).join('')}
    </section>

    <div class="section-title"><h2>Como funciona</h2></div>
    <ol class="howto">
      <li><h4>Escolha</h4><p>Edição (Java ou Bedrock), versão e, no Java, o loader.</p></li>
      <li><h4>Descreva</h4><p>Conte em poucas frases o pack que você imagina.</p></li>
      <li><h4>Revise o plano</h4><p>Aprove, remova ou troque mods, addons e criações.</p></li>
      <li><h4>Baixe e jogue</h4><p>Exporte no formato do seu launcher ou do Minecraft Bedrock.</p></li>
    </ol>`;
  hydrateIcons(el);

  el.querySelectorAll('[data-example]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('criar', { exemplo: btn.dataset.example }));
  });
  el.querySelector('[data-scroll]')?.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('exemplos')?.scrollIntoView({ behavior: 'smooth' });
  });

  // Packs recentes (se houver).
  try {
    const packs = (await listPacks()).slice(0, 3);
    if (!packs.length) return;
    const box = el.querySelector('[data-recent]');
    box.innerHTML = `
      <div class="section-title"><h2>Continuar de onde parou</h2><a class="btn btn--ghost btn--sm" href="#/meus-packs">Ver todos ${icon('chevronRight')}</a></div>
      <div class="packs-grid">
        ${packs.map((p) => `
          <article class="pack-card">
            <div class="meta">${editionTags(p)}</div>
            <h3>${esc(p.name)}</h3>
            <p>${esc(p.plan?.summary || p.description || '')}</p>
            <small class="muted">Atualizado em ${esc(fmtDate(p.updatedAt))}</small>
            <div class="actions"><a class="btn btn--sm btn--primary" href="#/criar?id=${encodeURIComponent(p.id)}">${icon('edit')}Abrir</a></div>
          </article>`).join('')}
      </div>`;
    hydrateIcons(box);
  } catch {
    /* sem packs salvos */
  }
}
