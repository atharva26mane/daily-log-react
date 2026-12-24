import json, os, re
R='/home/claude/redesign/src/'; IDS='/home/claude/art/ids.json'
P={'bell':'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>','plus':'<path d="M12 5v14M5 12h14"/>','drop':'<path d="M12 3s7 7.500 7 12a7 7 0 0 1-14 0c0-4.500 7-12 7-12z"/>','home':'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>','clock':'<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3 2"/>','more':'<path d="M5 7h14M5 12h14M5 17h14"/>','mic':'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>','undo':'<path d="M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2"/>','check':'<path d="M5 12.500l4.500 4.500L19 7"/>','sun':'<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>','moon':'<path d="M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z"/>','rain':'<path d="M7 14a4 4 0 0 1 .5-8A5.500 5.500 0 0 1 18 7.500 3.300 3.300 0 0 1 17.500 14zM8.500 17.500l-1 3M12.500 17.500l-1 3M16.500 17.500l-1 3"/>','cloud':'<path d="M7 18a4.500 4.500 0 0 1 .5-9A5.800 5.800 0 0 1 18.500 10.500 3.800 3.800 0 0 1 18 18z"/>','snow':'<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M12 6.500l2-2M12 6.500l-2-2M12 17.500l2 2M12 17.500l-2 2"/>','fire':'<path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500.3 1.500 1 2 1.800 2.200C10.500 8.500 10.500 5.500 12 3z"/>','bolt':'<path d="M13 2.500L5 13.500h6l-1 8 8-11h-6z"/>','x':'<path d="M6 6l12 12M18 6L6 18"/>','whale':'<path d="M3 11c0 5 4 8 9 8 4 0 7-2 8-6 0-2 0-3 1-4-2 .5-3 0-4-1 0 2 1 3 2 3-2 1-4 1-6 0-3-1.500-10-3-10 0zM7.500 13h.01"/>','foot':'<path d="M8 21c-2-2-3-5-2-8 1-2 3-2 4-1 1-1 3-1 4 1 1 3 0 6-2 8zM5 8.500V6M9.500 7.500V4.500M14 8.500V6"/>'}
def ic(n,s=24,w=2,c=''): return '<svg aria-hidden="true" width="%s" height="%s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"%s>%s</svg>'%(s,s,w,c,P[n])
def img(f,x,y,w,h,extra='',attr='',alt=''):
    al='alt="%s"'%alt; hid='' if alt else ' aria-hidden="true"'
    return '<img src="@@%s.webp@@" %s%s %s style="position: absolute; left: %spx; top: %spx; width: %spx; height: %spx%s">'%(f,al,hid,attr,x,y,w,h,'; '+extra if extra else '')
def morelink(nav):
    if 'More</button>' not in nav: return nav
    k=nav.index('More</button>'); i=nav.rindex('<button',0,k); return nav[:i]+'<a href="Worlds.dc.html" aria-label="More, change world"'+nav[i+7:k].replace('style="','style="color: inherit; text-decoration: none; -webkit-tap-highlight-color: transparent; ',1)+'More</a>'+nav[k+len('More</button>'):]
def page(fn,title,fonts,fam,bg,ink,css,world,nav,js,H,W=390,extra_root='',bodybg=None,lang='en'):
    h='''<!doctype html>
<html lang="%s">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=%s&display=swap">
<style>
body{margin:0;background:%s}
a{color:%s}a:hover{color:%s}
button{font-family:inherit;cursor:pointer;color:inherit;border:0;padding:0;background:none;-webkit-tap-highlight-color:transparent}
button:active{transform:scale(.96)}
input{font-family:inherit;outline:none}input:focus-visible,button:focus-visible{outline:3px solid #ffd36b;outline-offset:2px}
.w img{display:block;max-width:none;user-select:none;pointer-events:none}
%s
@media (prefers-reduced-motion:reduce){.w *{animation:none!important;transition:none!important}}
</style>
</helmet>
<div ref="{{ root }}" class="w" style="position: relative; width: 100%%; max-width: 480px; margin: 0 auto; overflow: clip; background: %s; color: %s; font-family: %s, system-ui, sans-serif%s">
<div style="position: relative; width: %dpx; height: %dpx; zoom: {{ z }}">
%s
</div>
%s
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
%s
}
</script>
</body>
</html>
'''%(lang,title,fonts,bodybg or bg,ink,ink,css.strip(),bg,ink,fam,extra_root,W,H,world.strip(),morelink(nav).strip(),W,H,js.strip())
    open(R+fn+'.dc.html','w').write(h); print(fn,len(h),'chars'); return h
# shared logic: size, water, to-dos, gusts
JS='''constructor(p) { super(p); this.state = { z: 1, ml: %(ml)d, last: 0, done: {}, %(st)s }; this.root = (el) => { this.el = el; }; }
componentDidMount() {
const el = this.el; if (!el) return;
const fit = () => { const z = Math.round((el.clientWidth / 390) * 1000) / 1000; if (z > 0 && z !== this.state.z) this.setState({ z }); };
fit(); if (window.ResizeObserver) { this.ro = new ResizeObserver(fit); this.ro.observe(el); }
this.still = window.matchMedia('(prefers-reduced-motion: reduce)');
%(mount)s
}
componentWillUnmount() { if (this.ro) this.ro.disconnect(); clearInterval(this.iv); clearTimeout(this.to); }
all(q, f) { if (this.el && !(this.still && this.still.matches)) this.el.querySelectorAll(q).forEach(f); }
add(n) { this.setState((s) => { const ml = Math.min(2500, s.ml + n); return { ml, last: ml - s.ml }; }); %(onadd)s }
undo() { this.setState((s) => ({ ml: s.ml - s.last, last: 0 })); }
tick(k) { this.setState((s) => ({ done: Object.assign({}, s.done, { [k]: !s.done[k] }) })); %(ontick)s }
%(more)s
renderVals() {
const s = this.state, ml = s.ml, f = ml / 2500, fmt = (n) => n.toLocaleString('en-IN');
const row = (k) => ({ go: () => this.tick(k), on: !!s.done[k], line: s.done[k] ? 'line-through' : 'none', dim: s.done[k] ? 0.65 : 1 });
return { root: this.root, z: s.z, ml: fmt(ml), left: ml >= 2500 ? 'Goal reached' : fmt(2500 - ml) + ' ml to go', pct: Math.round(f * 100) + '%%',
a100: () => this.add(100), a200: () => this.add(200), a250: () => this.add(250), a500: () => this.add(500), undo: () => this.undo(), bill: row('bill'), call: row('call'),
%(vals)s };
}'''
def js(ml=1250,st='x: 0',mount='',onadd='',ontick='',more='',vals=''): return JS%dict(ml=ml,st=st,mount=mount,onadd=onadd,ontick=ontick,more=more,vals=vals)
