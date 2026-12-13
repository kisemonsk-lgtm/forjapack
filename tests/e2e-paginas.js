// Abre cada página do ForjaPack, tira uma captura e lista erros de console/página.
// Uso: node e2e-paginas.js
const { BASE, SAIDA, abrirNavegador, path } = require('./comum');

(async () => {
  const browser = await abrirNavegador();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => erros.push(`[página] ${e.message}`));
  let total = 0;
  for (const rota of ['inicio', 'criar', 'meus-packs', 'biblioteca', 'preview', 'ajuda', 'config']) {
    erros.length = 0;
    await page.goto(`${BASE}#/${rota}`);
    await page.waitForTimeout(rota === 'biblioteca' || rota === 'criar' ? 6000 : 2500);
    await page.screenshot({ path: path.join(SAIDA, `pagina-${rota}.png`) });
    const h1 = await page.locator('h1').first().textContent().catch(() => '?');
    console.log(`${erros.length ? '✗' : '✓'} #/${rota} — "${h1.trim()}" — ${erros.length} erro(s)`);
    erros.forEach((e) => console.log('    ', e.slice(0, 400)));
    total += erros.length;
  }
  await browser.close();
  process.exit(total ? 1 : 0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
