/**
 * Configurações — chave e modelo da IA, chave do CurseForge, autor e cache.
 * Tudo fica só neste navegador (localStorage) e é enviado direto para cada serviço.
 */
import { icon } from '../ui/icons.js';
import { esc, toast, confirmDialog } from '../ui/dom.js';
import { getSettings, saveSettings, clearCache } from '../state/storage.js';
import { PROVIDERS, listModels, testConnection } from '../services/ai.js';

const EFFORTS = {
  low: 'Baixo — mais rápido e barato',
  medium: 'Médio — equilíbrio (recomendado)',
  high: 'Alto — planos mais caprichados',
  max: 'Máximo — o mais cuidadoso (mais lento)',
};

export async function render(el) {
  const s = getSettings();
  el.innerHTML = `
    <div class="page-head">
      <h1>Configurações</h1>
      <p>As chaves ficam salvas só neste navegador e são enviadas diretamente para cada serviço — o ForjaPack não tem servidor.</p>
    </div>
    <form class="stack stack--lg" data-form novalidate>
      <div class="settings-grid">
        <section class="card">
          <div class="card__head"><h2>${icon('sparkles')} Inteligência artificial</h2><span class="tag ${s.aiKey ? 'tag--ok' : ''}" data-ai-tag>${s.aiKey ? 'Configurada' : 'Opcional'}</span></div>
          <div class="stack">
            <p class="hint" style="margin:0">Com uma chave de IA, o plano do pack é escrito sob medida para a sua descrição. Sem chave, o planejador automático usa temas prontos.</p>
            <div class="field">
              <label for="st-provider">Provedor</label>
              <select id="st-provider" class="select" name="aiProvider">
                ${Object.entries(PROVIDERS).map(([k, p]) => `<option value="${k}" ${s.aiProvider === k ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
                <option value="none" ${s.aiProvider === 'none' ? 'selected' : ''}>Não usar IA</option>
              </select>
            </div>
            <div class="field" data-need-ai>
              <label for="st-key">Chave da API</label>
              <div class="input-group">
                <input id="st-key" class="input key-input" name="aiKey" type="password" autocomplete="off" spellcheck="false" value="${esc(s.aiKey)}">
                <button type="button" class="btn btn--icon" data-toggle-key title="Mostrar/ocultar" aria-label="Mostrar ou ocultar a chave">${icon('eye')}</button>
              </div>
              <span class="hint" data-key-hint></span>
            </div>
            <div class="field" data-base-url>
              <label for="st-base">URL base da API</label>
              <input id="st-base" class="input" name="aiBaseUrl" placeholder="https://openrouter.ai/api/v1" value="${esc(s.aiBaseUrl)}">
              <span class="hint">Para serviços compatíveis com a API da OpenAI (OpenRouter, Groq, LM Studio, Ollama…).</span>
            </div>
            <div class="field" data-need-ai>
              <label for="st-model">Modelo</label>
              <div class="input-group">
                <input id="st-model" class="input" name="aiModel" list="st-models" placeholder="" value="${esc(s.aiModel)}" autocomplete="off">
                <button type="button" class="btn" data-load-models>${icon('refresh')} Listar</button>
              </div>
              <datalist id="st-models"></datalist>
              <span class="hint" data-model-hint></span>
            </div>
            <div class="field" data-effort>
              <label for="st-effort">Esforço do Claude</label>
              <select id="st-effort" class="select" name="aiEffort">
                ${Object.entries(EFFORTS).map(([k, l]) => `<option value="${k}" ${s.aiEffort === k ? 'selected' : ''}>${l}</option>`).join('')}
              </select>
            </div>
            <div class="row" data-need-ai>
              <button type="button" class="btn" data-test>${icon('zap')} Testar conexão</button>
              <span class="hint" data-test-result></span>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2>${icon('box')} CurseForge</h2><span class="tag ${s.curseforgeKey ? 'tag--ok' : ''}">${s.curseforgeKey ? 'Configurado' : 'Opcional'}</span></div>
          <div class="stack">
            <p class="hint" style="margin:0">O Modrinth funciona sem chave. A chave gratuita do CurseForge libera mods do CurseForge no Java e os <b>addons prontos do Bedrock</b>.</p>
            <div class="field">
              <label for="st-cf">Chave da API do CurseForge</label>
              <input id="st-cf" class="input key-input" name="curseforgeKey" type="password" autocomplete="off" spellcheck="false" value="${esc(s.curseforgeKey)}">
              <span class="hint">Peça em <a href="https://console.curseforge.com/" target="_blank" rel="noopener">console.curseforge.com</a> (grátis). Veja o passo a passo na <a href="#/ajuda">Ajuda</a>.</span>
            </div>
            <div class="field">
              <label for="st-proxy">Proxy do CurseForge <span class="muted">(opcional)</span></label>
              <input id="st-proxy" class="input" name="curseforgeProxy" placeholder="https://meu-proxy.exemplo.workers.dev" value="${esc(s.curseforgeProxy)}">
              <span class="hint">Só se o navegador bloquear o acesso direto à API (erro de CORS). A Ajuda mostra como criar um proxy grátis.</span>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2>${icon('users')} Packs</h2></div>
          <div class="stack">
            <div class="field">
              <label for="st-author">Seu nome (autor dos packs)</label>
              <input id="st-author" class="input" name="author" maxlength="60" value="${esc(s.author)}" placeholder="Aparece no manifest e no LEIA-ME">
            </div>
            <label class="check"><input type="checkbox" name="showSnapshots" ${s.showSnapshots ? 'checked' : ''}> Mostrar snapshots do Java na lista de versões</label>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2>${icon('shield')} Privacidade e dados</h2></div>
          <div class="stack">
            <p class="hint" style="margin:0">Os packs ficam no armazenamento do navegador (IndexedDB). As buscas vão direto ao Modrinth/CurseForge; a descrição do pack vai só para o provedor de IA que você escolher.</p>
            <div class="row">
              <button type="button" class="btn" data-clear-cache>${icon('refresh')} Limpar cache de buscas</button>
              <button type="button" class="btn btn--danger" data-clear-keys>${icon('trash')} Apagar chaves</button>
            </div>
            <p class="hint" style="margin:0">Para levar seus packs para outro aparelho, use "Exportar backup" em <a href="#/meus-packs">Meus Packs</a>.</p>
          </div>
        </section>
      </div>
      <div class="row row--end">
        <button type="submit" class="btn btn--primary btn--lg">${icon('save')} Salvar configurações</button>
      </div>
    </form>`;

  const form = el.querySelector('[data-form]');
  const provider = form.querySelector('#st-provider');
  const keyInput = form.querySelector('#st-key');
  const modelInput = form.querySelector('#st-model');
  const datalist = form.querySelector('#st-models');

  const read = () => ({
    aiProvider: provider.value,
    aiKey: keyInput.value.trim(),
    aiModel: modelInput.value.trim(),
    aiBaseUrl: form.querySelector('#st-base').value.trim(),
    aiEffort: form.querySelector('#st-effort').value,
    curseforgeKey: form.querySelector('#st-cf').value.trim(),
    curseforgeProxy: form.querySelector('#st-proxy').value.trim(),
    author: form.querySelector('#st-author').value.trim(),
    showSnapshots: form.querySelector('[name=showSnapshots]').checked,
  });

  const syncProvider = () => {
    const p = PROVIDERS[provider.value];
    const none = provider.value === 'none';
    form.querySelectorAll('[data-need-ai]').forEach((x) => x.classList.toggle('hidden', none));
    form.querySelector('[data-base-url]').classList.toggle('hidden', provider.value !== 'compatible');
    form.querySelector('[data-effort]').classList.toggle('hidden', provider.value !== 'anthropic');
    form.querySelector('[data-key-hint]').innerHTML = p
      ? `${esc(p.keyHint)}${p.keyUrl ? ` · <a href="${esc(p.keyUrl)}" target="_blank" rel="noopener">Criar chave</a>` : ''}`
      : '';
    modelInput.placeholder = p?.defaultModel ? `Padrão: ${p.defaultModel}` : 'Nome do modelo (use "Listar")';
    datalist.innerHTML = (p?.models || []).map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
    form.querySelector('[data-model-hint]').textContent = provider.value === 'anthropic'
      ? 'Deixe em branco para usar o recomendado. "Listar" mostra os modelos liberados para a sua chave.'
      : 'Clique em "Listar" para ver os modelos disponíveis com a sua chave.';
  };
  provider.addEventListener('change', () => {
    if (provider.value !== getSettings().aiProvider) modelInput.value = '';
    syncProvider();
  });
  syncProvider();

  form.querySelector('[data-toggle-key]').addEventListener('click', () => {
    keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
  });

  form.querySelector('[data-load-models]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-loading');
    try {
      const ids = await listModels({ ...getSettings(), ...read() });
      const known = new Map((PROVIDERS[provider.value]?.models || []).map((m) => [m.id, m.label]));
      datalist.innerHTML = ids.map((id) => `<option value="${esc(id)}">${esc(known.get(id) || id)}</option>`).join('');
      form.querySelector('[data-model-hint]').textContent = `${ids.length} modelo(s) disponível(is). Clique no campo para escolher.`;
      modelInput.focus();
    } catch (err) {
      toast(`Não foi possível listar os modelos: ${err.message}`, 'error', 6000);
    }
    btn.classList.remove('is-loading');
  });

  form.querySelector('[data-test]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const out = form.querySelector('[data-test-result]');
    const before = getSettings();
    saveSettings(read());
    btn.classList.add('is-loading');
    out.textContent = 'Testando…';
    try {
      const r = await testConnection();
      out.innerHTML = `${icon('check')} Funcionou! "${esc(r.mensagem || 'ok')}"`;
      el.querySelector('[data-ai-tag]').textContent = 'Configurada';
      el.querySelector('[data-ai-tag]').classList.add('tag--ok');
      toast('Conexão com a IA funcionando. Configurações salvas.');
    } catch (err) {
      saveSettings(before);
      out.innerHTML = `<span style="color:var(--danger)">${icon('alert')} ${esc(err.message)}</span>`;
    }
    btn.classList.remove('is-loading');
  });

  form.querySelector('[data-clear-cache]').addEventListener('click', () => {
    clearCache();
    toast('Cache limpo. As próximas buscas vêm direto das APIs.');
  });
  form.querySelector('[data-clear-keys]').addEventListener('click', async () => {
    const ok = await confirmDialog('Apagar chaves?', 'As chaves da IA e do CurseForge serão apagadas deste navegador.', 'Apagar', true);
    if (!ok) return;
    saveSettings({ aiKey: '', curseforgeKey: '' });
    keyInput.value = '';
    form.querySelector('#st-cf').value = '';
    toast('Chaves apagadas.');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const next = read();
    if (next.aiProvider === 'compatible' && next.aiKey && !/^https?:\/\//.test(next.aiBaseUrl)) {
      toast('Informe a URL base da API (começando com https://).', 'warn');
      return;
    }
    if (next.curseforgeProxy && !/^https?:\/\//.test(next.curseforgeProxy)) {
      toast('O proxy do CurseForge deve começar com https://.', 'warn');
      return;
    }
    saveSettings(next);
    toast('Configurações salvas.');
  });
}
