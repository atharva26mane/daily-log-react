import { useEffect, useState } from 'react';
import { onToast } from './toast';

/** Same element and class as the old #toast (shown for 2.2 s). */
export function Toast() {
  const [msg, setMsg] = useState('');
  const [show, setShow] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const off = onToast((m) => {
      setMsg(m);
      setShow(true);
      clearTimeout(t);
      t = setTimeout(() => setShow(false), 2200);
    });
    return () => {
      off();
      clearTimeout(t);
    };
  }, []);
  return (
    <div id="toast" className={'toast' + (show ? ' show' : '')} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
