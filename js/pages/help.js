/**
 * Ajuda — como instalar os packs (PC, Android, iPhone), chaves de API, publicação e dúvidas.
 */
import { icon } from '../ui/icons.js';

const WORKER = `export default {
  async fetch(req) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'x-api-key, content-type, accept',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    const res = await fetch('https://api.curseforge.com' + url.pathname + url.search, {
      method: req.method,
      headers: {
        'x-api-key': req.headers.get('x-api-key') || '',
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: req.method === 'GET' ? undefined : await req.text(),
    });
    const out = new Response(res.body, res);
    Object.entries(cors).forEach(([k, v]) => out.headers.set(k, v));
    return out;
  },
};`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function render(el, params) {
  el.innerHTML = `
    <div class="page-head">
      <h1>Ajuda</h1>
      <p>Como instalar os packs no PC, no Android e no iPhone, como configurar as chaves e como publicar o ForjaPack de graça.</p>
    </div>
    <div class="accordion">
      <details id="java-pc" open>
        <summary>${icon('monitor')} Minecraft Java no PC (Windows, Mac, Linux)</summary>
        <div class="acc-body">
          <h3>Jeito mais fácil: arquivo .mrpack</h3>
          <ol>
            <li>Instale o <a href="https://modrinth.com/app" target="_blank" rel="noopener">Modrinth App</a> ou o <a href="https://prismlauncher.org/" target="_blank" rel="noopener">Prism Launcher</a> (ambos grátis).</li>
            <li>No ForjaPack, abra o pack e clique em <b>.mrpack</b>.</li>
            <li>Modrinth App: <i>Adicionar instância → Importar de arquivo</i>. Prism: arraste o arquivo para a janela (ou <i>Adicionar instância → Importar</i>).</li>
            <li>O launcher instala o Minecraft, o loader (Forge, NeoForge ou Fabric) e baixa todos os mods dos servidores oficiais. Clique em <b>Jogar</b>.</li>
          </ol>
          <h3>App do CurseForge</h3>
          <ol>
            <li>Baixe o <b>CurseForge .zip</b>.</li>
            <li>No app do CurseForge: <i>Minecraft → Create Custom Profile → Import</i> e escolha o .zip.</li>
            <li>Mods que não estão no CurseForge ou não permitem redistribuição aparecem no LEIA-ME com o link: baixe e coloque na pasta <code>mods</code> do perfil.</li>
          </ol>
          <h3>Perfil pronto do Prism/MultiMC</h3>
          <p>O <b>Perfil Prism/MultiMC</b> já vem com os mods que podem ser redistribuídos dentro do arquivo. Importe o .zip no Prism. Os demais estão listados no LEIA-ME.</p>
          <h3>Itens e criaturas criados do zero</h3>
          <p>Vêm num datapack + resource pack. Se o pack tem o mod <b>Global Packs</b>, eles carregam sozinhos em todos os mundos. Sem ele: coloque o datapack .zip na pasta <code>saves/&lt;mundo&gt;/datapacks</code> e o resource pack em <code>resourcepacks</code>, e ative-o em <i>Opções → Pacotes de recursos</i>.</p>
          <p>No jogo, digite <code>/trigger fp_guia</code> para abrir o guia do pack. Com cheats, <code>/function &lt;pack&gt;:give/todos</code> dá todos os itens.</p>
        </div>
      </details>

      <details id="bedrock-pc">
        <summary>${icon('package')} Minecraft Bedrock no Windows (e consoles)</summary>
        <div class="acc-body">
          <ol>
            <li>Baixe o <b>.mcaddon</b> e dê dois cliques nele. O Minecraft abre e importa o behavior pack e o resource pack.</li>
            <li>Crie ou edite um mundo → <i>Pacotes de Comportamento</i> → ative o pack. O pacote de recursos é ativado junto.</li>
            <li>Entre no mundo: você recebe as boas-vindas, o kit inicial e o livro-guia (ou fabrique com livro + graveto).</li>
          </ol>
          <p>Consoles (Xbox, PlayStation, Switch) não importam arquivos: use o addon num Realm ou servidor criado a partir de um PC/celular.</p>
          <p>Os scripts usam só módulos estáveis (<code>@minecraft/server</code> e <code>@minecraft/server-ui</code>): não precisa ativar experimentos.</p>
        </div>
      </details>

      <details id="android">
        <summary>${icon('android')} Android</summary>
        <div class="acc-body">
          <h3>Minecraft Bedrock (PE)</h3>
          <ol>
            <li>No celular, abra o ForjaPack no navegador, crie o pack e toque em <b>.mcaddon</b>.</li>
            <li>Toque na notificação do download (ou abra a pasta <i>Downloads</i> no app <i>Arquivos</i>) e escolha <b>Abrir com Minecraft</b>.</li>
            <li>Espere a mensagem "Importação concluída" e ative o pack no mundo (<i>Pacotes de Comportamento</i>).</li>
          </ol>
          <p><b>Não abriu?</b> Alguns gerenciadores de arquivos não reconhecem .mcaddon: baixe os dois <b>.mcpack</b> (BP e RP) e abra um de cada vez, ou use o app "Arquivos" do Google.</p>
          <h3>Minecraft Java</h3>
          <p>O Java não roda oficialmente no Android. Monte o pack no celular e baixe o .mrpack para usar depois no PC.</p>
        </div>
      </details>

      <details id="iphone">
        <summary>${icon('apple')} iPhone e iPad</summary>
        <div class="acc-body">
          <ol>
            <li>Abra o ForjaPack no Safari, crie o pack e toque em <b>.mcaddon</b> → <b>Baixar</b>.</li>
            <li>Abra o app <b>Arquivos</b> → <i>Downloads</i>, toque e segure o arquivo → <b>Compartilhar</b> → <b>Minecraft</b>.</li>
            <li>O Minecraft abre e importa o addon. Ative-o no mundo em <i>Pacotes de Comportamento</i>.</li>
          </ol>
          <p>Se aparecer a pré-visualização do arquivo em vez da opção de compartilhar, toque no ícone de compartilhar no canto da tela.</p>
        </div>
      </details>

      <details id="ia">
        <summary>${icon('sparkles')} Chave de IA (opcional)</summary>
        <div class="acc-body">
          <p>Sem chave, o ForjaPack usa o planejador automático (temas prontos + buscas no Modrinth). Com uma chave, a IA lê a sua descrição e monta um plano sob medida — os mods sugeridos são conferidos nas APIs antes de entrar no pack.</p>
          <ol>
            <li>Crie uma conta e uma chave em <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a> (Claude, recomendado). Também funcionam OpenAI, Google Gemini ou serviços compatíveis com OpenAI.</li>
            <li>Cole a chave em <a href="#/config">Configurações</a> e clique em <b>Testar conexão</b>.</li>
          </ol>
          <p>A chave fica só no seu navegador e vai direto para o provedor. Cada plano custa alguns centavos de dólar (depende do modelo e do esforço escolhidos).</p>
        </div>
      </details>

      <details id="curseforge">
        <summary>${icon('key')} Chave do CurseForge (opcional)</summary>
        <div class="acc-body">
          <p>O Modrinth funciona sem chave. O CurseForge exige uma chave grátis — ela libera os <b>addons prontos do Bedrock</b> e mods do CurseForge no Java.</p>
          <ol>
            <li>Entre em <a href="https://console.curseforge.com/" target="_blank" rel="noopener">console.curseforge.com</a> com uma conta e peça uma chave de API.</li>
            <li>Cole a chave em <a href="#/config">Configurações</a>.</li>
          </ol>
          <h3>Erro de acesso (CORS)?</h3>
          <p>Se o navegador bloquear a API do CurseForge, crie um proxy grátis no <a href="https://workers.cloudflare.com/" target="_blank" rel="noopener">Cloudflare Workers</a> com o código abaixo e coloque a URL do worker em <b>Proxy do CurseForge</b>:</p>
          <pre class="mono" style="white-space:pre;overflow:auto;background:var(--bg-2);padding:12px;border-radius:10px;border:1px solid var(--border);font-size:.8rem">${esc(WORKER)}</pre>
        </div>
      </details>

      <details id="publicar">
        <summary>${icon('upload')} Publicar o ForjaPack de graça</summary>
        <div class="acc-body">
          <p>O site é 100% estático (HTML, CSS e JavaScript, sem servidor). Qualquer hospedagem grátis serve:</p>
          <ul>
            <li><b>GitHub Pages:</b> envie a pasta para um repositório → <i>Settings → Pages</i> → branch <code>main</code>, pasta <code>/ (root)</code>.</li>
            <li><b>Netlify:</b> arraste a pasta em <a href="https://app.netlify.com/drop" target="_blank" rel="noopener">app.netlify.com/drop</a>.</li>
            <li><b>Vercel:</b> <code>npx vercel</code> dentro da pasta (sem comando de build).</li>
          </ul>
          <p>Para testar no seu PC: <code>python3 -m http.server 8080</code> dentro da pasta e abra <code>http://localhost:8080</code>. (Abrir o index.html direto com duplo clique não funciona, porque o navegador bloqueia módulos em <code>file://</code>.)</p>
        </div>
      </details>

      <details id="faq">
        <summary>${icon('help')} Dúvidas frequentes</summary>
        <div class="acc-body">
          <h3>De onde vêm os addons e mods prontos?</h3>
          <ul>
            <li><b>Java:</b> do <b>Modrinth</b>, sempre, e do <b>CurseForge</b> se você tiver a chave. O ForjaPack busca, confere a versão e o loader e adiciona as dependências sozinho.</li>
            <li><b>Bedrock:</b> a busca automática usa o <b>CurseForge</b> (precisa da chave grátis). O Modrinth não tem addons Bedrock.</li>
            <li><b>MCPEDL e outros sites:</b> eles não têm uma API pública, então o ForjaPack não consegue ler esses sites sozinho. No plano, a aba <i>Addons prontos</i> tem botões que abrem a busca do MCPEDL com os temas do seu pack. Achou um addon? Copie o link da página dele e toque em <b>Colar link</b>. Funciona com link de qualquer site, e o addon aparece no LEIA-ME com o lugar certo para baixar.</li>
          </ul>
          <h3>Por que o plano veio com poucos addons?</h3>
          <p>Sem a chave do CurseForge, o ForjaPack não busca addons Bedrock sozinho: o pack usa o conteúdo criado do zero e você completa com links (MCPEDL ou outro site). Com a chave, ele traz até 12 addons (6 em packs leves), mas só os que têm arquivo para a versão escolhida. Em versões muito novas ou muito antigas, isso pode ser pouco.</p>
          <h3>Por que alguns mods aparecem como "Só link"?</h3>
          <p>A licença desses mods não permite redistribuição. No .mrpack todos são baixados do Modrinth pelo launcher; nos outros formatos, os que não podem ser redistribuídos ficam como link no LEIA-ME.</p>
          <h3>As criaturas novas no Java têm visual próprio?</h3>
          <p>No Java, criaturas totalmente novas exigem um mod compilado. O ForjaPack cria variantes de mobs do jogo (nome, vida, força, tamanho, drops e onde aparecem) com datapack, sem precisar compilar. No Bedrock, cada criatura tem modelo 3D, textura e animações próprios.</p>
          <h3>E os blocos novos no Java?</h3>
          <p>Eles vêm num esqueleto de mod (código-fonte para Forge, NeoForge ou Fabric) com texturas, modelos, traduções e receitas. O LEIA-ME do mod explica como compilar com o MDK do loader.</p>
          <h3>O pack não aparece no Bedrock.</h3>
          <p>Confira se a versão do jogo é igual ou mais nova que a escolhida no ForjaPack (o manifest exige essa versão mínima). Abra o <i>Log de conteúdo</i> nas configurações do jogo (Criador) para ver erros.</p>
          <h3>Posso editar os arquivos?</h3>
          <p>Sim: na tela do pack gerado há um editor de arquivos que valida o JSON antes de salvar, e na <a href="#/preview">Pré-visualização 3D</a> você pinta as texturas. O <b>Projeto .zip</b> traz os modelos .bbmodel para o <a href="https://www.blockbench.net/" target="_blank" rel="noopener">Blockbench</a>.</p>
          <h3>Onde ficam os meus packs?</h3>
          <p>No armazenamento deste navegador. Use <i>Exportar backup</i> em <a href="#/meus-packs">Meus Packs</a> para guardar ou levar para outro aparelho.</p>
        </div>
      </details>
    </div>`;

  if (params.secao) {
    const target = el.querySelector(`#${CSS.escape(params.secao)}`);
    if (target) {
      target.open = true;
      setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  }
}
