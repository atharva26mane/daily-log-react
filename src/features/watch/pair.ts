// The fake watch: the reference watch from the link code, joined to Daily Log's phone side by two queues that stand in
// for Bluetooth. No radio and no server. The test screen and the tests both drive it.
import { Watch } from '../../lib/watch/engine';
import { DailyPhone, readWatch } from './daily';

const MTU = 185;

class FakeWatch extends Watch {
  override epoch(): number {
    return Math.floor(Date.now() / 1000);
  }
}

export function makePair() {
  const random = () => Math.floor(Math.random() * 0xffffffff) >>> 0;
  const phone = new DailyPhone(MTU, random());
  const watch = new FakeWatch(MTU, random());
  watch.nextLogId = readWatch().applied + 1; // a real watch keeps counting; so does this one
  const air: (() => void)[] = [];
  phone.out = (c) => air.push(() => watch.receive(c));
  watch.out = (c) => air.push(() => phone.receive(c));
  let now = 0;
  return {
    phone,
    watch,
    connect() {
      phone.connect();
      watch.connect();
    },
    disconnect() {
      air.length = 0;
      phone.disconnect();
      watch.disconnect();
    },
    /** Time passes: both sides do their timers and everything in the air arrives. */
    step(ms = 100) {
      now += ms;
      watch.tick(now);
      phone.tick(now);
      for (let i = 0; i < 5000 && air.length; i++) air.shift()!();
    },
  };
}
export type Pair = ReturnType<typeof makePair>;
