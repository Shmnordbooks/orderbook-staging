"""python3 -I pack.py issue.html "Subject" -> issue-preview.html (images inside) and issue.eml (Outlook draft, images attached inline)."""
import sys,re,os,json,base64,html
from email.message import EmailMessage
from email.policy import SMTP
here=os.path.dirname(os.path.abspath(__file__)); src,subj=sys.argv[1:3]; h=open(src,encoding='utf-8').read()
loc={i['img']:i['local'] for v in json.load(open(here+'/plan.json')).values() for i in [v['shoes'],v['pedals'],v['lazer'],v['pro']]+v['focus']['items'] if 'local' in i}
def find(u):
    u=html.unescape(u); m=re.search(r'/vi/([^/]+)/',u)
    f=loc.get(u) or (f'yt-{m[1]}.jpg' if m else u.rsplit('/',1)[1]); p=f'{here}/img/{f}'
    return p if os.path.exists(p) else None
urls=list(dict.fromkeys(re.findall(r'<img src="([^"]+)"',h))); miss=[u for u in urls if not find(u)]
pv=ml=h; parts=[]
for n,u in enumerate(urls):
    p=find(u)
    if not p: continue
    b=open(p,'rb').read()
    pv=pv.replace(f'src="{u}"','src="data:image/jpeg;base64,'+base64.b64encode(b).decode()+'"')
    cid=f'img{n}@dealernews'; ml=ml.replace(f'src="{u}"',f'src="cid:{cid}"'); parts.append((b,cid,os.path.basename(p)))
if miss: sys.exit('MISSING PHOTOS: '+' '.join(miss))
base=src[:-5]; open(base+'-preview.html','w',encoding='utf-8').write(pv)
m=EmailMessage(policy=SMTP); m['Subject']=subj; m['X-Unsent']='1'
m.set_content('Dealer News. Please view this email in HTML.\n'); m.add_alternative(ml,subtype='html')
for b,c,f in parts: m.get_payload()[1].add_related(b,'image','jpeg',cid=f'<{c}>',filename=f,disposition='inline')
open(base+'.eml','wb').write(m.as_bytes()); print('embedded',len(parts),'missing',miss,os.path.getsize(base+'.eml')//1024,'KB')
