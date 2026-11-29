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
        if val_before(a) or val_after(b): frag.add(k)
KEEP={'Reviews','Delivery addresses','Guaranteed','Free','Imported','Max','Min','Other','Play','Show','Club points','New','Close','Filters'}
frag={k for k in frag if k not in KEEP and not k.rstrip().endswith((':','!','✓'))}
json.dump(sorted(frag),open('lib/i18n-fragments.json','w'),ensure_ascii=False,indent=0)
print(len(frag))
