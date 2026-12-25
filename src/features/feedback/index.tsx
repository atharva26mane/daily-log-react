// Feedback: the "Send feedback" sheet (old #fb-modal, static markup ~3027-3034, handlers ~6838-6848).
// Opened from Settings > Send feedback with ui.open('feedback'); the text box starts empty each time.
// The admin's list of all feedback lives in the admin panel (AdminFeedback + useAdminFeedback, used by AdminLayer).
import { useState } from 'react';
import { cloud } from '../../app/cloud';
import { ui } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { supabaseDb } from '../../lib/admin/db';
import { FB_TOASTS, FEEDBACK_MAX, sendFeedback } from '../../lib/admin/feedback';
import { getSupabase } from '../../lib/supabase/client';
import { Button } from '../../components/kit';
import { SheetHead } from '../../components/kit';
import { SheetScene } from '../more/SheetScene';
import './feedback.worlds.css';

export { AdminFeedback } from './AdminFeedback';
export { useAdminFeedback } from './useAdminFeedback';

function FeedbackBody() {
  const [text, setText] = useState('');
  const send = async () => {
    const me = cloud.me;
    let r: { ok: boolean; toast: string };
    if (text.trim().length < 3) r = { ok: false, toast: FB_TOASTS.empty };
    else if (!me) r = { ok: false, toast: FB_TOASTS.failed };
    else {
      try {
        r = await sendFeedback(supabaseDb(getSupabase()), { uid: me.uid, name: me.name, email: me.email }, text);
      } catch {
        r = { ok: false, toast: FB_TOASTS.failed };
      }
    }
    if (r.ok) ui.close('feedback');
    toast(r.toast);
  };
  return (
    <>
      <SheetHead title="Send feedback" closeId="fb-close" onClose={() => ui.close('feedback')} />
      <p className="r5-note">Tell me what is confusing, missing or broken. I read every message.</p>
      <textarea
        id="fb-text"
        className="fb-text r5-textarea"
        rows={6}
        maxLength={FEEDBACK_MAX}
        placeholder="Your message"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button variant="primary" block id="fb-send" haptic="success" onClick={send}>
        Send feedback
      </Button>
    </>
  );
}

export function FeedbackLayer() {
  return (
    <Overlay name="feedback" id="fb-modal" label="Send feedback" sheetClass="settings-sheet r5-sheet">
      <SheetScene place="plans" />
      <FeedbackBody />
    </Overlay>
  );
}
