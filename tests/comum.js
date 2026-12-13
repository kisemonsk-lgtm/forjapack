// Utilidades compartilhadas pelos testes de ponta a ponta.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

/** Endereço do site em teste (rode antes: python3 -m http.server 8765 na pasta do projeto). */
const BASE = (process.env.FORJAPACK_URL || 'http://127.0.0.1:8765/').replace(/\/?$/, '/');
/** Pasta onde ficam capturas de tela e arquivos baixados. */
const SAIDA = process.env.SAIDA || path.join(__dirname, 'saida');
fs.mkdirSync(SAIDA, { recursive: true });

/** Abre o Chromium. Se houver proxy (HTTPS_PROXY), usa-o para a internet e acessa o site local direto. */
function abrirNavegador() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  return chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
}

module.exports = { BASE, SAIDA, abrirNavegador, path };
