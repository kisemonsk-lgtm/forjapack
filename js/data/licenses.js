/**
 * Licenças que permitem redistribuir o arquivo do mod dentro de um pack (.zip do CurseForge,
 * perfil de launcher). Mods com outras licenças (ex.: "Todos os direitos reservados")
 * entram só como link no manifesto/LEIA-ME — o jogador baixa do site original.
 *
 * No .mrpack nenhum mod é copiado para dentro do arquivo: todos entram como link de download
 * oficial do Modrinth, o que é permitido para qualquer licença.
 */
const REDISTRIBUTABLE = [
  /^MIT$/i, /^MIT-0$/i, /^Apache-2\.0$/i, /^BSD-[0-9]-Clause/i, /^ISC$/i, /^Zlib$/i, /^Unlicense$/i, /^CC0-1\.0$/i, /^0BSD$/i, /^WTFPL$/i,
  /^LGPL-/i, /^GPL-/i, /^AGPL-/i, /^MPL-2\.0/i, /^EPL-/i, /^EUPL-/i, /^OSL-3\.0$/i, /^MulanPSL-2\.0$/i,
  /^CC-BY-4\.0$/i, /^CC-BY-SA-4\.0$/i, /^CC-BY-3\.0$/i, /^CC-BY-SA-3\.0$/i,
  // Licenças "NC" permitem redistribuição não comercial (packs gratuitos).
  /^CC-BY-NC-4\.0$/i, /^CC-BY-NC-SA-4\.0$/i, /^CC-BY-NC-3\.0$/i, /^CC-BY-NC-SA-3\.0$/i,
];

/** Nomes amigáveis das licenças mais comuns. */
const NAMES = {
  'LicenseRef-All-Rights-Reserved': 'Todos os direitos reservados',
  'LicenseRef-Custom': 'Licença própria',
  'LicenseRef-Unknown': 'Desconhecida',
};

/**
 * @param {string} licenseId SPDX do Modrinth (ex.: "MIT", "LicenseRef-All-Rights-Reserved")
 * @returns {{redistributable:boolean, label:string}}
 */
export function checkLicense(licenseId) {
  const id = String(licenseId || '').trim();
  if (!id) return { redistributable: false, label: 'Sem licença informada' };
  // Expressões SPDX como "MIT OR Apache-2.0": basta uma opção permitir.
  const options = id.split(/\s+OR\s+/i);
  const ok = options.some((opt) => {
    const clean = opt.replace(/[()]/g, '').split(/\s+(AND|WITH)\s+/i)[0].trim();
    return REDISTRIBUTABLE.some((re) => re.test(clean));
  });
  const label = NAMES[id] || id.replace(/^LicenseRef-/, '').replace(/-/g, ' ');
  return { redistributable: ok, label };
}
