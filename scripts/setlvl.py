# usage: python scripts/setlvl.py <id> <extra-or-''> <row0> ... <row9>
import re, sys
p='src/levels.ts'; s=open(p,encoding='utf8').read()
id_, extra, rows = sys.argv[1], sys.argv[2], sys.argv[3:]
a=s.index(f"{{ id: '{id_}'"); m=re.search(r"\n      \{ id: |\n    \],", s[a+5:]); end=a+5+m.start()
obj=s[a:end]; name=re.search(r"name: '([^']*)'", obj).group(1); hint=re.search(r"hint: '([^']*)'", obj)
for r in rows: assert len(r)==16, (r,len(r))
body=",\n        ".join(f"'{r}'" for r in rows)
o=f"{{ id: '{id_}', name: '{name}', " + (f"hint: '{hint.group(1)}', " if hint else "") + f"map: [\n        {body}]" + (f", {extra}" if extra else "") + " },"
s=s[:a]+o+s[end:]; open(p,'w',encoding='utf8').write(s)
