/**
 * Versões do Minecraft Bedrock mantidas no próprio site (da mais nova para a mais antiga).
 *
 * Desde 2026 a Mojang chama as versões pelo ano: "26.10" no jogo = motor 1.26.10.
 * O campo `engine` é o que vai no manifest.json (min_engine_version).
 * Fonte: tags estáveis do repositório oficial Mojang/bedrock-samples (dez/2026).
 *
 * server / serverUi: versões estáveis dos módulos @minecraft/server e
 * @minecraft/server-ui para aquela versão do jogo (calculadas a partir do npm oficial).
 * null = módulo ainda não era estável nessa versão.
 */
export const BEDROCK_VERSIONS = [
  { name: '26.70', engine: '1.26.70', server: '2.12.0', serverUi: '2.4.0' },
  { name: '26.60', engine: '1.26.60', server: '2.11.0', serverUi: '2.3.0' },
  { name: '26.50', engine: '1.26.50', server: '2.10.0', serverUi: '2.2.0' },
  { name: '26.40', engine: '1.26.40', server: '2.9.0', serverUi: '2.1.0' },
  { name: '26.30', engine: '1.26.30', server: '2.8.0', serverUi: '2.1.0' },
  { name: '26.20', engine: '1.26.20', server: '2.7.0', serverUi: '2.0.0' },
  { name: '26.10', engine: '1.26.10', server: '2.6.0', serverUi: '2.0.0' },
  { name: '26.0', engine: '1.26.0', server: '2.5.0', serverUi: '2.0.0' },
  { name: '1.21.130', engine: '1.21.130', server: '2.4.0', serverUi: '2.0.0' },
  { name: '1.21.120', engine: '1.21.120', server: '2.3.0', serverUi: '2.0.0' },
  { name: '1.21.110', engine: '1.21.110', server: '2.2.0', serverUi: '2.0.0' },
  { name: '1.21.100', engine: '1.21.100', server: '2.1.0', serverUi: '2.0.0' },
  { name: '1.21.90', engine: '1.21.90', server: '2.0.0', serverUi: '2.0.0' },
  { name: '1.21.80', engine: '1.21.80', server: '1.19.0', serverUi: '1.3.0' },
  { name: '1.21.70', engine: '1.21.70', server: '1.18.0', serverUi: '1.3.0' },
  { name: '1.21.60', engine: '1.21.60', server: '1.17.0', serverUi: '1.3.0' },
  { name: '1.21.50', engine: '1.21.50', server: '1.16.0', serverUi: '1.3.0' },
  { name: '1.21.40', engine: '1.21.40', server: '1.15.0', serverUi: '1.3.0' },
  { name: '1.21.30', engine: '1.21.30', server: '1.14.0', serverUi: '1.3.0' },
  { name: '1.21.20', engine: '1.21.20', server: '1.13.0', serverUi: '1.2.0' },
  { name: '1.21.0', engine: '1.21.0', server: '1.11.0', serverUi: '1.1.0' },
  { name: '1.20.80', engine: '1.20.80', server: '1.10.0', serverUi: '1.1.0' },
  { name: '1.20.70', engine: '1.20.70', server: '1.9.0', serverUi: '1.1.0' },
  { name: '1.20.60', engine: '1.20.60', server: '1.8.0', serverUi: '1.1.0' },
  { name: '1.20.50', engine: '1.20.50', server: '1.7.0', serverUi: '1.1.0' },
  { name: '1.20.40', engine: '1.20.40', server: '1.6.0', serverUi: '1.1.0' },
  { name: '1.20.30', engine: '1.20.30', server: '1.5.0', serverUi: '1.1.0' },
  { name: '1.20.10', engine: '1.20.10', server: '1.3.0', serverUi: '1.1.0' },
  { name: '1.20.0', engine: '1.20.0', server: '1.2.0', serverUi: '1.0.0' },
  { name: '1.19.80', engine: '1.19.80', server: '1.1.0', serverUi: null },
  { name: '1.19.70', engine: '1.19.70', server: '1.0.0', serverUi: null },
  { name: '1.19.60', engine: '1.19.60', server: '1.0.0', serverUi: null },
  { name: '1.19.50', engine: '1.19.50', server: null, serverUi: null },
  { name: '1.19.40', engine: '1.19.40', server: null, serverUi: null },
  { name: '1.19.30', engine: '1.19.30', server: null, serverUi: null },
  { name: '1.19.20', engine: '1.19.20', server: null, serverUi: null },
  { name: '1.19.0', engine: '1.19.0', server: null, serverUi: null },
  { name: '1.18.30', engine: '1.18.30', server: null, serverUi: null },
  { name: '1.18.10', engine: '1.18.10', server: null, serverUi: null },
  { name: '1.18.0', engine: '1.18.0', server: null, serverUi: null },
  { name: '1.17.40', engine: '1.17.40', server: null, serverUi: null },
  { name: '1.17.0', engine: '1.17.0', server: null, serverUi: null },
  { name: '1.16.220', engine: '1.16.220', server: null, serverUi: null },
  { name: '1.16.100', engine: '1.16.100', server: null, serverUi: null },
];

/** Versão mínima em que o ForjaPack gera itens, blocos e entidades personalizados. */
export const BEDROCK_MIN_CUSTOM_CONTENT = '1.20.50';

/**
 * Converte o que o usuário digitou ("26.10", "1.26.10", "1.21.50") em { name, engine }.
 * Retorna null se o texto não parecer uma versão do Bedrock.
 */
export function parseBedrockVersion(text) {
  const t = String(text || '').trim().replace(/^v/i, '');
  if (!/^\d+(\.\d+){1,3}$/.test(t)) return null;
  const parts = t.split('.').map(Number);
  let engine;
  if (parts[0] === 1) engine = parts.slice(0, 3);
  else if (parts[0] >= 26) engine = [1, parts[0], parts[1] ?? 0]; // "26.10" -> 1.26.10
  else return null;
  while (engine.length < 3) engine.push(0);
  const engineStr = engine.join('.');
  const known = BEDROCK_VERSIONS.find((v) => v.engine === engineStr);
  if (known) return known;
  return { name: engine[1] >= 26 ? `${engine[1]}.${engine[2]}` : engineStr, engine: engineStr, ...guessModules(engineStr) };
}

/** Para versões digitadas à mão: usa os módulos da versão conhecida mais próxima abaixo dela. */
function guessModules(engine) {
  const below = BEDROCK_VERSIONS.find((v) => compareVersions(v.engine, engine) <= 0);
  return below ? { server: below.server, serverUi: below.serverUi } : { server: null, serverUi: null };
}

/** Compara versões "1.2.3": negativo se a < b, 0 se iguais, positivo se a > b. */
export function compareVersions(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

export function engineArray(engine) {
  const p = String(engine).split('.').map((x) => parseInt(x, 10) || 0);
  while (p.length < 3) p.push(0);
  return p.slice(0, 3);
}
