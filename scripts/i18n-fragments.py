# Finds interface texts that are only a piece of a sentence (used next to a number, a name or other words).
# Those are not translated piece by piece: the page shows the whole sentence and it is translated as one.
import re, glob, json
files=[f for f in glob.glob('app/(shop)/**/*.tsx',recursive=True)+glob.glob('components/*.tsx')+glob.glob('components/home/*.tsx') if '/admin' not in f]
call=re.compile(r'(\$?)\{(?:t|tx)\(\s*"((?:[^"\\]|\\.)+)"\s*\)\}')
frag=set()
for f in files:
    s=open(f).read()
    for m in call.finditer(s):
        k=json.loads('"'+m.group(2)+'"')
        a=s[:m.start()].rstrip(' \t'); b=s[m.end():].lstrip(' \t')
        pa=a[-1:] ; nb=b[:1]
        if m.group(1):  # inside a template string
            if not (pa=='`' and nb=='`'): frag.add(k)
            continue
        if pa in ('=','(',',','?',':','&','|','[') : 
            continue  # a prop or an expression, not text
        # the neighbour must be a value the page inserts (a number, a name, another text), not an icon or a tag
        def val_before(a):
            if not a.endswith('}'): return bool(re.search(r"[A-Za-z0-9$%,.]$", a)) and not a.endswith('=>')
            i=a.rfind('{'); e=a[i+1:-1]
            return '<' not in e and '&&' not in e and e.strip() not in ('" "',"' '") and bool(re.search(r'[A-Za-z]', e))
        def val_after(b):
            if not b.startswith('{'): return bool(re.match(r"[A-Za-z0-9$%]", b))
            j=b.find('}'); e=b[1:j]
            return '<' not in e and '&&' not in e and e.strip() not in ('" "',"' '") and not e.strip().startswith('/*') and bool(re.search(r'[A-Za-z]', e))
        if val_before(a) or val_after(b) or re.search(r'</(b|strong|em)>$', a) or re.match(r'<(b|strong|em)\b', b): frag.add(k)
# texts chosen inside an expression ({a ? t("X") : t("Y")}) that sits next to a value or more words
blk=re.compile(r'\{([^{}]*\b(?:t|tx)\(\s*"(?:[^"\\]|\\.)+"\s*\)[^{}]*)\}')
for f in files:
    s2=open(f).read()
    for m in blk.finditer(s2):
        inner=m.group(1)
        if re.fullmatch(r'\s*(?:t|tx)\(\s*"(?:[^"\\]|\\.)+"\s*\)\s*',inner) or '<' in inner or '=>' in inner: continue
        a2=s2[:m.start()].rstrip(' \t'); b2=s2[m.end():].lstrip(' \t')
        if a2[-1:] in ('=','(',',','$'): continue
        nb=b2[:1]; pa=a2[-1:]
        near_after = nb=='{' and '<' not in b2[1:b2.find('}')] and '&&' not in b2[1:b2.find('}')] and b2[1:b2.find('}')].strip() not in ('" "',"' '")
        near_after = near_after or bool(re.match(r'<(b|strong|em|span)\b',b2)) or bool(re.match(r'[A-Za-z0-9$]',b2))
        near_before = pa=='}' or bool(re.search(r'</(b|strong|em|span)>$',a2)) or bool(re.search(r'[A-Za-z0-9.,]$',a2))
        if near_after or near_before:
            for k in re.findall(r'(?:t|tx)\(\s*"((?:[^"\\]|\\.)+)"\s*\)',inner): frag.add(json.loads('"'+k+'"'))
KEEP={'Reviews','Delivery addresses','Guaranteed','Free','Imported','Max','Min','Other','Play','Show','Club points','New','Close','Filters'}
frag={k for k in frag if k not in KEEP and not k.rstrip().endswith((':','!','✓'))}
json.dump(sorted(frag),open('lib/i18n-fragments.json','w'),ensure_ascii=False,indent=0)
print(len(frag))
