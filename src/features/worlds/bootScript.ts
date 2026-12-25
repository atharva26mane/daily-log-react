// The small script at the top of index.html (put there by vite.config.ts). It runs before anything is painted:
//   - new look chosen: <html> gets the world and its sky for this time of day, so the very first frame is the world's own
//     colour (never white, never the previous design, never another world), and that world's code and first-screen
//     pictures are asked for at once, next to the app's own code. Nothing of the other worlds is asked for.
//   - previous design chosen: it does nothing at all.
// Kept in step with lib/settings/look.ts and lib/home/hero.ts by tests/unit/world-boot.test.ts.
import { WORLD_IDS, type WorldId } from '../../lib/settings/look';
import type { HeroPart } from '../../lib/home/hero';
import { KEYS } from '../../lib/storage/keys';
import { SKY, skyCss } from './sky';

/** Full addresses of the files one world starts with. */
export interface WorldStart {
  /** its code: needed before the scene can be drawn */
  code: string[];
  /** pictures of the first screen, most important first */
  art: string[];
  /** its Water page: fetched when nothing else is going on */
  later: string[];
}
export type WorldStarts = Partial<Record<WorldId, WorldStart>>;

export function bootScript(starts: WorldStarts = {}): string {
  const parts: HeroPart[] = ['dawn', 'day', 'dusk', 'night'];
  const data = Object.fromEntries(
    WORLD_IDS.map((w) => {
      const s = starts[w];
      return [
        w,
        [parts.map((p) => [skyCss(w, p), SKY[w][p].stops[0]]), s?.code ?? [], s?.art ?? [], s?.later ?? []],
      ];
    }),
  );
  const js = `(function(W){try{
var s=localStorage,h=document.documentElement;
if(s.getItem(${JSON.stringify(KEYS.look)})==='classic'||/[?&]look=classic(&|$)/.test(location.search))return;
var t=s.getItem(${JSON.stringify(KEYS.theme)}),w=Object.prototype.hasOwnProperty.call(W,t)?t:'forest',o=W[w];
var n=new Date(),k=n.getHours()+n.getMinutes()/60,p=k>=5&&k<7.5?0:k>=7.5&&k<17?1:k>=17&&k<19.5?2:3,y=o[0][p];
h.setAttribute('data-look','worlds');h.setAttribute('data-world',w);
h.style.setProperty('--wd-sky',y[0]);h.classList.add('wd-boot');
var m=document.querySelector('meta[name=theme-color]');if(m){m.setAttribute('data-was',m.content);m.content=y[1]}
function add(u,r,i){var l=document.createElement('link');l.rel=r;if(i){l.as='image';l.fetchPriority=i<7?'high':'auto'}else l.crossOrigin='';l.href=u;document.head.appendChild(l)}
o[1].forEach(function(u){add(u,'modulepreload')});
o[2].forEach(function(u,i){add(u,'preload',i+1)});
o[3].forEach(function(u){add(u,'prefetch')});
}catch(e){}})(${JSON.stringify(data)})`;
  return js.replace(/\n/g, '').replace(/</g, '\\u003c').replace(/i\\u003c7/, 'i<7').replace(/k\\u003c/g, 'k<');
}

/** Paints the first frame without the app's CSS (which is still on its way). */
export const BOOT_CSS = 'html.wd-boot{min-height:100vh;background:var(--wd-sky)}html.wd-boot body{background:transparent}';
