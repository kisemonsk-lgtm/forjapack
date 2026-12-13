"""Validação independente das exportações Java do ForjaPack.

Não usa nenhum código do site. Confere o .mrpack (hashes, links, caminhos), o datapack
(funções, conquistas, receitas, loot tables e todas as referências entre eles), o resource
pack, o .zip do CurseForge, o perfil do Prism e o esqueleto de mod — o que existir na pasta.

Uso: python3 tests/validar_java.py pasta_com_os_arquivos_exportados
"""
import io, json, re, sys, zipfile, os
from urllib.parse import urlparse

if len(sys.argv) < 2:
    sys.exit('Uso: python3 validar_java.py pasta_com_as_exportacoes')
out = sys.argv[1]
errors, notes = [], []
def zopen(p): return zipfile.ZipFile(p)
def find(suffix):
    return next((os.path.join(out, f) for f in sorted(os.listdir(out)) if f.endswith(suffix)), None)

LOADER_UID = {'forge': 'net.minecraftforge', 'neoforge': 'net.neoforged', 'fabric-loader': 'net.fabricmc.fabric-loader'}
LOADER_CF = {'forge': 'forge-', 'neoforge': 'neoforge-', 'fabric-loader': 'fabric-'}
mc_version, loader = None, None

# ---------- .mrpack ----------
p = find('.mrpack')
if p:
    mr = zopen(p)
    idx = json.loads(mr.read('modrinth.index.json'))
    if idx.get('formatVersion') != 1 or idx.get('game') != 'minecraft': errors.append('modrinth.index.json: formatVersion/game errados')
    deps = idx['dependencies']
    mc_version = deps.get('minecraft')
    loader = next((k for k in deps if k in LOADER_UID), None)
    notes.append(f"mrpack: {len(idx['files'])} arquivos, dependências {deps}")
    if not mc_version or not loader: errors.append(f'dependências incompletas {deps}')
    for f in idx['files']:
        h = f['hashes']
        if not re.fullmatch(r'[0-9a-f]{40}', h.get('sha1', '')) or not re.fullmatch(r'[0-9a-f]{128}', h.get('sha512', '')): errors.append(f"hash inválido {f['path']}")
        if not f['downloads'] or any(urlparse(u).hostname not in ('cdn.modrinth.com', 'github.com', 'raw.githubusercontent.com', 'gitlab.com') for u in f['downloads']): errors.append(f"download não permitido {f['downloads']}")
        if not re.match(r'^(mods|resourcepacks|shaderpacks|datapacks)/[^/]+$', f['path']) or '..' in f['path']: errors.append(f"path suspeito {f['path']}")
        if f.get('fileSize', 0) <= 0: errors.append(f"fileSize {f['path']}")
    paths = [f['path'] for f in idx['files']]
    if len(paths) != len(set(paths)): errors.append('arquivos repetidos no mrpack')
    ov = [n for n in mr.namelist() if n.startswith('overrides/')]
    notes.append('overrides: ' + ', '.join(n for n in ov if not n.endswith('/')))
else:
    notes.append('sem .mrpack na pasta')

# ---------- datapack ----------
p = find('_datapack.zip')
dp = zopen(p) if p else None
dn = set(dp.namelist()) if dp else set()
if dp:
    meta = json.loads(dp.read('pack.mcmeta'))
    pf = meta['pack'].get('pack_format')
    if not isinstance(pf, int) or pf <= 0: errors.append(f'pack_format do datapack inválido {pf}')
    notes.append(f'datapack pack_format {pf}')
# 1.21+ usa pastas no singular (function/, recipe/, loot_table/, advancement/).
SING = any('/function/' in n for n in dn)
FOLDERS = {'functions': 'function', 'loot_tables': 'loot_table', 'predicates': 'predicate'} if SING else {}
for n in dn:
    if n.endswith('.json') or n.endswith('.mcmeta'):
        try: json.loads(dp.read(n))
        except Exception as e: errors.append(f'JSON inválido {n}: {e}')
funcs = {n for n in dn if n.endswith('.mcfunction')}
def fn_path(ref, folder='functions'):
    ns, p = ref.split(':', 1)
    return f'data/{ns}/{FOLDERS.get(folder, folder)}/{p}'
def check_ref(ref, where, folder='functions', ext='.mcfunction'):
    if ref.startswith('minecraft:') and folder != 'functions': return
    if fn_path(ref, folder) + ext not in dn: errors.append(f'{where}: referência {ref} ({folder}) não existe')
for n in funcs:
    text = dp.read(n).decode('utf-8')
    for i, line in enumerate(text.splitlines(), 1):
        s = line.strip()
        if not s or s.startswith('#'): continue
        if s.startswith('/'): errors.append(f'{n}:{i} começa com /')
        for ref in re.findall(r'\bfunction ([a-z0-9_.-]+:[a-z0-9_/.-]+)', s): check_ref(ref, f'{n}:{i}')
        for ref in re.findall(r'\bloot (?:give @[a-z](?:\[[^\]]*\])?|spawn [^ ]+ [^ ]+ [^ ]+) loot ([a-z0-9_.-]+:[a-z0-9_/.-]+)', s): check_ref(ref, f'{n}:{i}', 'loot_tables', '.json')
        for ref in re.findall(r'predicate=([a-z0-9_.-]+:[a-z0-9_/.-]+)', s): check_ref(ref, f'{n}:{i}', 'predicates', '.json')
        if s.count('[') != s.count(']') or s.count('{') != s.count('}'): errors.append(f'{n}:{i} colchetes/chaves desbalanceados')
for tag in [n for n in dn if re.search(r'/tags/functions?/', n) and n.endswith('.json')]:
    for v in json.loads(dp.read(tag))['values']: check_ref(v, tag)
adv = [n for n in dn if re.search(r'/advancements?/', n) and n.endswith('.json')]
for n in adv:
    a = json.loads(dp.read(n))
    f = a.get('rewards', {}).get('function')
    if f: check_ref(f, n)
    for c in a.get('criteria', {}).values():
        if c['trigger'].startswith('minecraft:') is False: errors.append(f'{n}: trigger sem namespace')
for n in [n for n in dn if re.search(r'/recipes?/', n) and n.endswith('.json')]:
    r = json.loads(dp.read(n))
    if r['type'] not in ('minecraft:crafting_shaped', 'minecraft:crafting_shapeless', 'minecraft:smelting', 'minecraft:blasting', 'minecraft:smoking', 'minecraft:campfire_cooking'): errors.append(f'{n}: tipo {r["type"]}')
    res = r.get('result')
    item = res if isinstance(res, str) else res.get('item') or res.get('id')
    if not str(item).startswith('minecraft:'): errors.append(f'{n}: resultado {item} não é item do jogo (datapacks só produzem itens vanilla)')
if dp: notes.append(f'datapack: {len(funcs)} funções, {len(adv)} conquistas, {sum(1 for n in dn if re.search(r"/loot_tables?/", n))} loot tables, {sum(1 for n in dn if re.search(r"/recipes?/", n))} receitas')

# ---------- resource pack ----------
p = find('_resourcepack.zip')
if p:
    rp = zopen(p)
    rn = set(rp.namelist())
    rmeta = json.loads(rp.read('pack.mcmeta'))
    pf = rmeta['pack'].get('pack_format')
    if not isinstance(pf, int) or pf <= 0: errors.append(f'pack_format do resource pack inválido {pf}')
    notes.append(f'resource pack pack_format {pf}')
    def model_file(ref):
        ns, q = (ref.split(':', 1) if ':' in ref else ('minecraft', ref))
        return f'assets/{ns}/models/{q}.json'
    def tex_file(ref):
        ns, q = (ref.split(':', 1) if ':' in ref else ('minecraft', ref))
        return f'assets/{ns}/textures/{q}.png'
    for n in [n for n in rn if n.endswith('.json')]:
        try: m = json.loads(rp.read(n))
        except Exception as e: errors.append(f'JSON inválido {n}: {e}'); continue
        if not isinstance(m, dict): continue
        for ov in m.get('overrides', []):
            if model_file(ov['model']) not in rn and ':' in ov['model'] and not ov['model'].startswith('minecraft:'): errors.append(f'{n}: override -> {ov["model"]} não existe')
        for t in (m.get('textures') or {}).values():
            if isinstance(t, str) and ':' in t and not t.startswith('minecraft:') and tex_file(t) not in rn: errors.append(f'{n}: textura {t} não existe')
        # overrides precisam estar em ordem crescente de custom_model_data
        cmd = [o['predicate'].get('custom_model_data') for o in m.get('overrides', []) if 'custom_model_data' in o.get('predicate', {})]
        if cmd != sorted(cmd): errors.append(f'{n}: overrides fora de ordem')
    notes.append(f'resource pack: {sum(1 for n in rn if n.endswith(".png"))} texturas, {sum(1 for n in rn if "/models/" in n)} modelos')

# ---------- CurseForge ----------
p = find('-curseforge.zip')
if p:
    cf = zopen(p)
    man = json.loads(cf.read('manifest.json'))
    if man.get('manifestType') != 'minecraftModpack': errors.append('manifest CF: manifestType errado')
    if mc_version and man['minecraft']['version'] != mc_version: errors.append(f"manifest CF: versão {man['minecraft']['version']} ≠ mrpack {mc_version}")
    ml = man['minecraft']['modLoaders']
    if not ml or (loader and not ml[0]['id'].startswith(LOADER_CF[loader])): errors.append(f'modLoader {ml}')
    jars = [n for n in cf.namelist() if n.startswith('overrides/mods/') and n.endswith('.jar')]
    for j in jars:
        try:
            jz = zipfile.ZipFile(io.BytesIO(cf.read(j)))
            if not any(x.endswith('mods.toml') or x == 'fabric.mod.json' or x.endswith('.class') for x in jz.namelist()): errors.append(f'{j} não parece um mod')
        except zipfile.BadZipFile: errors.append(f'{j} corrompido')
    notes.append(f"CurseForge: {len(man['files'])} arquivos CF, {len(jars)} jars embutidos, modlist={'modlist.html' in cf.namelist()}")

# ---------- Prism / MultiMC ----------
p = find('-prism.zip')
if p:
    pz = zopen(p)
    pn = pz.namelist()
    mmc = json.loads(pz.read(next(n for n in pn if n.endswith('mmc-pack.json'))))
    comps = {c['uid']: c.get('version') for c in mmc['components']}
    if mc_version and comps.get('net.minecraft') != mc_version: errors.append(f'mmc-pack: Minecraft {comps.get("net.minecraft")} ≠ {mc_version}')
    if loader and LOADER_UID[loader] not in comps: errors.append(f'mmc-pack sem {LOADER_UID[loader]}: {comps}')
    if not any(n.endswith('instance.cfg') for n in pn): errors.append('perfil sem instance.cfg')
    pj = [n for n in pn if '/.minecraft/mods/' in n and n.endswith('.jar')]
    notes.append(f"Prism: componentes {comps}, {len(pj)} jars")

# ---------- esqueleto de mod ----------
p = find('_mod.zip')
if p:
    mz = zopen(p)
    mn = mz.namelist()
    meta_files = [n for n in mn if n.endswith('mods.toml') or n.endswith('fabric.mod.json')]
    java_src = [n for n in mn if n.endswith('.java')]
    if not meta_files: errors.append('mod sem mods.toml / neoforge.mods.toml / fabric.mod.json')
    if not java_src: errors.append('mod sem código Java')
    notes.append(f'mod: {len(mn)} arquivos, metadados={meta_files}, {len(java_src)} arquivos .java')
    for n in mn:
        if n.endswith('.json') or n.endswith('.mcmeta'):
            try: json.loads(mz.read(n))
            except Exception as e: errors.append(f'mod JSON inválido {n}: {e}')

for n in notes: print('nota:', n)
print('ERROS:', len(errors))
for e in errors: print(' -', e)
sys.exit(1 if errors else 0)
