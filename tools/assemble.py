"""Une src/ en un solo HTML (el mismo que se publica como artefacto y como base de la PWA)."""
import pathlib,sys,json,hashlib,base64
R=pathlib.Path(__file__).resolve().parent.parent/'src'
def assemble():
    shell=(R/'shell.html').read_text(encoding='utf-8')
    css=''.join(p.read_text(encoding='utf-8') for p in sorted((R/'css').glob('*.css')))
    js=''.join(p.read_text(encoding='utf-8') for p in sorted((R/'js').glob('*.js')))
    import base64
    FAM={'ibm-plex-sans':'IBM Plex Sans','nunito':'Nunito','manrope':'Manrope','fraunces':'Fraunces','work-sans':'Work Sans','source-serif-4':'Source Serif 4','inter':'Inter'}
    fam=lambda st:FAM[st.split('-latin-')[0]]
    fonts=''.join("@font-face{font-family:'%s';font-style:normal;font-display:swap;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(fam(p.stem),p.stem.split('-')[-2],base64.b64encode(p.read_bytes()).decode()) for p in sorted((R/'fonts').glob('*.woff2')))
    # Las fuentes de las otras identidades se cargan solo si la persona elige esa identidad
    fonts+=''.join("@font-face{font-family:'%s';font-style:normal;font-display:swap;font-weight:%s;src:url(fonts/skins/%s) format('woff2')}\n"%(fam(p.stem),p.stem.split('-')[-2],p.name) for p in sorted((R/'fonts'/'skins').glob('*.woff2')))
    # Logos de entidades: icons/entidades/<id>.svg|png|webp, incrustados una sola vez cada uno (funcionan sin conexión y en el artefacto)
    ent=R.parent/'icons'/'entidades'
    MT={'.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'}
    datos,ids={},{}
    mos=set((ent/'mosaico.txt').read_text().split()) if (ent/'mosaico.txt').exists() else set()
    for f in sorted(ent.glob('*')) if ent.exists() else []:
        if f.suffix not in MT: continue
        b=f.read_bytes();h=hashlib.sha1(b).hexdigest()[:10]
        datos.setdefault(h,'data:%s;base64,%s'%(MT[f.suffix],base64.b64encode(b).decode()))
        ids[f.stem]=[h,1 if f.stem in mos else 0]
    js=js.replace('/*@LOGOS*/{}',json.dumps(ids,separators=(',',':')),1).replace('/*@LOGODATA*/{}',json.dumps(datos,separators=(',',':')),1)
    return shell.replace('/*@FONTS*/',fonts,1).replace('/*@CSS*/',css,1).replace('/*@JS*/',js,1)
if __name__=='__main__':
    out=sys.argv[1] if len(sys.argv)>1 else '/home/claude/alcancia.html'
    pathlib.Path(out).write_text(assemble(),encoding='utf-8');print('escrito',out)
