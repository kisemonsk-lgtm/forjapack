"""Validação independente de um .mcaddon gerado pelo ForjaPack.

Não usa nenhum código do site: abre o arquivo como o jogo abriria e confere
manifests, UUIDs, texturas, itens, blocos, entidades, receitas, scripts e .lang.

Uso: python3 tests/validar_bedrock.py caminho/do/pack.mcaddon
(o node é opcional: se existir, confere a sintaxe do script.)
"""
import json, re, sys, zipfile, struct, subprocess, tempfile, os, shutil

if len(sys.argv) < 2:
    sys.exit('Uso: python3 validar_bedrock.py arquivo.mcaddon')

UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
path = sys.argv[1]
z = zipfile.ZipFile(path)
names = z.namelist()
errors, notes = [], []
tops = sorted({n.split('/')[0] for n in names})
bp_root = next(t for t in tops if t.endswith(' BP'))
rp_root = next(t for t in tops if t.endswith(' RP'))
def files(root): return {n[len(root) + 1:]: n for n in names if n.startswith(root + '/') and not n.endswith('/')}
BP, RP = files(bp_root), files(rp_root)
def load(root_files, p):
    data = z.read(root_files[p]).decode('utf-8')
    return json.loads(data)
# 1) todo JSON é válido
for fs in (BP, RP):
    for p, full in fs.items():
        if p.endswith('.json'):
            try: json.loads(z.read(full).decode('utf-8'))
            except Exception as e: errors.append(f'JSON inválido {full}: {e}')
# 2) manifests
bm, rm = load(BP, 'manifest.json'), load(RP, 'manifest.json')
all_uuids = [bm['header']['uuid'], rm['header']['uuid']] + [m['uuid'] for m in bm['modules'] + rm['modules']]
for u in all_uuids:
    if not UUID.match(u): errors.append(f'UUID inválido {u}')
if len(set(all_uuids)) != len(all_uuids): errors.append('UUIDs repetidos')
for m in (bm, rm):
    if m['format_version'] != 2: errors.append('format_version != 2')
    mev = m['header'].get('min_engine_version')
    if not (isinstance(mev, list) and len(mev) == 3 and all(isinstance(x, int) for x in mev)): errors.append(f'min_engine_version inválido {mev}')
    elif mev < [1, 20, 50]: notes.append(f'min_engine_version {mev} é antigo para conteúdo personalizado')
if bm['header'].get('min_engine_version') != rm['header'].get('min_engine_version'): errors.append('BP e RP com min_engine_version diferentes')
notes.append(f"min_engine_version {bm['header'].get('min_engine_version')}")
deps = bm.get('dependencies', [])
if not any(d.get('uuid') == rm['header']['uuid'] for d in deps): errors.append('BP não depende do RP')
script_mods = [m for m in bm['modules'] if m['type'] == 'script']
if script_mods:
    entry = script_mods[0]['entry']
    if entry not in BP: errors.append(f'entry {entry} não existe')
    mods = {d.get('module_name'): d.get('version') for d in deps if 'module_name' in d}
    notes.append(f'script deps: {mods}')
    # sintaxe do script com o node (módulo ES)
    if shutil.which('node'):
        with tempfile.TemporaryDirectory() as td:
            f = os.path.join(td, 'main.mjs')
            open(f, 'wb').write(z.read(BP[entry]))
            r = subprocess.run(['node', '--check', f], capture_output=True, text=True)
            if r.returncode: errors.append('script com erro de sintaxe: ' + r.stderr[:400])
    else:
        notes.append('node não encontrado: sintaxe do script não conferida')
    if True:
        src = z.read(BP[entry]).decode()
        imports = re.findall(r"from\s+'([^']+)'", src)
        for imp in imports:
            if imp not in mods: errors.append(f'script importa {imp} sem dependência no manifest')
# 3) texturas
item_tex = load(RP, 'textures/item_texture.json')['texture_data'] if 'textures/item_texture.json' in RP else {}
terrain = load(RP, 'textures/terrain_texture.json')['texture_data'] if 'textures/terrain_texture.json' in RP else {}
def png_ok(p):
    full = RP.get(p + '.png')
    if not full: return False
    b = z.read(full)
    if b[:8] != b'\x89PNG\r\n\x1a\n': return False
    w, h = struct.unpack('>II', b[16:24])
    return w > 0 and h > 0
for k, v in {**item_tex, **terrain}.items():
    t = v['textures'] if isinstance(v['textures'], str) else v['textures'][0]
    if not png_ok(t): errors.append(f'textura {k} -> {t}.png não existe/ inválida')
# 4) itens
item_ids = set()
for p in [p for p in BP if p.startswith('items/')]:
    d = load(BP, p)['minecraft:item']
    ident = d['description']['identifier']; item_ids.add(ident)
    icon = d['components'].get('minecraft:icon')
    key = icon if isinstance(icon, str) else (icon or {}).get('texture') or (icon or {}).get('textures', {}).get('default')
    if key not in item_tex: errors.append(f'item {ident}: ícone {key} sem item_texture')
    if 'minecraft:food' in d['components'] and 'minecraft:use_modifiers' not in d['components']: errors.append(f'{ident}: food sem use_modifiers')
# 5) blocos
block_ids = set()
for p in [p for p in BP if p.startswith('blocks/')]:
    d = load(BP, p)['minecraft:block']
    ident = d['description']['identifier']; block_ids.add(ident)
    mi = d['components']['minecraft:material_instances']['*']['texture']
    if mi not in terrain: errors.append(f'bloco {ident}: textura {mi} sem terrain_texture')
# 6) entidades: BP x RP
rp_entities = {}
for p in [p for p in RP if p.startswith('entity/')]:
    d = load(RP, p)['minecraft:client_entity']['description']
    rp_entities[d['identifier']] = d
geos = {}
for p in [p for p in RP if p.startswith('models/entity/')]:
    for g in load(RP, p)['minecraft:geometry']:
        geos[g['description']['identifier']] = g
anims = {}
for p in [p for p in RP if p.startswith('animations/')]:
    anims.update(load(RP, p)['animations'])
spawn = {load(BP, p)['minecraft:spawn_rules']['description']['identifier'] for p in BP if p.startswith('spawn_rules/')}
for p in [p for p in BP if p.startswith('entities/')]:
    d = load(BP, p)['minecraft:entity']
    ident = d['description']['identifier']
    if ident not in rp_entities: errors.append(f'entidade {ident} sem client entity'); continue
    ce = rp_entities[ident]
    for g in ce['geometry'].values():
        if g not in geos: errors.append(f'{ident}: geometria {g} não existe')
    for t in ce['textures'].values():
        if not png_ok(t): errors.append(f'{ident}: textura {t}.png não existe')
    for a in ce.get('animations', {}).values():
        if a.startswith('animation.') and a not in anims: errors.append(f'{ident}: animação {a} não existe')
    if ident not in spawn: notes.append(f'{ident} sem spawn rule')
    loot = d['components'].get('minecraft:loot', {}).get('table')
    if loot and loot not in BP: errors.append(f'{ident}: loot {loot} não existe')
    # geometria: cubos com UV dentro da textura
    for gname in ce['geometry'].values():
        g = geos.get(gname)
        if not g: continue
        tw, th = g['description']['texture_width'], g['description']['texture_height']
        for bone in g['bones']:
            for c in bone.get('cubes', []):
                w, h, dd = c['size']; u, v = c['uv']
                if u + 2 * (w + dd) > tw or v + h + dd > th: errors.append(f'{gname}/{bone["name"]}: UV fora da textura')
# 7) receitas: resultados e ingredientes existentes
known = item_ids | block_ids
for p in [p for p in BP if p.startswith('recipes/')]:
    d = load(BP, p)
    (kind, r), = [(k, v) for k, v in d.items() if k.startswith('minecraft:recipe')]
    res = r.get('result') or r.get('output')
    res_items = [res] if isinstance(res, (dict, str)) else res
    for it in res_items:
        iid = it if isinstance(it, str) else it.get('item')
        if not iid.startswith('minecraft:') and iid not in known: errors.append(f'receita {p}: resultado {iid} não existe')
    refs = list(r.get('key', {}).values()) + r.get('ingredients', []) + ([r['input']] if 'input' in r else [])
    for it in refs:
        iid = it if isinstance(it, str) else it.get('item') or it.get('tag')
        if iid and ':' in iid and not iid.startswith('minecraft:') and iid not in known: errors.append(f'receita {p}: ingrediente {iid} não existe')
# 8) lang
for p in [p for p in RP if p.endswith('.lang')]:
    for i, line in enumerate(z.read(RP[p]).decode('utf-8').splitlines(), 1):
        if line and not line.startswith('#') and '=' not in line: errors.append(f'{p}:{i} sem "="')
print(f'arquivo: {os.path.basename(path)}')
print(f'BP: {len(BP)} arquivos | RP: {len(RP)} arquivos | itens {len(item_ids)} | blocos {len(block_ids)} | entidades {len(rp_entities)} | receitas {sum(1 for p in BP if p.startswith("recipes/"))}')
for n in notes: print('nota:', n)
print('ERROS:', len(errors))
for e in errors: print(' -', e)
sys.exit(1 if errors else 0)
