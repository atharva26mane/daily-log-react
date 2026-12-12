// The "Feedback" group inside the admin panel (#adm-fb). Same markup and words as the old `loadFb` HTML string
// (old index.html ~6851-6858): <div class="adm-fb"><b>who</b>: message<small>email - date</small><button>Delete</button>.
import { FB_EMPTY, FB_LOAD_FAILED, fbSmall, fbWho } from '../../lib/admin/feedback';
import type { FbList } from './useAdminFeedback';

export function AdminFeedback({ list, onDelete }: { list: FbList; onDelete: (id: string) => void }) {
  return (
    <div id="adm-fb">
      {list === 'loading' ? (
        <p className="set-note">Loading...</p>
      ) : list === 'error' ? (
        <p className="set-note">{FB_LOAD_FAILED}</p>
      ) : list.length ? (
        list.map((f) => (
          <div className="adm-fb" key={f.id}>
            <b>{fbWho(f)}</b>: {f.message}
            <small>{fbSmall(f)}</small>
            <button className="adm-btn" data-fbdel={f.id} onClick={() => onDelete(f.id)}>
              Delete
            </button>
          </div>
        ))
      ) : (
        <p className="set-note">{FB_EMPTY}</p>
      )}
    </div>
  );
}
