from kit import *
H=2660
INK='#10302a'; MUT='#48645a'
css='''
.w,.w *{box-sizing:border-box}
@keyframes sw{0%,100%{transform:skewX(-.75deg)}50%{transform:skewX(.85deg)}}
@keyframes sf{0%,100%{transform:rotate(-1.6deg)}50%{transform:rotate(1.8deg)}}
@keyframes cl{from{transform:translateX(-380px)}to{transform:translateX(440px)}}
@keyframes ms{0%,100%{transform:translateX(-90px)}50%{transform:translateX(0)}}
@keyframes sg{0%,100%{opacity:.75}50%{opacity:1}}
@keyframes fly{from{transform:translate(430px,30px)}50%{transform:translate(170px,-14px)}to{transform:translate(-90px,18px)}}
@keyframes flap{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-.55)}}
@keyframes lf{0%{transform:translate(40px,-60px) rotate(0);opacity:0}12%{opacity:1}85%{opacity:1}100%{transform:translate(-120px,330px) rotate(430deg);opacity:0}}
@keyframes wa{0%{transform:translateY(74px);opacity:0}14%{opacity:.95}44%{transform:translateY(-46px);opacity:1}52%{transform:translateY(-50px);opacity:1}92%{opacity:.35}100%{transform:translateY(62px);opacity:0}}
@keyframes wt{0%,30%{opacity:.25}48%,56%{opacity:1}100%{opacity:.25}}
@keyframes wc{0%,100%{transform:translate(-30px,26px)}50%{transform:translate(0,-10px)}}
@keyframes cw{to{background-position:-1800px 0}}
@keyframes cb{0%,7%{transform:translate(0,92px) scale(.8)}13%{transform:translate(0,34px) scale(.86)}18%{transform:translate(0,-6px)}38%,50%{transform:translate(-172px,-10px)}70%{transform:translate(18px,-9px)}80%{transform:translate(0,-6px)}86%{transform:translate(0,34px) scale(.86)}93%,100%{transform:translate(0,92px) scale(.8)}}
@keyframes ff{0%,100%{opacity:.1;transform:translate(0,0)}40%{opacity:1}60%{transform:translate(16px,-18px);opacity:.9}}
@keyframes rn{to{transform:translate(-60px,300px)}}
@keyframes nw{0%,100%{box-shadow:0 0 0 0 rgba(255,211,107,.75)}60%{box-shadow:0 0 0 13px rgba(255,211,107,0)}}
@keyframes py{to{transform:translateY(var(--p))}}
.py{animation:py linear both;animation-timeline:scroll();animation-range:0 620px}
.f{transition:opacity 1.2s ease}.sea{transition:transform 1.6s cubic-bezier(.3,.9,.4,1)}
.crab{background:url(@@w1_crab.webp@@) 0 0/1800px 115px;animation:cw .9s steps(12) infinite}
.rain{background-image:repeating-linear-gradient(102deg,transparent 0 21px,rgba(235,246,255,.42) 21px 22px,transparent 22px 47px);-webkit-mask:repeating-linear-gradient(180deg,#000 0 26px,transparent 26px 60px);mask:repeating-linear-gradient(180deg,#000 0 26px,transparent 26px 60px)}
'''
S=[]
a=S.append
# ---------- sky
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 390px; height: 700px; background: linear-gradient(180deg, #6fb2d6 0%, #a9d3df 34%, #dfead9 62%, #f3ecd0 80%)"></div>')
a('<div aria-hidden="true" class="f" style="position: absolute; left: 0; top: 0; width: 390px; height: 700px; opacity: {{ dusk }}; background: linear-gradient(180deg, #48618f 0%, #a9748f 34%, #f0a071 58%, #ffd695 80%)"></div>')
a('<div aria-hidden="true" class="f" style="position: absolute; left: 0; top: 0; width: 390px; height: 700px; opacity: {{ night }}; background: linear-gradient(180deg, #071431 0%, #10294f 38%, #1e4a66 66%, #2f6470 82%)"></div>')
import random as _r
_q=_r.Random(5)
stars=''.join('<circle cx="%.1f" cy="%.1f" r="%.1f" opacity="%.2f"/>'%(_q.uniform(0,390),_q.uniform(0,236),_q.choice((.6,.7,.9,1.2,1.7)),_q.uniform(.45,1)) for i in range(90))
a('<div aria-hidden="true" class="py" style="--p: 150px; position: absolute; left: 0; top: 0; width: 390px; height: 420px"><div class="f" style="position: absolute; left: 176px; top: 46px; width: 300px; height: 300px; opacity: {{ sunO }}; transform: translateY({{ sunY }}); transition: transform 1.6s ease, opacity 1.2s ease"><div style="position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle, rgba(255,247,214,.95) 0 10%, rgba(255,236,176,.55) 18%, rgba(255,228,160,.20) 42%, rgba(255,228,160,0) 70%); animation: sg 6s ease-in-out infinite"></div><div style="position: absolute; left: 122px; top: 122px; width: 56px; height: 56px; border-radius: 28px; background: #fffbe9"></div></div>')
a('</div>')
a('<div aria-hidden="true" class="py f" style="--p: 90px; position: absolute; left: 0; top: 0; width: 390px; height: 420px; opacity: {{ cloudO }}">')
for f,y,w,h,d,dl in (('a',150,300,160,95,-38),('c',42,330,138,130,-96),('b',222,230,110,80,-62)): a(img('w1_cloud_'+f,0,y,w,h,'animation: cl %ds linear %ds infinite'%(d,dl)))
a('</div>')
a('<div style="position: absolute; left: 0; top: -62px; width: 390px; height: 2760px">')
a('<div class="py" style="--p: 100px; position: absolute; left: 0; top: 0; width: 390px; height: 600px">'+img('w1_hills',-65,262,520,230)+'</div>')
a('<div aria-hidden="true" class="py f" style="--p: 60px; position: absolute; left: 0; top: 196px; width: 390px; height: 60px; opacity: {{ dayO }}">'+''.join('<svg viewBox="0 0 30 14" width="%d" height="%d" style="position: absolute; left: 0; top: %dpx; animation: fly %ds linear %ds infinite"><g style="transform-origin: 15px 9px; animation: flap %ss ease-in-out infinite"><path d="M1 3C6 1 11 4 15 9C19 4 24 1 29 3C24 3 19 7 15 12C11 7 6 3 1 3Z" fill="#27424a"/></g></svg>'%(w,w*.47,t,d,dl,fl) for w,t,d,dl,fl in ((22,8,34,-6,.62),(17,26,34,-7.6,.54),(19,0,34,-8.8,.7),(15,30,47,-30,.58)))+'</div>')
a('<div class="py" style="--p: 66px; position: absolute; left: 0; top: 0; width: 390px; height: 700px">'+img('w1_far',-60,372,520,165,'transform-origin: 50% 100%; animation: sw 11s ease-in-out infinite','data-t="60" data-a="1.2"')+'</div>')
a(img('w1_mistA',-60,440,640,140,'animation: ms 38s ease-in-out infinite; opacity: .9'))
a(img('w1_clear',-5,506,400,180))
mid=[('B',18,196,6.5,-1),('A',86,150,8,-3),('C',150,132,7.2,-5),('B',214,158,6.8,-2),('A',262,206,7.6,-4),('C',330,176,8.4,-6),('A',376,226,7,-1.5)]
ar={'A':250/540,'B':230/540,'C':280/540}
a('<div class="py" style="--p: 34px; position: absolute; left: 0; top: 0; width: 390px; height: 700px">'+''.join(img('w1_mid'+k,round(x-h*ar[k]/2),556-h+(i%3)*6,round(h*ar[k]),h,'transform-origin: 50%% 100%%; animation: sw %ss ease-in-out %ss infinite'%(d,dl),'data-t="%d" data-a="2.6"'%x) for i,(k,x,h,d,dl) in enumerate(mid))+'</div>')
a(img('w1_mistB',-70,520,640,116,'animation: ms 27s ease-in-out -9s infinite; opacity: .8'))
near=[('C',352,350,8.2,-2,480/900),('A',18,420,7.4,-4,430/900),('B',396,470,9,-6,360/900),('B',104,250,6.6,-1,360/900)]
for k,x,h,d,dl,r in near: a(img('w1_near'+k,round(x-h*r/2),634-h,round(h*r),h,'transform-origin: 50%% 100%%; animation: sw %ss ease-in-out %ss infinite'%(d,dl),'data-t="%d" data-a="4.2"'%x))
# ---------- ground, soil, sand
a(img('w1_soil',0,672,390,1484))
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 700px; width: 390px; height: 760px; background: linear-gradient(180deg, rgba(18,9,4,0), rgba(18,9,4,.42) 22%, rgba(18,9,4,.36) 70%, rgba(18,9,4,0))"></div>')
a(img('w1_floor',-5,574,400,150))
a(img('w1_fernA',-54,566,170,137,'transform-origin: 50% 96%; animation: sf 5.5s ease-in-out infinite','data-t="10" data-a="6"')); a(img('w1_fernB',286,580,150,115,'transform-origin: 50% 96%; animation: sf 6.4s ease-in-out -2s infinite','data-t="340" data-a="6"'))
a('<div aria-hidden="true" class="f" style="position: absolute; left: 0; top: 0; width: 390px; height: 760px; opacity: {{ dusk }}; background: linear-gradient(180deg, rgba(196,96,110,.16) 0%, rgba(196,96,90,.22) 40%, rgba(168,72,40,.32) 72%, rgba(80,30,30,.10) 100%)"></div>')
a('<div aria-hidden="true" class="f" style="position: absolute; left: 0; top: 0; width: 390px; height: 1500px; opacity: {{ night }}; background: linear-gradient(180deg, rgba(5,18,48,.10) 0, rgba(5,20,46,.62) 26%, rgba(4,16,34,.58) 50%, rgba(4,16,34,.20) 100%)"></div>')
a('<svg aria-hidden="true" class="f" viewBox="0 0 390 340" width="390" height="340" style="position: absolute; left: 0; top: 62px; opacity: {{ night }}" fill="#ffffff">%s</svg>'%stars)
a('<svg aria-hidden="true" class="f" viewBox="0 0 120 120" width="120" height="120" style="position: absolute; left: 226px; top: 214px; opacity: {{ night }}"><circle cx="60" cy="60" r="56" fill="#cfe0ff" opacity=".10"/><circle cx="60" cy="60" r="42" fill="#cfe0ff" opacity=".13"/><circle cx="60" cy="60" r="28" fill="#f6f2dd"/><circle cx="51" cy="52" r="6" fill="#d9d4ba"/><circle cx="70" cy="66" r="8" fill="#ddd8c0"/><circle cx="64" cy="46" r="3.500" fill="#d9d4ba"/><circle cx="50" cy="71" r="4" fill="#ddd8c0"/></svg>')
a('<div aria-hidden="true" class="f" style="position: absolute; left: 0; top: 340px; width: 390px; height: 360px; opacity: {{ night }}">'+''.join('<span style="position: absolute; left: %dpx; top: %dpx; width: 4px; height: 4px; border-radius: 2px; background: #fffbd0; box-shadow: 0 0 9px 4px rgba(255,236,120,.50); animation: ff %ss ease-in-out %ss infinite"></span>'%((i*83+24)%370,(i*57+30)%300,4+i%4,-i*.9) for i in range(11))+'</div>')
a('<div aria-hidden="true" style="position: absolute; left: 0; top: 300px; width: 390px; height: 400px">'+''.join(img('w1_leaf'+'AB'[i%2],(i*71+60)%380,(i*37)%120,(14,11,16)[i%3],(14,11,16)[i%3],'animation: lf %ss linear %ss infinite'%(11+i*1.7,-i*3.1),'data-l="%d"'%i) for i in range(6))+'</div>')
a('<sc-if value="{{ rain }}" hint-placeholder-val="{{ false }}"><div aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 390px; height: 700px; overflow: hidden; background: linear-gradient(180deg, rgba(46,70,86,.52), rgba(46,70,86,.40) 78%, rgba(46,70,86,0))"><div class="rain" style="position: absolute; left: 0; top: -300px; width: 460px; height: 1000px; animation: rn .62s linear infinite"></div><div class="rain" style="position: absolute; left: 0; top: -300px; width: 460px; height: 1000px; opacity: .6; animation: rn .44s linear infinite"></div></div></sc-if>')
a('<button aria-label="Touch the trees" onClick="{{ gust }}" style="position: absolute; left: 0; top: 180px; width: 390px; height: 400px"></button>')
a('</div>')
# ---------- greeting
a('<div style="position: absolute; left: 22px; right: 22px; top: 50px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px"><div><h1 style="margin: 0; font-size: 33px; line-height: 1.1; font-weight: 800; letter-spacing: -0.03em; color: {{ sky }}; transition: color 1s">{{ hi }}<br>Badshah</h1><div style="margin-top: 8px; font-size: 15px; font-weight: 600; color: {{ sky }}; transition: color 1s">Thursday 24 December</div></div><div style="display: flex; flex-direction: column; gap: 10px">')
for k,l,i in (('time','Change the time of day','{{ x }}'),('wx','Change the weather','')):
    a('<button aria-label="%s" onClick="{{ %s }}" style="width: 46px; height: 46px; border-radius: 23px; background: rgba(253,255,246,.90); color: #10302a; display: grid; place-items: center">'%(l,k)+(('<sc-if value="{{ isDay }}" hint-placeholder-val="{{ true }}">'+ic('sun',23)+'</sc-if><sc-if value="{{ isDusk }}" hint-placeholder-val="{{ false }}">'+ic('cloud',23)+'</sc-if><sc-if value="{{ isNight }}" hint-placeholder-val="{{ false }}">'+ic('moon',23)+'</sc-if>') if k=='time' else ic('rain',23))+'</button>')
a('</div></div>')
a('<div style="position: absolute; left: 0; top: -62px; width: 390px">')
# ---------- next
a('<section aria-label="Next" style="position: absolute; left: 16px; top: 676px; width: 358px; background: #fbfdf4; border-radius: 28px; padding: 18px 18px 18px 22px; box-shadow: 0 18px 44px rgba(8,24,16,.38)"><div style="display: flex; align-items: center; justify-content: space-between; gap: 12px"><div><div style="font-size: 14px; font-weight: 700; color: #17708c">Next, at 3:15 pm</div><h2 style="margin: 3px 0 0; font-size: 25px; line-height: 1.1; font-weight: 800; letter-spacing: -0.03em">Drink 200 ml</h2></div><button onClick="{{ a200 }}" style="height: 54px; padding: 0 22px; border-radius: 27px; background: #17708c; color: #ffffff; font-size: 16px; font-weight: 700">Drank it</button></div><div style="margin-top: 15px; height: 10px; border-radius: 5px; background: #d8e6e3; overflow: hidden"><div style="height: 10px; width: {{ pct }}; border-radius: 5px; background: #2a9fb8; transition: width .9s ease"></div></div><div style="margin-top: 8px; display: flex; justify-content: space-between; font-size: 14px; font-weight: 600; color: #48645a"><span>{{ ml }} ml today</span><span>{{ left }}</span></div></section>')
# ---------- to do
def todo(k,t,w,top): return '<button onClick="{{ %s.go }}" style="position: absolute; left: 92px; top: %dpx; width: 278px; height: 54px; display: flex; align-items: center; gap: 13px; text-align: left; color: #fff8ea"><span style="flex: none; width: 30px; height: 30px; border-radius: 15px 15px 15px 5px; border: 2.500px solid #cfe28a; display: grid; place-items: center; color: #17301a"><sc-if value="{{ %s.on }}" hint-placeholder-val="{{ false }}"><span style="width: 30px; height: 30px; border-radius: 15px 15px 15px 5px; background: #cfe28a; display: grid; place-items: center">%s</span></sc-if></span><span style="flex: 1; font-size: 18px; font-weight: 700; text-decoration: {{ %s.line }}; opacity: {{ %s.dim }}">%s</span><span style="font-size: 14px; font-weight: 600; color: #ecd9b8">%s</span></button>'%(k,top,k,ic('check',18,3),k,k,t,w)
a('<h2 style="position: absolute; left: 92px; top: 862px; margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff">To do</h2>'); a(todo('bill','Pay phone bill','today',898)); a(todo('call','Call home','7 pm',952))
# ---------- the day root
a('<h2 style="position: absolute; left: 92px; top: 1046px; margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff">Your day grows down</h2>')
E_=[('6:30 am','Woke up, slept 7 h 40 min'),('8:15 am','Poha and tea'),('9:40 am','500 ml water'),('1:10 pm','Rice, dal and bhindi')]
import math
rx=lambda y:(78+13*math.sin(((y-672)*1.954)/118.0)+8*math.sin(((y-672)*1.954)/47.0+1))/2
for i,(t,n) in enumerate(E_):
    y=1088+i*64; a('<div style="position: absolute; left: %dpx; top: %dpx; width: 18px; height: 18px; box-sizing: border-box; border-radius: 9px; background: #fff3d6; border: 4px solid #6a452a"></div><div style="position: absolute; left: 92px; top: %dpx; width: 270px; color: #ffffff"><div style="font-size: 14px; font-weight: 600; color: #f3dfbd">%s</div><div style="font-size: 18px; line-height: 1.25; font-weight: 700">%s</div></div>'%(round(rx(y+22)-9),y+13,y,t,n))
y=1088+4*64+4
a('<div style="position: absolute; left: %dpx; top: %dpx; width: 22px; height: 22px; box-sizing: border-box; border-radius: 11px; background: #ffd36b; border: 4px solid #ffffff; animation: nw 2.2s ease-out infinite"></div>'%(round(rx(y+28)-11),y+17))
a('<div style="position: absolute; left: 80px; top: %dpx; width: 294px; height: 58px; border-radius: 29px; background: #fbfdf4; display: flex; align-items: center; padding: 0 6px 0 20px; box-sizing: border-box; box-shadow: 0 10px 26px rgba(20,10,4,.35)"><label for="f1" style="position: absolute; width: 1px; height: 1px; overflow: hidden">What happened next</label><input id="f1" placeholder="What happened next?" style="flex: 1; min-width: 0; border: 0; background: none; font-size: 17px; font-weight: 600; color: #10302a"><button aria-label="Speak" style="width: 46px; height: 46px; border-radius: 23px; background: #1f5f3f; color: #ffffff; display: grid; place-items: center">%s</button></div>'%(y,ic('mic',22)))
# ---------- shore
a('<h2 style="position: absolute; left: 22px; top: 1690px; margin: 0; font-size: 27px; font-weight: 800; letter-spacing: -0.03em; color: #46300f">Your week on the shore</h2><p style="position: absolute; left: 22px; top: 1728px; width: 340px; margin: 0; font-size: 15px; line-height: 1.4; font-weight: 600; color: #65491f">Coral shells are days you reached your goal.</p>')
sh=[('Fri',1,24,1778,-14),('Sat',0,110,1764,9),('Sun',1,198,1782,-6),('Mon',1,290,1762,16),('Tue',0,58,1864,12),('Wed',1,148,1874,-10),('Thu',2,240,1860,5)]
for d,g,x,y,r in sh:
    a('<button aria-label="%s, %s" style="position: absolute; left: %dpx; top: %dpx; width: 74px; height: 92px">%s<span style="position: absolute; left: 0; top: 64px; width: 74px; text-align: center; font-size: 15px; font-weight: 700; color: #46300f">%s</span></button>'%(d,('goal missed','goal reached','today')[g],x,y,img('w1_shell'+('B' if g!=1 else 'A'),0,-6,74,74,'transform: rotate(%ddeg)'%r),d if g<2 else '<span style="background: #46300f; color: #fff3d6; border-radius: 12px; padding: 3px 11px">Thu</span>'))
a(img('w1_star',318,1874,60,55,'transform: rotate(20deg)')); a(img('w1_turret',14,2002,66,49,'transform: rotate(-24deg)'))
# crab
a(img('w1_hole',244,2024,124,83)); a('<div style="position: absolute; left: 0; top: 1954px; width: 390px; height: 112px; overflow: hidden"><button aria-label="Crab" onClick="{{ crab }}" class="cr" style="position: absolute; left: 252px; top: 24px; width: 108px; height: 84px; animation: cb 22s ease-in-out -5s infinite"><span class="crab" style="position: absolute; left: -21px; top: -15px; width: 150px; height: 115px; transform: scale(.78)"></span></button></div>')
a('<sc-if value="{{ say }}" hint-placeholder-val="{{ false }}"><div style="position: absolute; left: 70px; top: 1952px; background: #ffffff; border-radius: 20px 20px 20px 6px; padding: 10px 16px; font-size: 16px; font-weight: 700; box-shadow: 0 8px 20px rgba(70,48,15,.25)">{{ ml }} ml. {{ crabSay }}</div></sc-if>')
# ---------- sea
a('<div class="sea" style="position: absolute; left: 0; top: 2112px; width: 390px; height: 700px; transform: translateY({{ tide }})">')
a(img('w1_wet',-50,-86,500,150,'animation: wt 9s ease-in-out infinite')); a(img('w1_sea',-5,14,400,640))
a(img('w1_foamC',-70,60,520,150,'opacity: .55; animation: wc 13s ease-in-out infinite'))
a(img('w1_foamB',-90,-34,520,156,'animation: wa 9s cubic-bezier(.45,.05,.45,.95) -4.5s infinite')); a(img('w1_foamA',-50,-36,500,150,'animation: wa 9s cubic-bezier(.45,.05,.45,.95) infinite'))
a('</div>')
a('<div aria-hidden="true" class="f" style="position: absolute; left: 0; top: 1500px; width: 390px; height: 1260px; opacity: {{ night }}; background: linear-gradient(180deg, rgba(4,16,40,.12), rgba(4,16,40,.46) 45%, rgba(4,16,40,.5))"></div>')
a('<section aria-label="Water today" style="position: absolute; left: 22px; right: 22px; top: 2306px; color: #ffffff"><div style="display: flex; justify-content: space-between; align-items: flex-end"><div><h2 style="margin: 0; font-size: 70px; line-height: .95; font-weight: 800; letter-spacing: -0.05em">{{ ml }}</h2><div style="margin-top: 8px; font-size: 18px; font-weight: 700">{{ sea }}</div></div><button aria-label="Undo last" onClick="{{ undo }}" style="width: 48px; height: 48px; border-radius: 24px; background: #ffffff; color: #0f5a7a; display: grid; place-items: center">'+ic('undo',22,2.2)+'</button></div></section>')
pb=[(0,100,'a100',12,2470,84),(1,200,'a200',94,2460,94),(2,250,'a250',186,2456,98),(3,500,'a500',274,2446,112)]
for i,n,k,x,y,w in pb:
    hh=round(w*250/300); a('<button aria-label="Add %d ml" onClick="{{ %s }}" class="pb" style="position: absolute; left: %dpx; top: %dpx; width: %dpx; height: %dpx">%s<span style="position: absolute; left: 0; top: 0; width: %dpx; height: %dpx; display: grid; place-items: center; font-size: %dpx; font-weight: 800; letter-spacing: -0.03em; color: #12262e; text-shadow: 0 0 9px #ffffff, 0 0 4px #ffffff">+%d</span></button>'%(n,k,x,y,w,hh,img('w1_peb%d'%i,0,0,w,hh),w,round(hh*.94),round(16+w/28),n))
a('<div style="position: absolute; left: 22px; right: 22px; top: 2562px; font-size: 14px; font-weight: 600; color: #d5edf6; text-align: center">Drop a stone and the sea climbs the beach</div>')
a('</div>')
nav='<nav aria-label="Main" style="position: sticky; bottom: 0; z-index: 5; margin-top: -92px; height: 92px; display: flex; align-items: center; justify-content: center"><div style="width: calc(100% - 32px); height: 68px; border-radius: 34px; background: #fbfdf4; box-shadow: 0 12px 30px rgba(6,22,20,.34); display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); align-items: center; justify-items: center; color: #48645a">'
for n,i in (('Home','home'),('Water','drop'),('Add','plus'),('History','clock'),('More','more')):
    if n=='Add': nav+='<button aria-label="Add" style="width: 56px; height: 56px; border-radius: 28px 28px 28px 10px; background: #1f5f3f; color: #ffffff; display: grid; place-items: center">'+ic('plus',28,2.6)+'</button>'
    else: nav+='<button style="width: 60px; height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; font-size: 12px; font-weight: 700; %s">'%('color: #1f5f3f' if n=='Home' else '')+ic(i,23,2.4 if n=='Home' else 2)+n+'</button>'
nav+='</div></nav>'
J=js(st="t: 0, rain: false, say: false",mount="this.to = setTimeout(() => this.gust(), 1800); this.iv = setInterval(() => this.gust(), 16000);",onadd="this.gust(); this.all('.pb', (n) => n.animate([{ transform: 'none' }, { transform: 'translateY(7px) scale(.95)' }, { transform: 'none' }], { duration: 420 }));",ontick="this.gust();",
more='''gust() {
this.all('[data-t]', (n) => { const a = +n.dataset.a, k = (d) => 'skewX(' + d + 'deg)'; n.animate([{ transform: k(0) }, { transform: k(-a), offset: 0.2 }, { transform: k(a * 0.6), offset: 0.46 }, { transform: k(-a * 0.34), offset: 0.7 }, { transform: k(0) }], { duration: 3000, delay: (390 - n.dataset.t) * 2.2, easing: 'ease-in-out', composite: 'add' }); });
this.all('[data-l]', (n) => n.animate([{ translate: '0 0' }, { translate: (-90 - n.dataset.l * 14) + 'px 26px' }, { translate: '0 0' }], { duration: 3600, easing: 'ease-in-out' }));
}''',
vals="""gust: () => this.gust(), time: () => this.setState({ t: (s.t + 1) % 3 }), wx: () => { this.setState({ rain: !s.rain }); this.gust(); }, crab: () => { this.setState({ say: !s.say }); },
rain: s.rain, say: s.say, crabSay: ml >= 2500 ? 'Party time!' : ml > 1250 ? 'Nice going.' : 'My feet are dry.', isDay: s.t === 0, isDusk: s.t === 1, isNight: s.t === 2, x: '',
dusk: s.t === 1 ? 1 : 0, night: s.t === 2 ? 1 : 0, dayO: s.t === 2 ? 0 : 1, cloudO: s.t === 2 ? 0.25 : 1, sunO: s.t === 2 ? 0 : 1, sunY: s.t === 1 ? '150px' : s.t === 2 ? '260px' : '0px',
sky: s.t === 0 ? '#0c2f3a' : '#ffffff', hi: ['Good afternoon,', 'Good evening,', 'Good night,'][s.t], tide: Math.round(40 - f * 80) + 'px', sea: ml >= 2500 ? 'High tide. Goal reached' : 'ml today, ' + (2500 - ml).toLocaleString('en-IN') + ' to go'""")
page('Forest','Forest to Shore','Plus+Jakarta+Sans:wght@500;600;700;800',"'Plus Jakarta Sans'",'#ead2a2',INK,css,'\n'.join(S),nav,J,H,bodybg='#0d2a2a')
