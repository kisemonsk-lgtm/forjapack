// Fluxo completo como um usuário: exemplo → plano → aprovar → validar → exportar (download real).
// Uso: node e2e-fluxo.js <bedrock|java> <exportação...>
//   Bedrock: mcaddon mcpack-bp mcpack-rp project readme
//   Java:    mrpack curseforge prism datapack resourcepack mod readme
// Os arquivos baixados vão para tests/saida/ (ou a pasta da variável SAIDA).
// EXEMPLO=n escolhe outro exemplo da tela Criar (0 = Java Forge 1.20.1, 1 = Bedrock 26.70, …).
const { BASE, SAIDA, abrirNavegador, path } = require('./comum');

const edicao = process.argv[2];
const exportacoes = process.argv.slice(3);
if (!['bedrock', 'java'].includes(edicao)) {
  console.error('Uso: node e2e-fluxo.js <bedrock|java> <exportação...>');
  process.exit(2);
}

(async () => {
  const browser = await abrirNavegador();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => erros.push(`[página] ${e.message}`));
  const t0 = Date.now();
  const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
  const shot = (nome) => page.screenshot({ path: path.join(SAIDA, `${edicao}-${nome}.png`), fullPage: true });

  // Exemplo 0 = Java (Forge 1.20.1), exemplo 1 = Bedrock leve para celular.
  const exemplo = process.env.EXEMPLO ?? (edicao === 'bedrock' ? 1 : 0);
  await page.goto(`${BASE}#/criar?exemplo=${exemplo}`);
  await page.waitForSelector('[data-generate]:not([disabled])', { timeout: 60000 });
  log('formulário pronto:', await page.locator('[data-why]').innerText());
  await shot('1-formulario');

  await page.click('[data-generate]');
  await page.waitForSelector('[data-approve]', { timeout: 240000 });
  log('plano pronto:', (await page.locator('[data-stats]').innerText()).replace(/\s*\n\s*/g, ' · '));
  await shot('2-plano');

  await page.click('[data-approve]');
  const confirmar = page.locator('.modal .btn--danger');
  if (await confirmar.isVisible({ timeout: 1500 }).catch(() => false)) { log('aviso de integridade confirmado'); await confirmar.click(); }
  await page.waitForSelector('[data-exports]', { timeout: 120000 });
  const validacao = await page.locator('[data-validation]').innerText();
  log('validação:', validacao.replace(/\s*\n\s*/g, ' ').slice(0, 300));
  await shot('3-resultado');

  let falhas = 0;
  for (const id of exportacoes) {
    let download = null;
    const aoBaixar = (d) => { download = d; };
    page.on('download', aoBaixar);
    await page.click(`[data-export="${id}"]`);
    const c = page.locator('.modal .btn--danger');
    if (await c.isVisible({ timeout: 1000 }).catch(() => false)) await c.click();
    const inicio = Date.now();
    let msg = '';
    while (!download && Date.now() - inicio < 400000) {
      await page.waitForTimeout(1000);
      msg = await page.locator('.modal [data-msg]').innerText().catch(() => '');
      if (/Não foi possível/.test(msg)) break;
    }
    page.off('download', aoBaixar);
    if (download) {
      const arquivo = path.join(SAIDA, `${edicao}-${download.suggestedFilename()}`);
      await download.saveAs(arquivo);
      log(`✓ ${id} →`, arquivo);
    } else {
      falhas++;
      log(`✗ ${id} falhou: ${msg}`);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  log('erros no console:', erros.length ? `\n${erros.join('\n')}` : 'nenhum');
  await browser.close();
  process.exit(falhas || erros.length ? 1 : 0);
})().catch((e) => { console.error('FALHOU:', e); process.exit(1); });
