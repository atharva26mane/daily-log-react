// The "Feedback" group inside the admin panel (#adm-fb). Same markup and words as the old `loadFb` HTML string
// (old index.html ~6851-6858): <div class="adm-fb"><b>who</b>: message<small>email - date</small><button>Delete</button>.
import { Button } from '../../components/kit';
import { FB_EMPTY, FB_LOAD_FAILED, fbSmall, fbWho } from '../../lib/admin/feedback';
import { retryFeedback, type FbList } from './useAdminFeedback';

export function AdminFeedback({
  list,
  onDelete,
  onRetry = retryFeedback,
}: {
  list: FbList;
  onDelete: (id: string) => void;
  onRetry?: () => void;
}) {
  return (
    <>
      <div id="adm-fb">
        {list === 'loading' ? (
          <p className="r5-note">Loading</p>
        ) : list === 'error' ? (
          <p className="r5-note" role="alert">
            {FB_LOAD_FAILED}
          </p>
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
          <p className="r5-note">{FB_EMPTY}</p>
        )}
      </div>
      {list === 'error' && (
        <Button variant="secondary" id="adm-fb-retry" onClick={onRetry}>
          Try again
        </Button>
      )}
    </>
  );
}
