from kit import *
import random, math, sys
sys.path.insert(0,'/home/claude/art/src')
INK='#16233f'; YEL='#f6bd1c'
VY=950; RY=1192; TY=2030; WY=2398; H=WY+206
css='''
.w,.w *{box-sizing:border-box}
@keyframes sw{0%,100%{transform:skewX(-.8deg)}50%{transform:skewX(.9deg)}}
@keyframes cl{from{transform:translateX(-380px)}to{transform:translateX(440px)}}
@keyframes ast{to{background-position:-800px 0}}
@keyframes flo{0%,100%{transform:translate(0,0) rotate(-7deg)}35%{transform:translate(-16px,-12px) rotate(5deg)}70%{transform:translate(9px,12px) rotate(-3deg)}}
@keyframes orb{from{transform:translate(-150px,64px) rotate(-6deg)}to{transform:translate(430px,-52px) rotate(9deg)}}
@keyframes pln{0%{transform:translate(-360px,26px)}70%,100%{transform:translate(470px,-22px)}}
@keyframes tw{0%,100%{opacity:.15}50%{opacity:1}}
@keyframes aur{0%,100%{transform:skewX(-8deg) scaleY(.9);opacity:.35}50%{transform:skewX(6deg) scaleY(1.12);opacity:.85}}
@keyframes fg{to{background-position:-612px 0}}
@keyframes sag{0%,100%{transform:translateY(0)}50%{transform:translateY(3px)}}
@keyframes hng{0%,100%{transform:rotate(-1.1deg) skewX(-1deg)}50%{transform:rotate(1.2deg) skewX(1.4deg)}}
@keyframes smk{0%{transform:translate(0,0) scale(.4);opacity:0}18%{opacity:.8}100%{transform:translate(17px,-58px) scale(1.9);opacity:0}}
@keyframes drv{0%{offset-distance:0%;opacity:0}3%{opacity:1}92%{opacity:1}96%,100%{offset-distance:100%;opacity:0}}
@keyframes kt{0%,100%{transform:translateX(-8px) rotate(-9deg)}30%{transform:translateX(7px) rotate(8deg)}62%{transform:translateX(-3px) rotate(-3deg)}80%{transform:translateX(10px) rotate(12deg)}}
@keyframes fly{from{transform:translate(430px,30px)}50%{transform:translate(170px,-14px)}to{transform:translate(-90px,18px)}}
@keyframes flap{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-.55)}}
@keyframes nw{0%,100%{box-shadow:0 0 0 0 rgba(246,189,28,.85)}60%{box-shadow:0 0 0 14px rgba(246,189,28,0)}}
@keyframes py{to{transform:translateY(var(--p))}}
.py{animation:py linear both;animation-timeline:scroll();animation-range:0 620px}
.as{background:url(@@w3_astro.webp@@) 0 0/800px 104.600px;animation:ast 1.7s steps(10) infinite}
.fb{background:url(@@w3_flag_blue.webp@@) 0 0/612px 60px}.fw{background:url(@@w3_flag_white.webp@@) 0 0/612px 60px}.fr{background:url(@@w3_flag_red.webp@@) 0 0/612px 60px}.fn{background:url(@@w3_flag_green.webp@@) 0 0/612px 60px}
.fl{animation:fg 1.1s steps(12) infinite}
.bd{background:url(@@w3_board.webp@@) 0 0/100% 100%}.ca{background:url(@@w3_clothA.webp@@) 0 0/100% 100%}.cb{background:url(@@w3_clothB.webp@@) 0 0/100% 100%}
.bus{offset-path:path("BUSPATH");offset-rotate:auto;animation:drv 30s linear -6s infinite}
.k{transition:transform 1.8s cubic-bezier(.35,.9,.4,1)}
.w input::placeholder{color:#5a5140;opacity:1}
'''
RP=[(318,-16),(322,34),(250,66),(130,84),(66,104),(52,132),(84,156),(200,176),(312,196),(342,224),(318,252),(210,272),(96,290),(52,316),(66,346),(180,370),(300,388),(340,414),(322,444),(220,466),(130,486),(100,520),(96,560)]
from scipy.interpolate import CubicSpline
import numpy as np
Pn=np.array(RP,float); d=np.r_[0,np.cumsum(np.hypot(*np.diff(Pn,axis=0).T))]; q=CubicSpline(d,Pn)(np.linspace(0,d[-1],64))
bp='M%.0f %.0f'%tuple(q[0])+''.join('Q%.0f %.0f %.1f %.1f'%(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2) for a,b in zip(q[1:],q[2:]))
css=css.replace('BUSPATH',bp)
S=[]; a=S.append; R=random.Random(7)
SH='text-shadow: 0 1px 3px rgba(4,24,14,.95), 0 0 14px rgba(4,24,14,.7)'
# sky behind everything
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 390px; height: %dpx; background: linear-gradient(180deg, #0d1722 0, #a8c7d2 600px, #b4ced3 900px, #a9c6bd 1100px, #7fa58a 1250px, #87ab98 1690px, #9cc4dc 1790px, #cfe0dc 1950px, #f6dcb8 2100px, #f6dcb8 2300px, #3a3428 2480px)"></div>'%H)
a('<div class="py" aria-hidden="true" style="--p: 60px; position: absolute; left: 0; top: 0; width: 390px; height: 645px">'+img('w3_sky',0,0,390,645))
a('<div style="position: absolute; left: 205px; top: 8px; width: 170px; height: 170px">'+''.join('<span style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; border-radius: 50%%; background: linear-gradient(180deg, rgba(90,255,180,0), rgba(90,255,180,.34) 60%%, rgba(90,255,180,0)); filter: blur(7px); transform-origin: 50%% 100%%; animation: aur %.1fs ease-in-out -%.1fs infinite"></span>'%(x,y,w,h,dd,dd*i/3) for i,(x,y,w,h,dd) in enumerate(((0,0,26,110,7),(34,22,30,118,9),(74,40,24,100,6.4),(112,52,34,112,8.2))))+'</div>')
a('<svg viewBox="0 0 390 330" width="390" height="330" style="position: absolute; left: 0; top: 0" fill="#ffffff">'+''.join('<circle cx="%.0f" cy="%.0f" r="%.1f" style="animation: tw %.1fs ease-in-out -%.1fs infinite"/>'%(R.uniform(6,384),R.uniform(6,320),R.choice((.9,1.2,1.6)),R.uniform(2.4,6),R.uniform(0,6)) for i in range(26))+'</svg>')
a('<div style="position: absolute; left: 0; top: 176px; animation: orb 58s linear -21s infinite">'+img('w3_sat',0,0,118,73)+'</div>')
a('</div>')
a('<div class="py" style="--p: 90px; position: absolute; left: 0; top: 0; width: 390px; height: 400px"><button aria-label="Astronaut" onClick="{{ hey }}" style="position: absolute; left: 262px; top: 196px; width: 80px; height: 105px; animation: flo 15s ease-in-out infinite"><span class="as" style="position: absolute; left: 0; top: 0; width: 80px; height: 105px"></span></button>')
a('<sc-if value="{{ say }}" hint-placeholder-val="{{ false }}"><div style="position: absolute; right: 122px; top: 186px; width: 200px; background: #ffffff; color: %s; border-radius: 18px 18px 4px 18px; padding: 9px 14px; font-size: 16px; line-height: 1.3; font-weight: 700">I can see your kite from up here!</div></sc-if></div>'%INK)
a('<div class="py" aria-hidden="true" style="--p: 40px; position: absolute; left: 0; top: 344px; width: 390px; height: 60px"><div style="position: absolute; left: 0; top: 0; animation: pln 34s linear -9s infinite"><div style="position: absolute; left: -250px; top: 19px; width: 268px; height: 5px; border-radius: 3px; background: linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.8)); filter: blur(1px)"></div>'+img('w3_plane',0,0,84,39)+'</div></div>')
for f,y,w,h,dd,dl in (('a',452,250,132,120,-40),('b',486,230,106,95,-70),('c',470,290,120,150,-20)): a('<div class="py" aria-hidden="true" style="--p: 30px; position: absolute; left: 0; top: %dpx; width: 390px; height: %dpx">'%(y,h)+img('w1_cloud_'+f,0,0,w,h,'opacity: .9; animation: cl %ds linear %ds infinite'%(dd,dl))+'</div>')
# greeting
a('<div style="position: absolute; left: 22px; top: 48px; color: #ffffff"><h1 style="margin: 0; font-size: 34px; line-height: 1.12; font-weight: 800; letter-spacing: -0.01em">Good afternoon,<br>Badshah</h1><div style="margin-top: 4px; font-size: 16px; font-weight: 600">Thursday 24 December</div></div>')
# week on prayer flags
def ry(x): t=(x+5)/400; return 506+44*4*t*(1-t)*.5-14*t
a('<div style="position: absolute; left: 0; top: 0; width: 390px; height: 640px; animation: sag 5s ease-in-out infinite"><svg aria-hidden="true" viewBox="0 0 390 640" width="390" height="640" style="position: absolute; left: 0; top: 0" fill="none" stroke="#4a3a2a" stroke-width="2"><path d="M%s"/></svg>'%('L'.join('%d %.1f'%(x,ry(x)) for x in range(-6,400,14))))
wk=[('Fri','fb',1,'blue'),('Sat','fw',0,'white'),('Sun','fr',1,'red'),('Mon','fn',1,'green'),('Tue','fw',0,'yellow'),('Wed','fb',1,'blue')]
for i,(dn,cc,g,col) in enumerate(wk):
    x=10+i*53; y=ry(x+26)-1
    pic='<span class="fl %s" style="position: absolute; left: 0; top: 0; width: 51px; height: 60px; animation-delay: -%.2fs"></span>'%(cc,i*.17) if g else img('w3_limp_'+col,12,0,26,58,'transform-origin: 50%% 0; animation: hng %.1fs ease-in-out infinite'%(4+i*.3))
    a('<div role="img" aria-label="%s, %s" style="position: absolute; left: %dpx; top: %.1fpx; width: 51px; height: 84px">%s<span style="position: absolute; left: 0; top: 60px; width: 51px; text-align: center; font-size: 15px; line-height: 1.2; font-weight: 800; color: %s; text-shadow: 0 0 6px #ffffff, 0 0 3px #ffffff">%s</span></div>'%(dn,'goal reached' if g else 'goal missed',x,y,pic,INK,dn))
x=10+6*53; y=ry(x+26)-1
a('<div role="img" aria-label="Thu, today" style="position: absolute; left: %dpx; top: %.1fpx; width: 51px; height: 84px"><sc-if value="{{ goal }}" hint-placeholder-val="{{ false }}"><span class="fl fw" style="position: absolute; left: 0; top: 0; width: 51px; height: 60px"></span></sc-if><sc-if value="{{ notGoal }}" hint-placeholder-val="{{ true }}">%s</sc-if><span style="position: absolute; left: 4px; top: 60px; width: 43px; text-align: center; font-size: 15px; line-height: 1.4; font-weight: 800; color: #ffffff; background: %s; border-radius: 11px">Thu</span></div>'%(x,y,img('w3_limp_white',12,0,26,58,'transform-origin: 50% 0; animation: hng 4.4s ease-in-out infinite'),INK))
a('</div>')
# road board on the ledge
a(img('w3_post',64,700,14,96)+img('w3_post',312,700,14,96)); a(img('w3_ledge',0,722,390,180))
a('<section aria-label="Next" class="bd" style="position: absolute; left: 16px; top: 606px; width: 358px; height: 140px; padding: 26px 22px 0 28px; color: #17140c; filter: drop-shadow(0 12px 16px rgba(10,24,40,.35))"><div style="display: flex; align-items: center; justify-content: space-between; gap: 10px"><div><div style="font-size: 16px; line-height: 1.25; font-weight: 700">Next, at 3:15 pm</div><h2 style="margin: 0; font-size: 31px; line-height: 1.15; font-weight: 800; letter-spacing: -0.01em">Drink 200 ml</h2><div style="margin-top: 3px; font-size: 16px; line-height: 1.25; font-weight: 700">{{ left }}</div></div><button onClick="{{ a200 }}" style="flex: none; height: 58px; padding: 0 20px; border-radius: 12px; background: #17140c; color: %s; font-size: 18px; font-weight: 800">Drank it</button></div></section>'%YEL)
a('<p style="position: absolute; left: 60px; top: 812px; width: 270px; margin: 0; text-align: center; font-size: 16px; line-height: 1.35; font-weight: 700; color: #ffffff; text-shadow: 0 1px 4px rgba(20,14,8,.95)">A flag flies for every day you reached your water goal</p>')
# village with smoke, washing line with to-dos
a(img('w3_vill',0,VY,390,278)); a(img('w1_mistA',-90,VY+206,640,96,'opacity: .5'))
for i,(x,y) in enumerate(((92,82),(120,66),(152,60),(174,50))):
    a('<div aria-hidden="true" style="position: absolute; left: %dpx; top: %dpx; width: 20px; height: 20px">'%(x*1.0,VY+y+14)+''.join('<span style="position: absolute; left: 0; top: 0; width: 13px; height: 13px; border-radius: 50%%; background: rgba(255,255,255,.62); filter: blur(3px); animation: smk 5.4s linear -%.1fs infinite"></span>'%(k*1.35+i*.6) for k in range(4))+'</div>')
a('<h2 style="position: absolute; left: 22px; top: 900px; margin: 0; font-size: 27px; line-height: 1.2; font-weight: 800; color: %s">To do</h2>'%INK)
a('<svg aria-hidden="true" viewBox="0 0 390 40" width="390" height="40" style="position: absolute; left: 0; top: 942px" fill="none" stroke="#f4efe2" stroke-width="2.200"><path d="M-4 6Q195 34 394 2"/></svg>')
for i,(k,t,w,x,y,c) in enumerate((('bill','Pay phone bill','today',10,952,'ca'),('call','Call home','7 pm',212,951,'cb'))):
    a('<button onClick="{{ %s.go }}" class="%s" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: 94px; transform-origin: 50%% 0; animation: hng %.1fs ease-in-out -%ds infinite; color: %s; text-align: left; padding: 14px 10px 8px 16px; filter: drop-shadow(0 7px 8px rgba(10,30,20,.35))">%s%s<span style="display: flex; align-items: center; gap: 10px"><span style="flex: none; width: 28px; height: 28px; border-radius: 8px; border: 2.500px solid %s; display: grid; place-items: center"><sc-if value="{{ %s.on }}" hint-placeholder-val="{{ false }}"><span style="width: 28px; height: 28px; flex: none; border-radius: 8px; background: #2f9a55; color: #ffffff; display: grid; place-items: center">%s</span></sc-if></span><span style="opacity: {{ %s.dim }}"><span style="display: block; font-size: 17px; line-height: 1.2; font-weight: 800; text-decoration: {{ %s.line }}">%s</span><span style="display: block; font-size: 15px; line-height: 1.25; font-weight: 600">%s</span></span></span></button>'%(k,c,x,y,(192,166)[i],4.6+i,i*2,INK,img('w3_pin',22,-9,11,26),img('w3_pin',(156,132)[i],-9,11,26),INK,k,ic('check',18,3.2),k,k,t,w))
a('<div aria-hidden="true" style="position: absolute; left: 0; top: %dpx; width: 390px; height: 60px">'%(VY+110)+''.join('<svg viewBox="0 0 30 14" width="%d" height="%d" style="position: absolute; left: 0; top: %dpx; animation: fly %ds linear %ds infinite"><g style="transform-origin: 15px 9px; animation: flap %ss ease-in-out infinite"><path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" fill="#ffffff"/></g></svg>'%(w,w*.47,t,dd,dl,fl) for w,t,dd,dl,fl in ((18,8,30,-6,.5),(14,20,30,-7.4,.44),(16,0,30,-8.8,.56)))+'</div>')
# the road is the day
a(img('w3_road',0,RY,390,530))
a('<h2 style="position: absolute; left: 22px; top: %dpx; margin: 0; font-size: 27px; line-height: 1.2; font-weight: 800; color: #ffffff; %s">Your road today</h2>'%(RY+8,SH))
a('<div aria-hidden="true" style="position: absolute; left: 0; top: %dpx; width: 390px; height: 530px"><div class="bus" style="position: absolute; left: 0; top: 0; width: 34px; height: 23px">%s</div></div>'%(RY,img('w3_bus',0,0,34,23)))
for i,(t,n,x,y) in enumerate((('6:30','Woke up,<br>slept 7 h 40 min',124,98),('8:15','Poha and tea',20,196),('9:40','500 ml water',124,296),('1:10','Rice, dal and<br>bhindi',20,396))):
    a('<div style="position: absolute; left: %dpx; top: %dpx; width: 240px; height: 64px; display: flex; align-items: center; gap: 6px"><span style="flex: none; position: relative; width: 56px; height: 64px">%s<span style="position: absolute; left: 0; top: 14px; width: 55px; text-align: center; font-size: 16px; line-height: 1.2; font-weight: 800; color: #17140c">%s</span></span><span style="font-size: 18px; line-height: 1.18; font-weight: 700; color: #ffffff; %s">%s</span></div>'%(x,RY+y,img('w3_mile',0,0,56,64),t,SH,n))
ar={'A':430/900,'B':360/900,'C':480/900}
for i,(k,x,b,h,dd) in enumerate((('A',370,RY+578,236,7.6),('B',10,RY+572,214,6.8),('C',74,RY+586,138,7.4),('B',316,RY+586,122,8.4))): a(img('w1_near'+k,round(x-h*ar[k]/2),b-h,round(h*ar[k]),h,'transform-origin: 50%% 100%%; animation: sw %.1fs ease-in-out -%ds infinite'%(dd,i),'data-t="%d" data-a="3.4"'%max(0,min(390,x))))
a(img('w1_mistB',-90,RY+500,640,120,'opacity: .7'))
yy=RY+530
a('<div style="position: absolute; left: 16px; top: %dpx; width: 358px; height: 62px; border-radius: 14px; background: #fffdf4; border: 3px solid #17140c; display: flex; align-items: center; padding: 0 5px 0 18px"><label for="h1" style="position: absolute; width: 1px; height: 1px; overflow: hidden">What happened next</label><input id="h1" placeholder="What happened next?" style="flex: 1; min-width: 0; border: 0; background: none; font-size: 18px; font-weight: 600; color: #17140c"><button aria-label="Speak" style="width: 46px; height: 46px; border-radius: 10px; background: %s; color: #17140c; display: grid; place-items: center; animation: nw 2.4s ease-out infinite">%s</button></div>'%(yy,YEL,ic('mic',22)))
# town, kite
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 1800px; width: 390px; height: 330px; overflow: hidden">'+img('w1_cloud_a',0,120,260,138,'opacity: .75; animation: cl 130s linear -30s infinite')+img('w1_cloud_b',0,30,220,100,'opacity: .7; animation: cl 100s linear -80s infinite')+'</div>')
for x,y,w,dd,hue in ((60,2004,26,6,200),(150,2046,18,5,80),(362,2058,15,7,300)): a('<div aria-hidden="true" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx; transform-origin: 50%% 200%%; animation: kt %ds ease-in-out infinite">%s</div>'%(x,y,w,round(w*1.2),dd,img('w3_kite',0,0,w,round(w*1.2),'filter: hue-rotate(%ddeg)'%hue)))
a(img('w3_town',0,TY,390,474))
HX_,HY=225,TY+273
a('<div aria-hidden="true" class="k" style="position: absolute; left: %dpx; top: %dpx; width: 110px; height: 500px; transform-origin: 0 100%%; transform: scaleY({{ ks }})"><svg viewBox="0 0 110 500" width="110" height="500" fill="none" stroke="#ffffff" stroke-width="1.600" style="display: block; overflow: visible"><path vector-effect="non-scaling-stroke" d="M0 500Q84 300 84 0"/></svg></div>'%(HX_,HY-500))
a('<div class="k" style="position: absolute; left: %dpx; top: %dpx; width: 112px; height: 134px; transform: translateY({{ ky }})"><div data-k="1" style="position: absolute; left: 0; top: 0; width: 112px; height: 134px; transform-origin: 50%% 46%%; animation: kt 7s ease-in-out infinite">%s</div></div>'%(HX_+84-56,HY-61,img('w3_kite',0,0,112,134)))
a('<section aria-label="Water today" style="position: absolute; left: 22px; top: 1806px; color: %s"><h2 style="margin: 0; font-size: 66px; line-height: 1; font-weight: 800; letter-spacing: -0.03em">{{ ml }}</h2><div style="font-size: 18px; line-height: 1.3; font-weight: 700; width: 210px">{{ kite }}</div><button aria-label="Undo last" onClick="{{ undo }}" style="margin-top: 12px; height: 46px; padding: 0 16px 0 12px; border-radius: 23px; background: %s; color: #ffffff; display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 700">%sWind back</button></section>'%(INK,INK,ic('undo',20,2.2)))
# reels on the parapet
a(img('w3_wall',0,WY,390,210))
for i,(n,k,x,w) in enumerate(((100,'100',4,78),(200,'200',88,88),(250,'250',182,96),(500,'500',284,106))):
    h=round(w*120/220); a('<button aria-label="Add %d ml" onClick="{{ a%s }}" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: 100px"><span class="rl" style="position: absolute; left: 0; bottom: 48px; width: %dpx; height: %dpx">%s</span><span style="position: absolute; left: 0; right: 0; bottom: 6px; text-align: center; font-size: 22px; line-height: 1.2; font-weight: 800; color: #ffffff; text-shadow: 0 1px 3px rgba(30,18,6,.9)">+%d</span></button>'%(n,k,x,WY-18,w,w,h,img('w3_firki%d'%i,0,0,w,h),n))
nav='<nav aria-label="Main" style="position: sticky; bottom: 0; z-index: 5; margin-top: -84px; height: 84px; display: flex; align-items: flex-end; justify-content: center"><div style="width: 100%; height: 76px; background: #fffdf4; border-top: 4px solid #17140c; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: center; justify-items: center; color: #17140c">'
for n,i in (('Home','home'),('Water','drop'),('Add','plus'),('History','clock'),('More','more')):
    if n=='Add': nav+='<button aria-label="Add" style="width: 62px; height: 62px; margin-top: -26px; background: none; display: grid; place-items: center"><span style="width: 46px; height: 46px; border-radius: 9px; transform: rotate(45deg); background: %s; border: 3.500px solid #17140c; display: grid; place-items: center"><span style="transform: rotate(-45deg); display: grid">%s</span></span></button>'%(YEL,ic('plus',26,3))
    else: nav+='<button style="width: 62px; height: 60px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; font-size: 13px; line-height: 1.2; font-weight: %s">'%('800; color: #b3400a' if n=='Home' else '600')+ic(i,23,2.6 if n=='Home' else 2)+n+'</button>'
nav+='</div></nav>'
J=js(st="say: false",mount="this.to = setTimeout(() => this.gust(), 2400); this.iv = setInterval(() => this.gust(), 15000);",
onadd="this.gust(); this.all('[data-k]', (n) => n.animate([{ rotate: '0deg' }, { rotate: '-20deg' }, { rotate: '16deg' }, { rotate: '-8deg' }, { rotate: '0deg' }], { duration: 1900, easing: 'ease-in-out' }));",ontick="this.gust();",
more='''gust() { this.all('[data-t]', (n) => { const a = +n.dataset.a, k = (d) => 'skewX(' + d + 'deg)'; n.animate([{ transform: k(0) }, { transform: k(-a), offset: 0.2 }, { transform: k(a * 0.6), offset: 0.46 }, { transform: k(-a * 0.34), offset: 0.7 }, { transform: k(0) }], { duration: 3000, delay: (390 - n.dataset.t) * 2.2, easing: 'ease-in-out', composite: 'add' }); }); }''',
vals="""hey: () => this.setState({ say: !s.say }), say: s.say, goal: ml >= 2500, notGoal: ml < 2500, ks: (0.14 + f * 0.55).toFixed(3), ky: -Math.round(500 * (0.14 + f * 0.55)) + 'px',
kite: ml >= 2500 ? 'ml. Goal reached, your flag is flying' : 'ml today. ' + (2500 - ml).toLocaleString('en-IN') + ' more and the kite is at the top'""")
page('Himalaya','Stars to Rooftop','Mukta:wght@500;600;700;800','Mukta','#a8c7d2',INK,css,'\n'.join(S),nav,J,H,bodybg='#3a3428')
