# Testes do ForjaPack

Dois tipos de teste:

1. **De ponta a ponta (Node + Playwright):** abrem o site num Chromium de verdade, clicam como um usuário e baixam os arquivos.
2. **Validadores independentes (Python, sem dependências):** abrem os arquivos baixados e conferem tudo **sem usar o código do site**. Se o gerador tiver um erro, quem acusa é outro programa.

## Preparar (uma vez)

```bash
cd tests
npm install
npx playwright install chromium
```

## Rodar

Num terminal, sirva o site a partir da pasta do projeto:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Em outro terminal, dentro de `tests/`:

```bash
# Todas as páginas abrem sem erro?
node e2e-paginas.js

# Fluxo completo Bedrock: exemplo "Aventura Leve no Celular" (26.70)
node e2e-fluxo.js bedrock mcaddon mcpack-bp mcpack-rp project readme
python3 validar_bedrock.py "saida/bedrock-Aventura-Leve-no-Celular.mcaddon"

# Fluxo completo Java: exemplo "Reino dos Dragões" (1.20.1 Forge)
node e2e-fluxo.js java mrpack curseforge prism datapack resourcepack mod readme
python3 validar_java.py saida
```

Os arquivos baixados e as capturas de tela ficam em `tests/saida/`.

Opções (variáveis de ambiente):

| Variável | Para quê | Padrão |
|---|---|---|
| `FORJAPACK_URL` | Endereço do site (ex.: o publicado no GitHub Pages) | `http://127.0.0.1:8765/` |
| `EXEMPLO` | Qual exemplo da tela Criar usar. 0 = Java Forge 1.20.1, 1 = Bedrock 26.70, 2 = Java NeoForge 1.21.1, 3 = Bedrock 1.21.130, 4 = Java Fabric 1.21.1, 5 = Java Fabric 26.4 | 0 (java) / 1 (bedrock) |
| `SAIDA` | Pasta para os arquivos baixados | `tests/saida` |

Exemplo: `EXEMPLO=5 node e2e-fluxo.js java mrpack datapack resourcepack mod`.

Os exemplos usam o planejador local (sem IA), então o resultado é sempre o mesmo. As exportações `curseforge` e `prism` baixam os mods que podem ser redistribuídos (dezenas de MB) e demoram mais.

## O que os validadores conferem

**`validar_bedrock.py`**
- Todo JSON é válido.
- Manifests: `format_version` 2, UUIDs válidos e sem repetição, `min_engine_version` igual no BP e no RP, e o BP depende do RP.
- Script: o arquivo de entrada existe, cada `import` tem a dependência no manifest e a sintaxe passa no `node --check` (se o Node estiver instalado).
- Itens e blocos apontam para texturas que existem, e as comidas têm `use_modifiers`.
- Criaturas: geometria, texturas, animações e loot existem, e as UVs cabem na textura.
- Receitas usam só itens que existem. Os arquivos `.lang` são válidos.

**`validar_java.py`**
- `.mrpack`:
  - hashes sha1/sha512 no formato certo;
  - downloads só de domínios aceitos pelo Modrinth;
  - caminhos seguros e sem arquivos repetidos.
- Datapack:
  - `pack_format`;
  - toda chamada de `function`, `loot` e `predicate` aponta para um arquivo que existe;
  - tags, conquistas, receitas e colchetes balanceados.
- Resource pack: `pack_format`, modelos e texturas referenciados existem, e os overrides estão em ordem.
- CurseForge e Prism:
  - a versão do Minecraft e o loader batem com o `.mrpack`;
  - cada `.jar` embutido é um mod válido.
- Esqueleto de mod: tem os metadados do loader e o código Java, e o JSON é válido.

Cada validador termina com `ERROS: 0` e código de saída 0 quando está tudo certo.
