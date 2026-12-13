/**
 * Utilitários de interface: escape de HTML, formatação, toasts, modais e download.
 */
import { icon } from './icons.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Escapa texto para inserir com segurança em HTML. */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Só permite links http(s) — evita "javascript:" vindo de APIs externas. */
export function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '#';
  } catch {
    return '#';
  }
}

const nfCompact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const nf = new Intl.NumberFormat('pt-BR');
export const fmtCompact = (n) => nfCompact.format(Number(n) || 0);
export const fmtNumber = (n) => nf.format(Number(n) || 0);
export function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return '';
  }
}
export function fmtBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** Mostra uma notificação temporária. type: ok | error | warn */
export function toast(message, type = 'ok', ms = 4200) {
  const box = document.querySelector('[data-toasts]');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast--error' : type === 'warn' ? 'toast--warn' : ''}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'warn' ? 'info' : 'check')}<div>${esc(message)}</div>`;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/**
 * Abre um modal. Retorna { el, close }.
 * actions: [{ label, kind: 'primary'|'danger'|'ghost', onClick(close) }]
 */
export function openModal({ title, body = '', actions = [], wide = false, onClose } = {}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${wide ? 'modal--wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal__head">
        <h3>${esc(title)}</h3>
        <button class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button>
      </div>
      <div class="modal__body"></div>
      ${actions.length ? '<div class="modal__foot"></div>' : ''}
    </div>`;
  const bodyEl = backdrop.querySelector('.modal__body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.appendChild(body);

  const previouslyFocused = document.activeElement;
  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
    if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelector('[data-close]').addEventListener('click', close);

  const foot = backdrop.querySelector('.modal__foot');
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.className = `btn ${a.kind === 'primary' ? 'btn--primary' : a.kind === 'danger' ? 'btn--danger' : a.kind === 'ghost' ? 'btn--ghost' : ''}`;
    b.textContent = a.label;
    b.addEventListener('click', () => a.onClick ? a.onClick(close, b) : close());
    foot.appendChild(b);
  });
  document.body.appendChild(backdrop);
  const firstInput = backdrop.querySelector('input, textarea, select, .modal__foot .btn--primary');
  (firstInput || backdrop.querySelector('[data-close]')).focus();
  return { el: backdrop, body: bodyEl, close };
}

/** Pergunta de confirmação; resolve true/false. */
export function confirmDialog(title, message, confirmLabel = 'Confirmar', danger = false) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title,
      body: `<p>${esc(message)}</p>`,
      onClose: () => { if (!answered) resolve(false); },
      actions: [
        { label: 'Cancelar', kind: 'ghost', onClick: (close) => { answered = true; resolve(false); close(); } },
        { label: confirmLabel, kind: danger ? 'danger' : 'primary', onClick: (close) => { answered = true; resolve(true); close(); } },
      ],
    });
  });
}

/** Faz o navegador baixar um Blob com o nome indicado. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Debounce simples. */
export function debounce(fn, ms = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

/** Nome de arquivo seguro (sem acentos ou caracteres especiais). */
export function safeFileName(name, fallback = 'forjapack') {
  const s = String(name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 _.-]+/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return s.slice(0, 60) || fallback;
}
