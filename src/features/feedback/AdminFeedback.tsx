// The "Feedback" group inside the admin panel (#adm-fb). Same markup and words as the old `loadFb` HTML string
// (old index.html ~6851-6858): <div class="adm-fb"><b>who</b>: message<small>email - date</small><button>Delete</button>.
import { Button } from '../../components/kit';
import { FB_EMPTY, FB_LOAD_FAILED, fbSmall, fbWho } from '../../lib/admin/feedback';
import type { FbList } from './useAdminFeedback';

export function AdminFeedback({ list, onDelete }: { list: FbList; onDelete: (id: string) => void }) {
  return (
    <div id="adm-fb">
      {list === 'loading' ? (
        <p className="r5-note set-note">Loading</p>
      ) : list === 'error' ? (
        <p className="r5-note set-note">{FB_LOAD_FAILED}</p>
      ) : list.length ? (
        list.map((f) => (
          <div className="adm-fb" key={f.id}>
            <b>{fbWho(f)}</b>: {f.message}
            <small>{fbSmall(f)}</small>
            <Button variant="danger" className="adm-btn" data-fbdel={f.id} onClick={() => onDelete(f.id)}>
              Delete
            </Button>
          </div>
        ))
      ) : (
        <p className="r5-note set-note">{FB_EMPTY}</p>
      )}
    </div>
  );
}
