"""Coloca cada logo en la entidad que le corresponde: icons/entidades/<id>.<ext>.
Los logos vienen de tools/logos-anteriores (los que traía la app) y se asignan con las mismas reglas de nombre que usaba la app.
El <id> es el nombre de la entidad en minúsculas, sin tildes y con guiones, igual que entId() en src/js/01-calculos.js.
Uso: python3 tools/logos_entidades.py"""
import gzip, json, pathlib, re, shutil, unicodedata
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, DST = ROOT / 'tools' / 'logos-anteriores', ROOT / 'icons' / 'entidades'
# Reglas de nombre → logo (mismo orden que usaba la app: la primera que coincide gana)
REGLAS = [('jmmb bank', 'jmmbbank'), ('leasing confisa|leasconfisa', 'leasing'), ('citinversiones', 'citinversiones'), ('excel', 'excel'), ('inversiones popular', 'popular'),
  ('jmmb', 'jmmb'), ('parval|parallax', 'parval'), ('interval', 'interval'), (r'\bcci\b', 'cci'), (r'inversiones\s*(&|y)\s*reservas', 'reservas'), ('primma', 'primma'),
  ('vertex', 'vertex'), ('bhd.*bolsa|bolsa.*bhd', 'bhd'), ('inversiones santa cruz', 'isc'), ('capitalia', 'cap'), ('united capital', 'uc'),
  ('^apap$|asociaci[oó]n popular', 'apap'), ('la nacional', 'nacional'), ('alaver', 'alaver'), ('duarte', 'duarte'), ('mocana', 'mocana'), ('abonap|bonao', 'abonap'),
  ('maguana', 'maguana'), ('cibao', 'cibao'), ('romana', 'romana'), ('peravia', 'peravia'), ('banfondesa', 'banfondesa'), ('atl[aá]ntico', 'atlantico'),
  ('bancotui|banco tui', 'bancotui'), ('motor cr', 'motor'), ('adopem', 'adopem'), ('^(banco )?uni[oó]n$', 'union'), ('bacc', 'bacc'), ('fihogar', 'fihogar'),
  ('gruficorp', 'gruficorp'), ('bonanza', 'bonanza'), ('confisa', 'confisa'), ('[oó]ptima', 'optima'), ('cofaci', 'cofaci'), ('banreservas|banco de reservas', 'banreservas'),
  ('banco popular|^popular$', 'popularb'), ('santa cruz', 'santacruz'), ('promerica', 'promerica'), ('^(banco )?caribe$', 'caribe'), (r'\bbdi\b', 'bdi'), ('^citi(bank)?$', 'citi'),
  ('qik', 'qik'), ('bhd', 'bhdb'), ('l[oó]pez de haro|^blh$', 'lopez'), ('lafise', 'lafise'), ('bancam[eé]rica', 'bancamerica'), ('scotia', 'scotia'), ('banesco', 'banesco'),
  ('vimenca', 'vimenca'), ('ademi', 'ademi'), ('oficorp', 'oficorp'), ('monumental', 'monumental'), ('nordestana', 'nordestana'), ('agr[ií]cola', 'agricola'), ('bandex|exportaciones', 'bandex')]
# Logos que ocupan todo el recuadro (sin margen blanco alrededor)
MOSAICO = {'bhd', 'isc', 'cap', 'interval', 'uc', 'popular'}

def ent_id(n):
    n = unicodedata.normalize('NFD', n); n = ''.join(c for c in n if not unicodedata.combining(c)).lower().replace('&', ' y ')
    return re.sub(r'[^a-z0-9]+', '-', n).strip('-')

def nombres():
    N = set()
    js = (ROOT / 'src' / 'js' / '02-navegacion-graficos.js').read_text(encoding='utf-8')
    bloque = js[js.index('const ENTS='):js.index('const ALL_ENTS')]
    N |= set(re.findall(r"'([^']+)'", bloque.split('{', 1)[1])) - {''}
    calc = (ROOT / 'src' / 'js' / '01-calculos.js').read_text(encoding='utf-8')
    N |= set(re.findall(r"'([^']+)':\['", calc[calc.index('const INST='):calc.index('const SECTOR=')]))
    d = lambda v: json.load(gzip.open(ROOT / 'tests' / 'web' / 'datos' / f'{v}.json.gz'))
    N |= {r['nombre'] for r in d('mkt_tasas_entidad')}
    N |= {f['administradora'] for f in d('mkt_fondos_rend') if f.get('administradora')}
    N |= {x['nombre'].split(':')[0] for x in d('mkt_series') if (x.get('institucion') or '').startswith('afp_')}
    return sorted(n for n in N if len(n) > 1 and not n.endswith(':'))

def main():
    archivos = {p.stem: p for p in SRC.iterdir() if p.suffix in ('.svg', '.png', '.webp')}
    for old in DST.glob('*'):
        if old.suffix in ('.svg', '.png', '.webp'): old.unlink()
    asignados, mosaico = {}, []
    for n in nombres():
        if re.match(r'afp\b', n, re.I): continue  # las AFP no tienen logo propio en la colección
        key = next((k for rx, k in REGLAS if re.search(rx, n, re.I)), None)
        if not key or key not in archivos: continue
        i = ent_id(n); f = archivos[key]
        shutil.copy(f, DST / f'{i}{f.suffix}')
        asignados[i] = (n, key)
        if key in MOSAICO or f.suffix != '.svg': mosaico.append(i)
    (DST / 'mosaico.txt').write_text('\n'.join(sorted(mosaico)) + '\n', encoding='utf-8')
    for i, (n, k) in sorted(asignados.items()): print(f'{n:55} → {i} ({k})')
    print(len(asignados), 'entidades con logo')

if __name__ == '__main__':
    main()
