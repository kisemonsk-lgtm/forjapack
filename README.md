# ForjaPack

**Descreva o pack. O ForjaPack monta.**

O ForjaPack é um site que monta **modpacks para Minecraft Java** e **addonpacks para Minecraft Bedrock / PE**. Ele usa três coisas: a edição, a versão do jogo e uma descrição em texto do que você quer.

Ele faz um **plano** com mods ou addons prontos (e o motivo de cada um) e o que vai ser criado do zero. Você aprova, tira ou troca itens, e baixa o pack pronto para jogar.

O site é 100% estático (HTML + CSS + JavaScript, sem build e sem servidor próprio). Tudo roda no navegador.

---

## O que o site faz

| Página | O que tem |
|---|---|
| **Início** | Apresentação, atalhos e exemplos prontos. |
| **Criar** | **1. Edição:** Java ou Bedrock / PE (obrigatório). **2. Versão:** da mais nova para a mais antiga, com opção de digitar. **3. Loader** (só Java): aparecem só os loaders que existem para a versão. **4. Descrição.** **5. Gerar plano:** barra de progresso → plano editável → aprovar → validar → exportar. |
| **Meus Packs** | Packs salvos no navegador. Dá para abrir, duplicar, apagar e fazer backup/restauração em JSON. |
| **Biblioteca** | Busca de mods, resource packs, shaders e datapacks no Modrinth, e no CurseForge se você tiver a chave. Filtros por versão, loader e categoria, com botão “Adicionar a um pack”. |
| **Pré-visualização 3D** | Criaturas, blocos e itens do pack em 3D (three.js), com animação. Tem um editor de pixels para pintar as texturas e download em `.bbmodel` (Blockbench), `.geo.json` e PNG. |
| **Ajuda** | Como instalar no PC, Android e iPhone. Também explica as chaves de IA e do CurseForge, como publicar o site e dúvidas frequentes. |
| **Configurações** | Chave e modelo da IA, chave e proxy do CurseForge, nome do autor, snapshots e limpar cache. |

### Mods e addons prontos

- Busca no **Modrinth** (Java) e no **CurseForge** (Java e Bedrock, com chave).
- **MCPEDL e qualquer outro site:** eles não têm uma API pública, então o ForjaPack não consegue ler esses sites sozinho. O plano traz botões que abrem a busca do MCPEDL com os temas do pack, e o botão **Colar link** põe no pack um addon ou mod de qualquer site. Ele entra como link, e o LEIA-ME mostra onde baixar.
- Confere se o mod tem versão para a **versão e o loader escolhidos**. Também adiciona as **dependências obrigatórias** e avisa sobre **conflitos** conhecidos (ex.: dois mods de otimização que brigam).
- Lê a **licença**. Só vão dentro do arquivo os mods que **podem ser redistribuídos**. Os outros ficam como link no LEIA-ME.
- Cada mod mostra ícone, número de downloads e link da página oficial.

### Conteúdo criado do zero

- **Bedrock:** behavior pack + resource pack, com:
  - `manifest.json`, UUIDs novos e `min_engine_version` da versão escolhida;
  - itens, blocos, criaturas (com geometria, animações e spawn rules), receitas e loot tables;
  - scripts com `@minecraft/server` e `@minecraft/server-ui` (boas-vindas, kit inicial, livro-guia e habilidades dos itens). Só módulos estáveis, então não precisa ativar experimentos.
- **Java:** datapack + resource pack com o `pack_format` certo da versão. Inclui funções, conquistas, receitas e itens com modelo próprio. Quando o pack pede blocos novos, gera também um **esqueleto de mod** para o loader (Forge, NeoForge ou Fabric).
- Texturas 16×16 / 32×32 desenhadas por código e modelos no formato do Blockbench.
- **Validação** de todo JSON antes de exportar. Os erros vêm em português, com linha e coluna (“Linha 2, coluna 20: Falta ':' entre o nome da propriedade e o valor.”). Dá para editar os arquivos dentro do site.

### Exportações

| Java | Bedrock |
|---|---|
| `.mrpack` (Modrinth App, Prism, ATLauncher…) | `.mcaddon` (BP + RP, abre direto no jogo) |
| `.zip` do CurseForge | `.mcpack` do behavior pack |
| Perfil Prism / MultiMC | `.mcpack` do resource pack |
| Datapack, resource pack e esqueleto de mod separados | Projeto `.zip` com os `.bbmodel` |

Todos vêm com um **LEIA-ME.txt** em português. Ele traz a lista do conteúdo, como instalar e os links dos mods que não puderam ir dentro do arquivo.

---

## Rodar no seu computador

O site precisa ser aberto por um servidor local. Abrir o `index.html` com dois cliques **não funciona**, porque o navegador bloqueia módulos JavaScript em `file://`.

Escolha um jeito (dentro da pasta `forjapack`):

```bash
# Python (já vem no Mac e no Linux; no Windows instale em python.org)
python3 -m http.server 8080

# ou Node.js
npx serve .
```

Depois abra **http://localhost:8080** (ou o endereço que o `serve` mostrar).

No VS Code, também dá para usar a extensão **Live Server**: clique com o botão direito no `index.html` → *Open with Live Server*.

Os packs ficam salvos no próprio navegador (IndexedDB). Use **Meus Packs → Exportar backup** para levar tudo para outro navegador ou computador.

---

## Publicar de graça

Como o site é estático, qualquer hospedagem grátis serve. Os arquivos `netlify.toml`, `vercel.json` e `.nojekyll` já estão prontos. Todos os caminhos são relativos, então o site funciona até numa subpasta (como no GitHub Pages).

### GitHub Pages

1. Crie um repositório no GitHub (pode ser público) e envie o conteúdo da pasta `forjapack`. Pelo site, use *Add file → Upload files* e arraste tudo. Ou use o git:
   ```bash
   git init && git add . && git commit -m "ForjaPack"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/forjapack.git
   git push -u origin main
   ```
2. No repositório: **Settings → Pages → Build and deployment**. Em *Source* escolha **Deploy from a branch**, em *Branch* escolha **main** e a pasta **/ (root)**, e clique em **Save**.
3. Em cerca de um minuto o site fica em `https://SEU-USUARIO.github.io/forjapack/`.

### Netlify

- **Mais rápido:** abra [app.netlify.com/drop](https://app.netlify.com/drop) e arraste a pasta `forjapack`. Pronto.
- **Com atualização automática:** *Add new site → Import an existing project*, escolha o repositório do GitHub. Deixe o comando de build **vazio** e a pasta de publicação como `.` (o `netlify.toml` já faz isso).

### Vercel

- Em [vercel.com/new](https://vercel.com/new), importe o repositório. Em *Framework Preset* escolha **Other**, sem comando de build e com a pasta de saída padrão.
- Ou, no terminal, dentro da pasta: `npx vercel` (e `npx vercel --prod` para publicar).

---

## Chaves (opcionais)

O ForjaPack **funciona sem nenhuma chave**. Sem IA, o plano é montado por um planejador local: ele entende o pedido por palavras-chave e 20 temas (dragões, magia, tecnologia, terror, culinária, piratas, espaço…), busca mods reais no Modrinth e cria o conteúdo novo a partir de modelos prontos.

### IA (plano mais inteligente e conteúdo sob medida)

Em **Configurações → Inteligência artificial**:

| Provedor | Onde pegar a chave |
|---|---|
| **Anthropic (Claude)**, o padrão e recomendado (usa saída estruturada, então o plano sempre vem no formato certo) | [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) |
| OpenAI | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) |
| Google Gemini | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| Compatível com OpenAI (OpenRouter, Groq, servidor local…) | no serviço escolhido (informe também a URL base) |

Clique em **Testar conexão** para conferir. A chave fica **só no seu navegador** (localStorage) e vai direto para o provedor. Num site publicado, cada visitante usa a própria chave.

### CurseForge

1. Crie uma chave grátis em [console.curseforge.com](https://console.curseforge.com/) e cole em **Configurações → CurseForge**.
2. A API do CurseForge às vezes recusa chamadas feitas direto do navegador (CORS). Se a busca falhar, crie o proxy grátis do Cloudflare Worker. O código pronto e o passo a passo estão em **Ajuda → CurseForge**. Depois coloque a URL do worker no campo **Proxy**.

Sem a chave, a busca de Java usa só o Modrinth. A busca de **addons Bedrock** precisa do CurseForge, porque o Modrinth não hospeda conteúdo Bedrock. O conteúdo criado do zero funciona sempre.

---

## Estrutura das pastas

```
forjapack/
├── index.html              Página única (o roteador troca as telas pelo #endereço)
├── assets/                 Logo e favicon (SVG)
├── css/
│   ├── base.css            Cores (verde-esmeralda + grafite), fontes, reset
│   ├── layout.css          Cabeçalho, menu lateral e barra inferior do celular
│   ├── components.css      Botões, cartões, formulários, modais, avisos
│   └── pages.css           Estilos de cada página
├── js/
│   ├── main.js             Inicialização, menu e rotas
│   ├── router.js           Roteador por hash (#/criar, #/biblioteca…)
│   ├── state/storage.js    IndexedDB (packs), localStorage (configurações e cache)
│   ├── data/               Tabelas mantidas no site
│   │   ├── bedrock-data.js   Versões Bedrock + versões do Script API de cada uma
│   │   ├── java-data.js      pack_format e listas de reserva (sem internet)
│   │   ├── conflicts.js      Mods que não combinam
│   │   ├── licenses.js       Licenças que permitem redistribuição
│   │   ├── themes.js         Temas do planejador local (itens, criaturas, receitas)
│   │   ├── vanilla.js        Itens do jogo e nomes em português
│   │   ├── examples.js       Exemplos da tela Criar
│   │   └── labels.js         Textos dos campos do editor
│   ├── services/           Comunicação com o mundo externo
│   │   ├── versions.js       Versões Java, Forge, NeoForge, Fabric e pack_format
│   │   ├── modrinth.js       API do Modrinth
│   │   ├── curseforge.js     API do CurseForge
│   │   ├── ai.js             Claude, OpenAI, Gemini e APIs compatíveis
│   │   ├── planner.js        Monta o plano (com ou sem IA), dependências e conflitos
│   │   ├── sanitize.js       Limpa e corrige o que vem da IA
│   │   └── http.js           fetch com tempo limite e novas tentativas
│   ├── generators/         Gera os arquivos do pack
│   │   ├── bedrock.js        Behavior pack + resource pack
│   │   ├── bedrock-script.js Scripts (@minecraft/server, @minecraft/server-ui)
│   │   ├── java.js           Datapack + resource pack
│   │   ├── java-mod.js       Esqueleto de mod (Forge / NeoForge / Fabric)
│   │   ├── textures.js       Texturas desenhadas por código
│   │   ├── models.js         Modelos (Bedrock geo, Java, Blockbench)
│   │   ├── png.js            Codificador PNG
│   │   ├── assets.js         Ícones dos packs
│   │   ├── validate.js       Validação de JSON e de referências
│   │   └── index.js          Junta tudo e aplica edições manuais
│   ├── exporters/          .mrpack, CurseForge, Prism, .mcaddon, .mcpack e LEIA-ME
│   ├── viewer/viewer.js    Visualizador 3D (three.js)
│   ├── ui/                 Ícones, ajudantes de DOM, miniaturas e busca de mods
│   └── pages/              Uma tela por arquivo
├── vendor/                 Bibliotecas (JSZip, three.js, SDK da Anthropic) + licenças
├── exemplos/               Um pack Bedrock e um Java gerados nos testes
├── tests/                  Testes de ponta a ponta e validadores independentes
├── netlify.toml · vercel.json · .nojekyll
└── README.md
```

### Manter atualizado

- **Nova versão do Bedrock:** acrescente uma linha no topo de `BEDROCK_VERSIONS` em `js/data/bedrock-data.js`. Informe o nome do jogo, a versão do motor e as versões estáveis de `@minecraft/server` e `@minecraft/server-ui` (veja no npm).
- **Nova versão do Java:** não precisa fazer nada. A lista vem do Modrinth (ou do manifesto da Mojang), e os loaders vêm das APIs oficiais. O `pack_format` de versões novas é buscado automaticamente. A tabela em `js/data/java-data.js` serve só quando não há internet.

---

## Testes

A pasta `tests/` tem:

- `e2e-paginas.js`: abre todas as páginas num navegador de verdade e acusa qualquer erro.
- `e2e-fluxo.js`: faz o caminho completo (exemplo → plano → aprovar → validar → baixar cada exportação).
- `validar_bedrock.py` e `validar_java.py`: conferem os arquivos baixados **sem usar o código do site**. Olham manifests, UUIDs, referências entre arquivos, texturas, hashes do `.mrpack`, `pack_format` e a sintaxe dos scripts.

Veja como rodar em [`tests/README.md`](tests/README.md).

---

## Limitações conhecidas

- **Java, blocos novos:** datapacks não criam blocos. Por isso o ForjaPack gera o código-fonte de um mod, que precisa ser **compilado** (JDK + Gradle; o passo a passo está no `LEIA-ME-MOD.md` dentro do .zip). Itens novos funcionam sem mod (datapack + resource pack).
- **Java, criaturas novas:** sem mod, são variantes de criaturas do jogo (nome, vida, dano, tamanho e drops próprios), mas com a aparência da criatura original.
- **Bedrock, addons prontos:** a busca automática só existe no CurseForge (com chave). Addons de outros sites, como o MCPEDL, entram pelo botão **Colar link**. Nenhum addon de terceiros vai dentro do `.mcaddon`: todos ficam como link no LEIA-ME para baixar na página oficial.
- **CurseForge no navegador:** pode exigir o proxy (veja acima).
- **A IA pode errar:** tudo o que ela devolve passa pela limpeza e pela validação antes de virar arquivo, mas revise o plano antes de aprovar.

---

## Licenças de terceiros

Bibliotecas em `vendor/`, cada uma com o arquivo de licença ao lado: [JSZip](https://stuk.github.io/jszip/) (MIT ou GPLv3, à escolha; usamos a MIT), [three.js](https://threejs.org/) (MIT) e o [SDK da Anthropic](https://github.com/anthropics/anthropic-sdk-typescript) (Apache 2.0).

Minecraft é marca da Mojang Studios / Microsoft. O ForjaPack não é um produto oficial e não tem ligação com a Mojang, a Microsoft, o Modrinth ou o CurseForge.
