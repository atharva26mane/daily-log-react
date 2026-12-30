// The "Feedback" group inside the admin panel (#adm-fb). Same markup and words as the old `loadFb` HTML string
// (old index.html ~6851-6858): <div class="adm-fb"><b>who</b>: message<small>email - date</small><button>Delete</button>.
import { Button } from '../../components/kit';
import { toast } from '../../components/toast';
import { FB_EMPTY, FB_LOAD_FAILED, claudeText, fbSmall, fbWho, isRequest, type FbRow } from '../../lib/admin/feedback';
import { copyText } from '../../lib/copy/clipboard';
import { retryFeedback, type FbList } from './useAdminFeedback';
import './requests.css';

function execCopy(text: string): boolean {
  const a = document.createElement('textarea');
  a.value = text;
  document.body.appendChild(a);
  a.select();
  const ok = document.execCommand('copy');
  a.remove();
  return ok;
}
async function copyForClaude(f: FbRow) {
  const writeText = navigator.clipboard ? (t: string) => navigator.clipboard.writeText(t) : null;
  toast((await copyText(claudeText(f), { writeText, execCopy })) ? 'Copied. Paste it to Claude' : 'Could not copy');
}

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
          list.map((f) => {
            const req = isRequest(f);
            return (
              <div className={req ? 'adm-fb adm-fb-req' : 'adm-fb'} key={f.id}>
                {req && <span className="adm-fb-tag">Feature request</span>}
                <b>{fbWho(f)}</b>: {f.message}
                <small>{fbSmall(f)}</small>
                {req && (
                  <Button variant="secondary" className="adm-btn" onClick={() => void copyForClaude(f)}>
                    Copy for Claude
                  </Button>
                )}
                <Button variant="danger" className="adm-btn" data-fbdel={f.id} onClick={() => onDelete(f.id)}>
                  {req ? 'Mark as built' : 'Delete'}
                </Button>
              </div>
            );
          })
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
