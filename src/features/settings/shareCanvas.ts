// "Share today as a picture": draws the 1080x1350 card on a canvas. Ports `makeCard` and `rr`
// (old index.html ~7505-7541). The words and numbers come from src/lib/settings/shareCard.
import { C } from '../../design/jsPalette';
import { categoryState } from '../../lib/categories/categories';
import { CARD_H, CARD_W, journey, shareCard } from '../../lib/settings/shareCard';
import { SITE_SHORT } from '../../lib/copy/texts';
import { store } from '../../lib/storage/store';
import { formatDisplayDate, getTodayKey } from '../../lib/time/day';
import { getWaterTotal } from '../../lib/water/amount';

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export async function makeCard(): Promise<Blob | null> {
  const key = getTodayKey();
  const entries = Array.isArray(store.data[key]) ? store.data[key] : [];
  const ml = getWaterTotal(entries);
  const goal = store.waterTarget;
  const card = shareCard({
    name: store.settings.name,
    entries,
    waterMl: ml,
    goal,
    cats: categoryState(store.settings).categories,
    journey: journey(store.data, key),
  });
  const cv = document.createElement('canvas');
  cv.width = CARD_W;
  cv.height = CARD_H;
  const c = cv.getContext('2d');
  if (!c) return null;
  const cs = getComputedStyle(document.body);
  const fam = (cs.getPropertyValue('--display') || '').trim() || 'sans-serif';
  const body = (cs.getPropertyValue('--body') || '').trim() || 'sans-serif';
  try {
    await document.fonts.ready;
  } catch {
    /* ignore */
  }
  const g = c.createLinearGradient(0, 0, 0, 1350);
  g.addColorStop(0, C.c_c6f5da);
  g.addColorStop(1, C.c_edf1d6);
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = C.c_rgba_143_208_242_035;
  c.beginPath();
  c.arc(960, 120, 260, 0, 7);
  c.fill();
  c.fillStyle = C.c_rgba_64_81_59_007;
  c.beginPath();
  c.arc(90, 1250, 320, 0, 7);
  c.fill();
  c.fillStyle = C.c_40513b;
  c.textBaseline = 'alphabetic';
  c.font = '800 46px ' + fam;
  c.fillText('Daily Log', 72, 120);
  c.font = '600 36px ' + body;
  c.textAlign = 'right';
  c.fillText(formatDisplayDate(key), 1008, 118);
  c.textAlign = 'left';
  c.font = '800 84px ' + fam;
  c.fillText(card.title, 72, 260);
  rr(c, 72, 320, 936, 360, 44);
  c.fillStyle = C.c_rgba_255_255_255_072;
  c.fill();
  c.fillStyle = C.c_5f6f52;
  c.font = '700 34px ' + body;
  c.fillText('WATER', 120, 392);
  c.fillStyle = C.c_40513b;
  c.font = '800 150px ' + fam;
  c.fillText(card.water, 120, 548);
  const w1 = c.measureText(card.water).width;
  c.font = '600 44px ' + body;
  c.fillText(card.goal, 120 + w1 + 8, 548);
  rr(c, 120, 590, 840, 40, 20);
  c.fillStyle = C.c_rgba_64_81_59_014;
  c.fill();
  if (card.bar > 0) {
    rr(c, 120, 590, card.bar, 40, 20);
    c.fillStyle = C.c_4a9fd0;
    c.fill();
  }
  let y = 740;
  c.textAlign = 'left';
  if (card.empty) {
    c.fillStyle = C.c_5f6f52;
    c.font = '600 38px ' + body;
    c.fillText(card.empty, 72, y + 40);
  }
  card.rows.forEach((r) => {
    rr(c, 72, y, 936, 84, 42);
    c.fillStyle = C.c_rgba_255_255_255_06;
    c.fill();
    c.fillStyle = C.c_40513b;
    c.font = '700 38px ' + body;
    c.fillText(r[0], 112, y + 56);
    c.textAlign = 'right';
    c.font = '800 38px ' + fam;
    c.fillText(String(r[1]), 968, y + 56);
    c.textAlign = 'left';
    y += 100;
  });
  rr(c, 72, 1130, 936, 130, 40);
  c.fillStyle = C.c_40513b;
  c.fill();
  c.fillStyle = C.c_fefae0;
  c.font = '800 54px ' + fam;
  c.fillText(card.streak, 112, 1210);
  c.font = '600 32px ' + body;
  c.textAlign = 'right';
  c.fillText(card.days, 968, 1208);
  c.textAlign = 'left';
  c.fillStyle = C.c_5f6f52;
  c.font = '600 30px ' + body;
  c.textAlign = 'center';
  c.fillText(SITE_SHORT, 540, 1312);
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}
