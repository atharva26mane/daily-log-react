from kit import *
import random, sys
P['go']='<path d="M5 12h14M13 6l6 6-6 6"/>'
css='''
.w,.w *{box-sizing:border-box}
@keyframes sw{0%,100%{transform:skewX(-1deg)}50%{transform:skewX(1.2deg)}}
@keyframes cl{from{transform:translateX(-380px)}to{transform:translateX(440px)}}
@keyframes ast{to{background-position:-640px 0}}
@keyframes flo{0%,100%{transform:translate(0,0) rotate(-7deg)}35%{transform:translate(-10px,-8px) rotate(5deg)}70%{transform:translate(7px,8px) rotate(-3deg)}}
@keyframes pln{0%{transform:translate(-360px,18px)}70%,100%{transform:translate(470px,-14px)}}
@keyframes tw{0%,100%{opacity:.15}50%{opacity:1}}
@keyframes fg{to{background-position:-612px 0}}
@keyframes rise{0%{transform:translate(0,24px) scale(.2) rotate(0);opacity:0}9%{opacity:1}70%{opacity:.95}100%{transform:translate(96px,-150px) scale(1.2) rotate(46deg);opacity:0}}
@keyframes br{0%,100%{opacity:.45}50%{opacity:1}}
@keyframes em{0%{transform:translate(0,0);opacity:0}12%{opacity:1}80%{opacity:.8}100%{transform:translate(var(--x),var(--y));opacity:0}}
@keyframes lf{0%{transform:translate(40px,-60px) rotate(0);opacity:0}12%{opacity:1}85%{opacity:1}100%{transform:translate(-120px,230px) rotate(430deg);opacity:0}}
@keyframes fly{from{transform:translate(430px,30px)}50%{transform:translate(170px,-14px)}to{transform:translate(-90px,18px)}}
@keyframes flap{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-.55)}}
.b{display:block;overflow:hidden;color:#fff;text-decoration:none;-webkit-tap-highlight-color:transparent}.b:hover{color:#fff}.b:active .go{transform:scale(.9)}
.b:focus-visible{outline:4px solid #ffd36b;outline-offset:-4px}
.go{transition:transform .2s ease}
.as{background:url(@@w3_astro.webp@@) 0 0/640px 83.700px;animation:ast 1.7s steps(10) infinite}
.fb{background:url(@@w3_flag_blue.webp@@) 0 0/612px 60px}.fw{background:url(@@w3_flag_white.webp@@) 0 0/612px 60px}.fr{background:url(@@w3_flag_red.webp@@) 0 0/612px 60px}.fn{background:url(@@w3_flag_green.webp@@) 0 0/612px 60px}
.fl{animation:fg 1.1s steps(12) infinite}
EXTRA
'''
R=random.Random(3)
def label(name,line,font,size,ink='#ffffff',scrim='rgba(8,14,26,.72)',go='#ffffff',goink='#10202c',wt=800):
    return '<span aria-hidden="true" style="position: absolute; left: 0; right: 0; bottom: 0; height: 120px; background: linear-gradient(180deg, rgba(0,0,0,0), %s)"></span><span style="position: absolute; left: 22px; bottom: 16px; width: 280px; color: %s"><span style="display: block; font-family: %s, system-ui, sans-serif; font-size: %dpx; line-height: 1.08; font-weight: %d">%s</span><span style="display: block; margin-top: 3px; font-size: 16px; line-height: 1.3; font-weight: 600">%s</span></span><span aria-hidden="true" class="go" style="position: absolute; right: 20px; bottom: 20px; width: 48px; height: 48px; border-radius: 24px; background: %s; color: %s; display: grid; place-items: center">%s</span>'%(scrim,ink,font,size,wt,name,line,go,goink,ic('go',24,2.6))
def band(href,name,top,h,inner): return '<a class="b" href="%s.dc.html" aria-label="Open %s" style="position: absolute; left: 0; top: %dpx; width: 390px; height: %dpx">%s</a>'%(href,name,top,h,inner)
def stars(h):
    s=img('w3_sky',0,-232 if h>=300 else -262,390,645)
    s+='<svg aria-hidden="true" viewBox="0 0 390 120" width="390" height="120" style="position: absolute; left: 0; top: 0" fill="#ffffff">'+''.join('<circle cx="%.0f" cy="%.0f" r="%.1f" style="animation: tw %.1fs ease-in-out -%.1fs infinite"/>'%(R.uniform(6,384),R.uniform(6,112),R.choice((.9,1.2,1.6)),R.uniform(2.4,6),R.uniform(0,6)) for i in range(16))+'</svg>'
    s+='<span aria-hidden="true" style="position: absolute; left: 306px; top: 42px; width: 64px; height: 84px; animation: flo 15s ease-in-out infinite"><span class="as" style="position: absolute; left: 0; top: 0; width: 64px; height: 84px"></span></span>'
    s+='<span aria-hidden="true" style="position: absolute; left: 0; top: 126px; animation: pln 34s linear -9s infinite"><span style="position: absolute; left: -200px; top: 14px; width: 212px; height: 4px; border-radius: 3px; background: linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.8)); filter: blur(1px)"></span>'+img('w3_plane',0,0,66,31)+'</span>'
    y0=h-126
    s+=img('w1_cloud_a',0,h-120,250,132,'opacity: .9; animation: cl 120s linear -40s infinite')+img('w1_cloud_b',0,h-86,230,106,'opacity: .9; animation: cl 95s linear -70s infinite')
    ry=lambda x: y0-10+20*4*((x+5)/400)*(1-(x+5)/400)-8*((x+5)/400)
    s+='<svg aria-hidden="true" viewBox="0 0 390 %d" width="390" height="%d" style="position: absolute; left: 0; top: 0" fill="none" stroke="#4a3a2a" stroke-width="1.600"><path d="M%s"/></svg>'%(h,h,'L'.join('%d %.1f'%(x,ry(x)) for x in range(-6,400,14)))
    for i,c in enumerate(('fb','fw','fr','fn','fb','fw','fr')): s+='<span aria-hidden="true" class="fl %s" style="position: absolute; left: %dpx; top: %.0fpx; width: 51px; height: 60px; scale: .84; transform-origin: 50%% 0; animation-delay: -%.2fs"></span>'%(c,10+i*53,ry(36+i*53)-1,i*.17)
    return s+label('Stars to Rooftop','Your water flies the kite','Mukta',31,scrim='rgba(14,30,54,.86)',go='#f6bd1c',goink='#17140c')
def forest(h):
    b=h-58
    s='<span aria-hidden="true" style="position: absolute; inset: 0; background: linear-gradient(180deg, #7dbbd9 0, #bfe0de 46%, #eef0d2 78%)"></span><span aria-hidden="true" style="position: absolute; left: 236px; top: 18px; width: 54px; height: 54px; border-radius: 27px; background: #fffbe9; box-shadow: 0 0 60px 30px rgba(255,240,190,.75)"></span>'
    s+=img('w1_cloud_c',0,14,230,96,'animation: cl 90s linear -44s infinite')+img('w1_hills',-65,b-176,520,170)
    s+='<svg viewBox="0 0 30 14" width="18" height="9" aria-hidden="true" style="position: absolute; left: 0; top: 40px; animation: fly 30s linear -8s infinite"><g style="transform-origin: 15px 9px; animation: flap .5s ease-in-out infinite"><path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" fill="#27424a"/></g></svg>'
    ar={'A':250/540,'B':230/540,'C':280/540}
    for i,(k,x,hh,d) in enumerate((('B',60,120,6.5),('A',122,96,8),('C',176,86,7.2),('B',236,104,6.8),('A',292,130,7.6))): s+=img('w1_mid'+k,round(x-hh*ar[k]/2),b-hh+4,round(hh*ar[k]),hh,'transform-origin: 50%% 100%%; animation: sw %ss ease-in-out -%ds infinite'%(d,i*2),'data-t="%d" data-a="3"'%x)
    s+=img('w1_mistA',-60,b-60,640,110,'opacity: .8')
    ar={'A':430/900,'B':360/900,'C':480/900}
    for i,(k,x,hh,d) in enumerate((('A',14,238,7.4),('C',366,220,8.2),('B',86,150,6.6),('B',322,132,7))): s+=img('w1_near'+k,round(x-hh*ar[k]/2),b+18-hh,round(hh*ar[k]),hh,'transform-origin: 50%% 100%%; animation: sw %ss ease-in-out -%ds infinite'%(d,i*2),'data-t="%d" data-a="5"'%x)
    s+=img('w1_floor',-5,b-34,400,150)
    for i in range(4): s+=img('w1_leaf'+'AB'[i%2],170+i*52,20,13,10,'animation: lf %ds linear -%ds infinite'%(9+i*2,i*3))
    return s+label('Forest to Shore','Your water raises the tide','&quot;Plus Jakarta Sans&quot;',27,scrim='rgba(6,26,18,.90)',go='#ffd36b',goink='#10302a')
def volcano(h):
    t=h-250+16
    s='<span aria-hidden="true" style="position: absolute; inset: 0; background: linear-gradient(180deg, #17162f 0, #372a50 24%, #7d4160 48%, #cf6b4c 68%, #ffb56c 84%)"></span><span aria-hidden="true" style="position: absolute; left: 110px; top: -40px; width: 220px; height: 200px; background: radial-gradient(closest-side, rgba(255,130,60,.45), rgba(255,130,60,0)); animation: br 5s ease-in-out infinite"></span>'
    for i in range(6):
        w,hh=((96,84),(108,88),(94,94))[i%3]; s+='<span aria-hidden="true" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx">'%(213-w//2,t+10-hh//2,w,hh)+img('w2_puff%d'%(i%3),0,0,w,hh,'animation: rise 13s linear -%.1fs infinite'%(i*2.17))+'</span>'
    s+=img('w2_top',0,t,390,500)
    ar={'A':330/700,'B':290/700}
    for i,(k,x,hh,d) in enumerate((('A',4,168,8),('B',384,184,8.6),('B',342,112,7.2))): s+=img('w2_pine'+k,round(x-hh*ar[k]/2),h+10-hh,round(hh*ar[k]),hh,'transform-origin: 50%% 100%%; animation: sw %ss ease-in-out -%ds infinite'%(d,i*2),'data-t="%d" data-a="4"'%x)
    for i in range(9): s+='<span aria-hidden="true" style="--x: %dpx; --y: -%dpx; position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; border-radius: 50%%; background: #ffc36a; box-shadow: 0 0 7px 2px rgba(255,130,40,.75); animation: em %.1fs linear -%.1fs infinite"></span>'%(R.randint(-30,60),R.randint(50,120),R.randint(200,228),t+R.randint(18,30),*(2*[R.randint(2,4)]),R.uniform(3,7),R.uniform(0,7))
    return s+label('Volcano to Foundry','Your water cools the steel','&quot;Barlow Condensed&quot;',33,scrim='rgba(16,8,8,.90)',go='#ffa036',goink='#2b0f03',wt=700)
def ocean(h):
    s='<span aria-hidden="true" style="position: absolute; inset: 0; background: linear-gradient(180deg, #8fd0e8 0, #dff1ee 58px, #54c0d6 96px, #1f8fb8 150px, #0c5b8c 100%)"></span>'
    s+=img('w4_top',0,46,390,56)
    s+='<span aria-hidden="true" style="position: absolute; left: 0; top: 78px; width: 390px; height: 70px; overflow: hidden"><span class="oea" style="position: absolute; left: 0; top: 0; width: 1040px; height: 85px; animation: wa 12s linear infinite"></span></span>'
    s=s.replace('<span aria-hidden="true" style="position: absolute; left: 0; top: 78px','<span aria-hidden="true" style="position: absolute; left: 218px; top: 4px; width: 110px; height: 100px; transform-origin: 50% 86%; animation: bt 5.4s ease-in-out infinite">'+img('w4_boat',0,0,110,100)+'</span><span aria-hidden="true" style="position: absolute; left: 0; top: 78px')
    s+='<span aria-hidden="true" style="position: absolute; left: 0; top: 100px; animation: gor 30s linear -14s infinite"><span class="otu" style="display: block; width: 150px; height: 115px; scale: .78; transform-origin: 0 0"></span></span>'
    s+='<span aria-hidden="true" style="position: absolute; left: 0; top: 122px; animation: gor 21s linear -12s infinite">'+''.join('<span class="ofi" style="position: absolute; left: %dpx; top: %dpx; width: 66px; height: 42px; scale: .5; transform-origin: 0 0; animation-delay: -%.2fs"></span>'%(x,y,i*.11) for i,(x,y) in enumerate(((0,0),(30,16),(36,-12),(66,4),(74,24),(100,-8))))+'</span>'
    s+=''.join('<span aria-hidden="true" style="--x: 6px; --y: -120px; position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; border-radius: 50%%; border: 1.200px solid rgba(235,252,255,.9); animation: em %.1fs ease-in -%.1fs infinite"></span>'%(R.randint(20,370),h-24,w,w,R.uniform(4,8),R.uniform(0,8)) for w in (6,8,5,9,6,7))
    return s+label('Ocean Depth','Your water dives the submarine','Quicksand',29,scrim='rgba(2,26,46,.92)',go='#ff7a4a',goink='#06283d',wt=700)
def monsoon(h):
    s='<span aria-hidden="true" style="position: absolute; inset: 0; background: linear-gradient(180deg, #5d727d 0, #9fb0b6 90px, #c4d1d0 190px)"></span>'
    s+=img('w5_st0',0,-40,430,163,'filter: brightness(.88); animation: cl5 150s linear -70s infinite')+img('w5_hills',0,20,390,380)
    s+=''.join('<span aria-hidden="true" class="wf5" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; background-size: %dpx 90px"></span>'%(x,y,w,hh,round(w*1.5)) for x,y,w,hh in ((248,122,7,44),(214,114,5,38),(39,80,6,38),(319,142,6,40)))
    s+=img('w1_mistB',-90,110,640,110,'opacity: .75')+'<span aria-hidden="true" style="position: absolute; left: 0; top: 94px; width: 390px; height: 52px; overflow: hidden"><span style="position: absolute; left: 0; top: 0; animation: tr5 30s linear -7s infinite">'+img('w5_train',0,0,742,58)+'</span></span>'+img('w5_via',0,136,390,165)
    for k,x,y,w,hh,d,t in (('A',-92,58,190,278,7.2,30),('B',302,70,168,248,6.4,340)): s+=img('w5_palm'+k,x,y,w,hh,'transform-origin: 46%% 100%%; animation: pm5 %.1fs ease-in-out -%.1fs infinite'%(d,d/3),'data-t="%d" data-a="5"'%t)
    s+='<span aria-hidden="true" class="rn5" style="position: absolute; left: 0; top: -320px; width: 470px; height: %dpx"></span>'%(h+330)
    return s+label('Monsoon Ghats','Your water fills the dam','&quot;Anek Latin&quot;',30,scrim='rgba(8,24,18,.92)',go='#d92c3f',goink='#ffffff',wt=700)
BANDS=[('Himalaya','Stars to Rooftop',336,stars),('Monsoon','Monsoon Ghats',246,monsoon),('Forest','Forest to Shore',236,forest),('Ocean','Ocean Depth',240,ocean),('Volcano','Volcano to Foundry',254,volcano)]
EXTRA='''@keyframes cl5{from{transform:translateX(-440px)}to{transform:translateX(400px)}}
@keyframes pm5{0%,100%{transform:skewX(-1.2deg) rotate(-.5deg)}50%{transform:skewX(3.2deg) rotate(1.1deg)}}
@keyframes tr5{0%{transform:translateX(-760px)}58%,100%{transform:translateX(400px)}}
@keyframes wf5{to{background-position:0 90px}}
@keyframes rn5{to{transform:translate(-64px,300px)}}
.wf5{background-image:url(@@w5_fall.webp@@);animation:wf5 1.1s linear infinite;opacity:.9;border-radius:40%/8%;-webkit-mask:linear-gradient(90deg,transparent,#000 34% 66%,transparent);mask:linear-gradient(90deg,transparent,#000 34% 66%,transparent)}
.rn5{background-image:repeating-linear-gradient(102deg,transparent 0 19px,rgba(236,247,255,.5) 19px 20px,transparent 20px 45px);-webkit-mask:repeating-linear-gradient(180deg,#000 0 30px,transparent 30px 60px);mask:repeating-linear-gradient(180deg,#000 0 30px,transparent 30px 60px);animation:rn5 .62s linear infinite}
@keyframes wa{to{transform:translateX(-520px)}}
@keyframes bt{0%,100%{transform:translateY(-2px) rotate(-1.8deg)}50%{transform:translateY(3px) rotate(2deg)}}
@keyframes gor{from{transform:translateX(-190px)}to{transform:translateX(430px)}}
@keyframes tt{to{background-position:-1800px 0}}
@keyframes fi{to{background-position:-528px 0}}
.oea{background:url(@@w4_edgeA.webp@@) 0 0/520px 85px repeat-x}.otu{background:url(@@w4_turtle.webp@@) 0 0/1800px 115px;animation:tt 1.9s steps(12) infinite}.ofi{background:url(@@w4_fish3.webp@@) 0 0/528px 42px;animation:fi .62s steps(8) infinite}'''
FONTS='Anek+Latin:wght@700&family=Quicksand:wght@700&family=Mukta:wght@600;700;800&family=Plus+Jakarta+Sans:wght@800&family=Barlow+Condensed:wght@700'
if __name__=='__main__':
    S=[];y=0
    for i,(f,n,h,fn) in enumerate(BANDS): S.append(band(f,n,y,h,fn(h))); y+=h
    S.append('<h1 style="position: absolute; left: 22px; top: 40px; width: 280px; margin: 0; font-size: 31px; line-height: 1.12; font-weight: 800; letter-spacing: -0.01em; color: #ffffff; pointer-events: none">Where do you want to spend today?</h1>')
    J=js(mount="this.to = setTimeout(() => this.gust(), 1800); this.iv = setInterval(() => this.gust(), 11000);",more='''gust() { this.all('[data-t]', (n) => { const a = +n.dataset.a, k = (d) => 'skewX(' + d + 'deg)'; n.animate([{ transform: k(0) }, { transform: k(-a), offset: 0.2 }, { transform: k(a * 0.6), offset: 0.46 }, { transform: k(-a * 0.34), offset: 0.7 }, { transform: k(0) }], { duration: 3000, delay: (390 - n.dataset.t) * 2.2, easing: 'ease-in-out', composite: 'add' }); }); }''',vals='x: 0')
    page('Worlds','Choose your world',FONTS,'Mukta','#0d1722','#ffffff',css.replace('EXTRA',EXTRA),'\n'.join(S),'',J,y,bodybg='#0d1722')
