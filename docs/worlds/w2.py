from kit import *
T0=196; M0=T0+392; F0=M0+1123; Q0=F0+606; H=Q0+606
IRON='#1b191c'; CR='#ffe9d2'; MOLT='#ffa036'
css='''
.w,.w *{box-sizing:border-box}
@keyframes sw{0%,100%{transform:skewX(-.8deg)}50%{transform:skewX(.9deg)}}
@keyframes rise{0%{transform:translate(0,34px) scale(.22) rotate(0);opacity:0}9%{opacity:1}70%{opacity:.95}100%{transform:translate(150px,-246px) scale(1.55) rotate(46deg);opacity:0}}
@keyframes flow{to{transform:translateY(400px)}}
@keyframes br{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes em{0%{transform:translate(0,0);opacity:0}12%{opacity:1}80%{opacity:.8}100%{transform:translate(var(--x),var(--y));opacity:0}}
@keyframes bob{0%,100%{transform:translateY(-2px) rotate(-1.6deg)}50%{transform:translateY(3px) rotate(1.8deg)}}
@keyframes hang{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(1.7deg)}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes wv{to{transform:translateX(-130px)}}
@keyframes st{0%{transform:translate(0,10px) scale(.4);opacity:0}25%{opacity:.75}100%{transform:translate(16px,-120px) scale(1.5);opacity:0}}
@keyframes bub{0%{transform:translateY(0);opacity:0}15%{opacity:.8}100%{transform:translateY(-84px);opacity:0}}
@keyframes fl{0%,93%,96%,100%{opacity:0}94%,97%{opacity:.9}}
@keyframes nw{0%,100%{box-shadow:0 0 0 0 rgba(255,160,54,.8)}60%{box-shadow:0 0 0 14px rgba(255,160,54,0)}}
@keyframes tw{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes py{to{transform:translateY(var(--p))}}
.py{animation:py linear both;animation-timeline:scroll();animation-range:0 620px}
.m1{-webkit-mask:url(@@w2_mask1.webp@@) 0 0/390px 1515px no-repeat;mask:url(@@w2_mask1.webp@@) 0 0/390px 1515px no-repeat}
.m2{-webkit-mask:url(@@w2_mask2.webp@@) 0 0/390px 620px no-repeat;mask:url(@@w2_mask2.webp@@) 0 0/390px 620px no-repeat}
.fw{background:url(@@w2_flow.webp@@) 0 0/390px 400px}
.pl{background:url(@@w2_plate.webp@@) 0 0/100% 100%}.tg{background:url(@@w2_tag.webp@@) 0 0/100% 100%}.nv{background:url(@@w2_nav.webp@@) 0 0/100% 100%}
.hot{background:linear-gradient(180deg,#ffc56b,#ff9326 58%,#f07412);color:#2b0f03;box-shadow:0 0 22px rgba(255,140,40,.55),inset 0 1px 0 rgba(255,255,255,.55)}
.w input::placeholder{color:#d2c0ae;opacity:1}
.c{font-family:"Barlow Condensed","Barlow",sans-serif}
.sea{transition:transform 1.5s cubic-bezier(.3,.9,.4,1)}.vw{transition:transform 1s cubic-bezier(.3,1.3,.5,1)}
'''
S=[]; a=S.append
import random; R=random.Random(4)
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 390px; height: 640px; background: linear-gradient(180deg, #17162f 0%, #372a50 22%, #7d4160 44%, #cf6b4c 60%, #ffb56c 74%)"></div>')
a('<svg aria-hidden="true" viewBox="0 0 390 220" width="390" height="220" style="position: absolute; left: 0; top: 0" fill="#ffffff">'+''.join('<circle cx="%.0f" cy="%.0f" r="%.1f" opacity="%.2f"/>'%(R.uniform(0,390),R.uniform(0,190)**1.0,R.choice((.6,.8,1.1)),R.uniform(.2,.7)) for i in range(46))+'</svg>')
a('<div class="py" aria-hidden="true" style="--p: 120px; position: absolute; left: 0; top: 0; width: 390px; height: 420px"><div style="position: absolute; left: 60px; top: 60px; width: 300px; height: 260px; background: radial-gradient(closest-side, rgba(255,130,60,.40), rgba(255,130,60,0)); animation: br 5s ease-in-out infinite"></div>')
P=[('0',150,132),('1',176,142),('2',150,150)]
for i in range(8):
    n,w,h=P[i%3]; a('<div data-pf="%d" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx">'%(i,212-w//2+(i%3-1)*7,T0-h//2-10,w,h)+img('w2_puff'+n,0,0,w,h,'animation: rise 15s linear -%.1fs infinite'%(i*1.875))+'</div>')
a('<svg viewBox="0 0 90 120" width="90" height="120" style="position: absolute; left: 236px; top: 40px; animation: fl 9s linear infinite" fill="none" stroke="#fff3ff" stroke-width="2.200" stroke-linejoin="round"><path d="M52 2l-12 30 15 6-22 30 12 5-18 42M40 32l-18 16M45 73l20 14"/></svg>')
a('</div>')
a(img('w2_top',0,T0,390,500)); a(img('w2_mid',0,M0,390,1123.5)); a(img('w2_bot',0,F0,390,620))
a('<div aria-hidden="true" class="m1" style="position: absolute; left: 0; top: %dpx; width: 390px; height: 1515px; overflow: hidden; animation: br 4.600s ease-in-out infinite"><div class="fw" style="position: absolute; left: 0; top: -400px; width: 390px; height: 1920px; opacity: .8; animation: flow 11s linear infinite"></div></div>'%T0)
a('<div aria-hidden="true" class="m2" style="position: absolute; left: 0; top: %dpx; width: 390px; height: 620px; overflow: hidden"><div class="fw" style="position: absolute; left: 0; top: -400px; width: 390px; height: 1020px; animation: flow 3.200s linear infinite"></div></div>'%F0)
for x,y,r in ((206,T0+26,60),(196,M0+440,110),(195,M0+980,170),(160,F0+385,120)): a('<div aria-hidden="true" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; background: radial-gradient(closest-side, rgba(255,150,50,.42), rgba(255,110,30,0)); animation: br %.1fs ease-in-out infinite"></div>'%(x-r,y-r,2*r,2*r,3+r/60))
# trees in the valley move
tr=[('C',30,96,470,6,.9),('C',352,104,474,7,1.1),('C',70,70,462,6.6,.8),('A',8,214,592,8,2.2),('B',378,236,594,8.6,2.2),('B',336,150,586,7.2,1.8)]
ar={'A':330/700,'B':290/700,'C':.5}
for i,(k,x,h,b,d,g) in enumerate(tr): a(img('w2_pine'+k,round(x-h*ar[k]/2),b-h,round(h*ar[k]),h,'transform-origin: 50%% 100%%; animation: sw %ss ease-in-out -%ds infinite'%(d,i),'data-t="%d" data-a="%s"'%(x,g*1.6)))
# embers
def emb(n,x0,x1,y0,y1,rise,seed,sz=(2,4)):
    q=random.Random(seed); return ''.join('<span style="--x: %dpx; --y: -%dpx; position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; border-radius: 50%%; background: #ffc36a; box-shadow: 0 0 7px 2px rgba(255,130,40,.75); animation: em %.1fs linear -%.1fs infinite"></span>'%(q.randint(-40,60),q.randint(rise//2,rise),q.randint(x0,x1),q.randint(y0,y1),s_,s_,q.uniform(4,9),q.uniform(0,9)) for s_ in [q.randint(*sz) for i in range(n)])
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 390px; height: 100px">'+emb(9,200,232,T0+20,T0+34,110,1)+emb(8,120,260,T0+300,T0+380,150,2)+emb(10,90,290,M0+930,M0+990,260,3)+emb(12,140,176,F0+390,F0+410,170,5)+'</div>')
a('<button aria-label="Make the volcano erupt" onClick="{{ erupt }}" style="position: absolute; left: 0; top: 170px; width: 390px; height: 400px"></button>')
# greeting
a('<div style="position: absolute; left: 22px; right: 22px; top: 50px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; color: #fff4e6"><div><h1 class="c" style="margin: 0; font-size: 40px; line-height: .98; font-weight: 700">Good afternoon,<br>Badshah</h1><div style="margin-top: 9px; font-size: 16px; font-weight: 600">Thursday 24 December</div></div><button aria-label="Make the volcano erupt" onClick="{{ erupt }}" class="hot" style="flex: none; width: 48px; height: 48px; border-radius: 24px; display: grid; place-items: center">'+ic('fire',26,2.1)+'</button></div>')
# next
y=M0+18
a('<section aria-label="Next" class="pl" style="position: absolute; left: 16px; top: %dpx; width: 358px; height: 146px; padding: 24px 26px 0 28px; color: %s; filter: drop-shadow(0 14px 22px rgba(0,0,0,.55))"><div style="display: flex; align-items: center; justify-content: space-between; gap: 12px"><div><div style="font-size: 15px; font-weight: 600; color: #ffb866">Next, at 3:15 pm</div><h2 class="c" style="margin: 2px 0 0; font-size: 34px; line-height: 1; font-weight: 700">Drink 200 ml</h2></div><button onClick="{{ a200 }}" class="hot c" style="height: 54px; padding: 0 20px; border-radius: 12px; font-size: 22px; font-weight: 700">Drank it</button></div><div style="margin-top: 15px; display: flex; align-items: center; gap: 12px"><div style="flex: 1; height: 8px; border-radius: 4px; background: #0b0a0c; box-shadow: 0 1px 0 rgba(255,255,255,.10)"><div style="height: 8px; width: {{ pct }}; border-radius: 4px; background: #57c7ea; transition: width 1.2s ease"></div></div><div style="font-size: 14px; font-weight: 600">{{ left }}</div></div></section>'%(y,CR))
# to do tags on a chain
y=M0+322
a('<h2 class="c" style="position: absolute; left: 20px; top: %dpx; margin: 0; font-size: 28px; line-height: 1; font-weight: 700; color: #ffffff">To do</h2>'%y)
for i,(k,t,w) in enumerate((('bill','Pay phone bill','today'),('call','Call home','7 pm'))):
    yy=y+38+i*66
    a('<button onClick="{{ %s.go }}" class="tg" style="position: absolute; left: 14px; top: %dpx; width: 196px; height: 60px; display: flex; align-items: center; gap: 12px; padding: 0 26px 0 14px; text-align: left; color: %s"><span style="flex: none; width: 32px; height: 32px; border-radius: 6px; border: 2.500px solid #b9a99a; display: grid; place-items: center"><sc-if value="{{ %s.on }}" hint-placeholder-val="{{ false }}"><span class="hot" style="flex: none; width: 32px; height: 32px; border-radius: 6px; display: grid; place-items: center">%s</span></sc-if></span><span style="opacity: {{ %s.dim }}"><span class="c" style="display: block; font-size: 21px; line-height: 1.05; font-weight: 600; text-decoration: {{ %s.line }}">%s</span><span style="display: block; font-size: 14px; font-weight: 500; color: #ffc98f">%s</span></span></button>'%(k,yy,CR,k,ic('check',20,3.2),k,k,t,w))
# the day floats on the lava
y=M0+494
a('<h2 class="c" style="position: absolute; left: 20px; top: %dpx; margin: 0; font-size: 28px; line-height: 1; font-weight: 700; color: #ffffff">Your day so far</h2>'%y)
rv=[(M0+462,234),(M0+505,200),(M0+549,227),(M0+614,239),(M0+686,252),(M0+751,247),(M0+816,222)]
def rx(yy):
    for (y0,x0),(y1,x1) in zip(rv,rv[1:]):
        if y0<=yy<=y1: return x0+(x1-x0)*(yy-y0)/(y1-y0)
    return rv[-1][1]
for i,(t,n) in enumerate((('6:30','Woke up,<br>slept 7 h 40 min'),('8:15','Poha and tea'),('9:40','500 ml water'),('1:10','Rice, dal<br>and bhindi'))):
    yy=y+44+i*58; x=rx(yy+16)
    a('<div class="tg c" style="position: absolute; left: %dpx; top: %dpx; width: 62px; height: 34px; display: grid; place-items: center; font-size: 19px; font-weight: 600; color: #ffd9ad; animation: bob %.1fs ease-in-out -%ds infinite">%s</div><div class="c" style="position: absolute; left: 20px; top: %dpx; width: %dpx; height: 48px; display: flex; align-items: center; font-size: 21px; line-height: 1.08; font-weight: 600; color: #ffffff; text-shadow: 0 1px 6px #000000">%s</div>'%(round(x-31),yy,3.6+i*.5,i,t,yy-7,round(x-31-26),n))
yy=y+44+4*58+20
a('<div class="nv" style="position: absolute; left: 16px; top: %dpx; width: 358px; height: 66px; display: flex; align-items: center; padding: 0 10px 0 28px; filter: drop-shadow(0 10px 18px rgba(0,0,0,.6))"><label for="v1" style="position: absolute; width: 1px; height: 1px; overflow: hidden">What happened next</label><input id="v1" placeholder="What happened next?" style="flex: 1; min-width: 0; border: 0; background: none; font-size: 18px; font-weight: 500; color: %s"><button aria-label="Speak" class="hot" style="width: 46px; height: 46px; border-radius: 10px; display: grid; place-items: center; animation: nw 2.400s ease-out infinite">%s</button></div>'%(yy,CR,ic('mic',22)))
# foundry gears turn
for x,y,s,d,rv_ in ((512,312,120,26,''),(640-24,214-2,74,17,'reverse'),(608,157,46,12,''),(120+0,290,96,22,'reverse'),(40,250,80,20,'')):
    a(img('w2_gear',round((x if x<540 else x-0)*.7222-s/2) if x<540 else round((x-120)*.7222-s/2),round(F0+y*.7222-s/2),s,s,'animation: spin %ds linear infinite %s; opacity: .96'%(d,rv_)))
# rail with the week
a('<div aria-hidden="true" style="position: absolute; left: 0; top: %dpx; width: 390px; height: %dpx; background: linear-gradient(180deg, rgba(16,13,14,0) 0, #141113 70px, #0d0c0e 60%%, #0a090b)"></div>'%(F0+552,H-F0-552))
a('<h2 class="c" style="position: absolute; left: 20px; top: %dpx; margin: 0; font-size: 30px; line-height: 1; font-weight: 700; color: #ffffff">Your week on the chain</h2><p style="position: absolute; left: 20px; top: %dpx; margin: 0; width: 350px; font-size: 15px; line-height: 1.35; font-weight: 500; color: #ffd9ad">Reach your water goal and that day cools to steel.</p>'%(Q0-22,Q0+14))
ry=Q0+48
wk=[('Fri',1),('Sat',0),('Sun',1),('Mon',1),('Tue',0),('Wed',1)]
for i,(d,g) in enumerate(wk):
    x=16+i*48; L=(26,34,24,38,28,34)[i]
    a('<div style="position: absolute; left: %dpx; top: %dpx; width: 42px; height: 160px; transform-origin: 50%% 0; animation: hang %.1fs ease-in-out -%.1fs infinite" data-h="%d">'%(x,ry+14,4.6+i*.35,i*1.3,i)+img('w2_chain',15,0,12,109,'clip-path: inset(0 0 %dpx 0)'%(109-L-6))+img('w2_ing'+('Cold' if g else 'Warm'),0,L-6,42,84,'','','%s, %s'%(d,'goal reached' if g else 'goal missed'))+'<div class="c" style="position: absolute; left: 0; top: %dpx; width: 42px; text-align: center; font-size: 19px; font-weight: 600; color: %s; text-shadow: 0 1px 3px %s">%s</div></div>'%(L+28,'#141b21' if g else '#3a0f02','rgba(255,255,255,.5)' if g else 'rgba(255,220,120,.7)',d))
# tank
ty=ry+146
a('<div style="position: absolute; left: 30px; top: %dpx; width: 330px; height: 184px; overflow: hidden; background: linear-gradient(180deg, #0a0c0f, #14181c); border-radius: 16px">'%(ty+29))
a('<div data-pour="1" aria-hidden="true" style="position: absolute; left: 26px; top: -4px; width: 13px; height: 190px; border-radius: 7px; background: linear-gradient(90deg, #bfeeff, #58c3e6 55%, #2b93bd); opacity: 0"></div>')
a('<div class="sea" style="position: absolute; left: 0; top: 0; width: 330px; height: 200px; background: linear-gradient(180deg, #62c5cc 0, #3aa3bb 60px, #1c7199 190px); transform: translateY({{ lvl }})"><svg aria-hidden="true" viewBox="0 0 460 16" width="460" height="16" style="position: absolute; left: 0; top: -9px; animation: wv 3.400s linear infinite" fill="#6fcbd2" opacity=".95"><path d="M0 9 '+' '.join('q16.250 -6 32.500 0t32.500 0' for i in range(8))+'V16H0z"/></svg>'+img('w1_sea',-30,4,390,430,'')+'<svg aria-hidden="true" viewBox="0 0 460 16" width="460" height="16" style="position: absolute; left: 0; top: -6px; animation: wv 2.600s linear infinite" fill="none" stroke="#e6fbff" stroke-width="1.600" opacity=".9"><path d="M0 9 '+' '.join('q16.250 -6 32.500 0t32.500 0' for i in range(8))+'"/></svg></div>')
a('<div aria-hidden="true">'+''.join('<span style="position: absolute; left: %dpx; top: 170px; width: %dpx; height: %dpx; border-radius: 50%%; border: 1.500px solid rgba(225,248,255,.85); animation: bub %.1fs linear -%.1fs infinite"></span>'%(258+(i*13)%46,4+i%3*2,4+i%3*2,2.2+i*.3,i*.7) for i in range(6))+'</div>')
a(img('w2_ingHot',250,16,58,116))
a('<div class="sea" aria-hidden="true" style="position: absolute; left: 240px; top: 0; width: 90px; height: 200px; overflow: hidden; transform: translateY({{ lvl }})"><div class="sea" style="position: absolute; left: 0; top: 0; width: 90px; height: 200px; transform: translateY({{ lvlN }})">'+img('w2_ingCold',10,16,58,116,'filter: brightness(.92) saturate(1.3)')+'</div></div>')
a('</div>')
a(img('w2_chain',306,ry+14,12,109,'')+img('w2_chain',306,ry+100,12,109,'clip-path: inset(0 0 24px 0)'))
a('<div aria-hidden="true" style="position: absolute; left: 270px; top: %dpx; width: 90px; height: 90px">'%(ty+6)+''.join(img('w2_puff%d'%(i%3),-8+i*14,20,70,62,'filter: grayscale(1) brightness(2.6); animation: st %.1fs ease-out -%.1fs infinite'%(3.6+i*.5,i*1.2),'data-st="%d"'%i) for i in range(4))+'</div>')
a(img('w2_tank',0,ty,390,310)); a(img('w2_rail',0,ry-8,390,30))
a('<div class="c" style="position: absolute; left: 301px; top: %dpx; width: 46px; height: 28px; border-radius: 6px; background: #57c7ea; color: #06222d; display: grid; place-items: center; font-size: 19px; font-weight: 700">Thu</div>'%(ry+62))
a('<section aria-label="Water today" style="position: absolute; left: 48px; top: %dpx; color: #ffffff"><h2 class="c" style="margin: 0; font-size: 82px; line-height: .86; font-weight: 700; text-shadow: 0 2px 14px rgba(0,30,46,.75)">{{ ml }}</h2><div style="margin-top: 8px; font-size: 17px; font-weight: 600; text-shadow: 0 1px 8px rgba(0,30,46,.9)">{{ sea }}</div></section>'%(ty+44))
a('<button aria-label="Undo last" onClick="{{ undo }}" style="position: absolute; left: 44px; top: %dpx; height: 44px; padding: 0 14px 0 10px; border-radius: 10px; background: rgba(8,26,34,.72); color: #ffffff; display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600">%sUndo</button>'%(ty+164,ic('undo',20,2.2)))
for i,(n,k,x,w) in enumerate(((100,'100',30,52),(200,'200',112,60),(250,'250',200,66),(500,'500',290,74))):
    a('<button aria-label="Add %d ml" onClick="{{ a%s }}" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: 92px">%s<span class="c" style="position: absolute; left: -6px; right: -6px; bottom: 0; text-align: center; font-size: 22px; line-height: 1; font-weight: 700; color: #ffffff; text-shadow: 0 1px 4px #000000">+%d</span></button>'%(n,k,x,ty+218,max(w,56),img('w2_valve',(max(w,56)-w)//2,round((70-w)/2),w,w,'transform: rotate({{ t%s }})'%k,'class="vw"'),n))
nav='<nav aria-label="Main" style="position: sticky; bottom: 0; z-index: 5; margin-top: -92px; height: 92px; display: flex; align-items: center; justify-content: center"><div class="nv" style="width: calc(100% - 24px); height: 72px; filter: drop-shadow(0 10px 22px rgba(0,0,0,.7)); display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: center; justify-items: center; padding: 0 16px; color: #e8d5c3">'
for n,i in (('Home','home'),('Water','drop'),('Add','plus'),('History','clock'),('More','more')):
    if n=='Add': nav+='<button aria-label="Add" class="hot" style="width: 56px; height: 52px; border-radius: 12px; display: grid; place-items: center">'+ic('plus',28,2.8)+'</button>'
    else: nav+='<button style="width: 60px; height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 12px; font-weight: 600; %s">'%('color: #ffab4d' if n=='Home' else '')+ic(i,23,2.4 if n=='Home' else 2)+n+'</button>'
nav+='</div></nav>'
J=js(st="n: { 100: 0, 200: 0, 250: 0, 500: 0 }",mount="this.to = setTimeout(() => this.gust(), 2200); this.iv = setInterval(() => this.gust(), 17000);",
onadd="this.setState((s) => ({ n: Object.assign({}, s.n, { [n]: (s.n[n] || 0) + 1 }) })); this.steam();",ontick='',
more='''gust() { this.all('[data-t]', (n) => { const a = +n.dataset.a, k = (d) => 'skewX(' + d + 'deg)'; n.animate([{ transform: k(0) }, { transform: k(-a), offset: 0.2 }, { transform: k(a * 0.6), offset: 0.46 }, { transform: k(-a * 0.34), offset: 0.7 }, { transform: k(0) }], { duration: 3200, delay: (390 - n.dataset.t) * 2.2, easing: 'ease-in-out', composite: 'add' }); }); }
steam() {
this.all('[data-pour]', (n) => n.animate([{ opacity: 0, transform: 'scaleY(0)', transformOrigin: '50% 0' }, { opacity: 0.95, transform: 'scaleY(1)', transformOrigin: '50% 0', offset: 0.18 }, { opacity: 0.95, transform: 'none', transformOrigin: '50% 0', offset: 0.8 }, { opacity: 0, transform: 'none', transformOrigin: '50% 0' }], { duration: 1500, easing: 'ease-in' }));
this.all('[data-st]', (n) => n.animate([{ scale: '1' }, { scale: '2.4', offset: 0.4 }, { scale: '1' }], { duration: 2600, easing: 'ease-out' }));
this.all('[data-h]', (n) => n.animate([{ rotate: '0deg' }, { rotate: '5deg' }, { rotate: '-4deg' }, { rotate: '2deg' }, { rotate: '0deg' }], { duration: 2400, delay: n.dataset.h * 60, easing: 'ease-in-out' }));
}
erupt() {
this.gust();
this.all('[data-pf]', (n) => n.animate([{ scale: '1' }, { scale: '1.7', offset: 0.35 }, { scale: '1' }], { duration: 5200, delay: n.dataset.pf * 90, easing: 'ease-out' }));
this.all('[data-b]', (n) => { const x = +n.dataset.x, h = +n.dataset.y; n.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1, easing: 'cubic-bezier(.2,.7,.5,1)' }, { transform: 'translate(' + x * 0.5 + 'px,' + -h + 'px) scale(1.1)', opacity: 1, offset: 0.45, easing: 'cubic-bezier(.5,0,.8,.4)' }, { transform: 'translate(' + x + 'px,190px) scale(.7)', opacity: 0 }], { duration: 2300, delay: n.dataset.b * 110 }); });
if (this.el && !(this.still && this.still.matches)) this.el.animate([{ translate: '0 0' }, { translate: '2px -2px' }, { translate: '-2px 2px' }, { translate: '2px 1px' }, { translate: '-1px -1px' }, { translate: '0 0' }], { duration: 420, iterations: 2 });
}''',
vals="""erupt: () => this.erupt(), lvl: Math.round(172 - f * 166) + 'px', lvlN: Math.round(f * 166 - 172) + 'px', sea: ml >= 2500 ? 'Goal reached. Today is steel' : 'ml today, ' + (2500 - ml).toLocaleString('en-IN') + ' to go',
t100: s.n[100] * 144 + 'deg', t200: s.n[200] * 144 + 'deg', t250: s.n[250] * 144 + 'deg', t500: s.n[500] * 144 + 'deg'""")
q=random.Random(8)
a('<div aria-hidden="true" style="position: absolute; left: 208px; top: %dpx; width: 10px; height: 10px">'%(T0+20)+''.join('<span data-b="%d" data-x="%d" data-y="%d" style="position: absolute; left: 0; top: 0; width: %dpx; height: %dpx; border-radius: 50%%; background: radial-gradient(circle, #ffe08a, #ff6a1a 70%%); box-shadow: 0 0 12px 4px rgba(255,120,30,.8); opacity: 0"></span>'%(i,q.choice((-1,1))*q.randint(30,150),q.randint(40,140),w,w) for i,w in enumerate((7,9,6,10,7,8,6,9,7,5)))+'</div>')
page('Volcano','Volcano to Foundry','Barlow+Condensed:wght@500;600;700&family=Barlow:wght@500;600;700','Barlow','#0a090b',CR,css,'\n'.join(S),nav,J,H,bodybg='#0a090b')
