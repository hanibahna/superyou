import re,glob,json
src=open('lib/i18n.ts').read()+open('lib/i18n-dict.ts').read()
keys=set()
files=[f for f in glob.glob('app/(shop)/**/*.tsx',recursive=True)+glob.glob('components/*.tsx')+glob.glob('components/home/*.tsx') if '/admin' not in f]
pat=re.compile(r'\b(?:t|tx)\(\s*"((?:[^"\\]|\\.)+)"\s*\)')
for f in files:
    for m in pat.finditer(open(f).read()): keys.add(m.group(1))
def has(k):
    return (json.dumps(k,ensure_ascii=False)+':' in src) or re.search(r'(?<![\w"])'+re.escape(k)+r':',src) is not None if re.fullmatch(r'[A-Za-z_]\w*',k) else (json.dumps(k,ensure_ascii=False)+':' in src)
miss=sorted(k for k in keys if not has(k))
print(len(keys),len(miss))
json.dump(miss,open('lib/i18n-ui-keys.json','w'),ensure_ascii=False,indent=0)
