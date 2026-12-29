// The last safety net: when the app itself throws while drawing, React would leave an empty white page. This shows a
// short message with a Reload button instead. Nothing saved on the phone is touched. It uses plain inline styles, so
// it works even when the app's own components are what broke.
import { Component, type ReactNode } from 'react';
import { buildBackup, backupFileName } from '../lib/backup/backup';
import { userTag, weeklyName } from '../lib/backup/weekly';
import { markCrashed } from '../lib/native/updates';
import { KEYS } from '../lib/storage/keys';
import { lsGet, lsJson } from '../lib/storage/local';
import { store } from '../lib/storage/store';
import { getTodayKey } from '../lib/time/day';
import { backupPlugin } from './backup';

/**
 * Save the logs as a backup file from the crash page. It reads what is saved on the phone, so it works even when
 * the app never got as far as loading it. Unreadable saved text goes into the file as it is.
 */
async function exportData(): Promise<string> {
  try {
    const raw = lsGet(KEYS.data);
    let text = raw || '';
    try {
      const data = raw ? JSON.parse(raw) : store.data;
      if (!data || !Object.keys(data).length) return 'No logs found on this phone.';
      // the saved settings too: the backup takes your own categories from them
      text = buildBackup(data, new Date(), lsJson(KEYS.settings, store.settings));
    } catch {
      /* damaged: keep the raw text */
    }
    const phone = backupPlugin();
    if (phone) {
      await phone.save({ name: weeklyName(getTodayKey(), userTag(lsGet(KEYS.uid))), text });
      return 'Saved in Downloads, in the Daily Log Next folder.';
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName(getTodayKey());
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return 'Backup file downloaded.';
  } catch {
    return 'Could not export the data.';
  }
}

export class CrashGuard extends Component<{ children: ReactNode }, { msg: string; saved: string }> {
  state = { msg: '', saved: '' };
  static getDerivedStateFromError(e: unknown) {
    return { msg: String((e as Error)?.message ?? e).slice(0, 160) || 'unknown error' };
  }
  componentDidCatch() {
    // a new version that breaks here is not reported as started, so the phone goes back to the last good one
    markCrashed();
  }
  render() {
    if (!this.state.msg) return this.props.children;
    return (
      <main id="app-crash" role="alert" style={{ padding: '96px 24px', textAlign: 'center', fontFamily: 'sans-serif' }}>
        <h1 style={{ fontSize: 22 }}>Something went wrong</h1>
        <p style={{ margin: '12px 0 24px' }}>Your logs are safe on this phone. Reload to carry on.</p>
        <button type="button" style={{ minHeight: 48, padding: '0 24px' }} onClick={() => window.location.reload()}>
          Reload
        </button>
        <p style={{ margin: '12px 0 0' }}>
          <button
            type="button"
            id="app-crash-export"
            style={{ minHeight: 48, padding: '0 24px' }}
            onClick={() => void exportData().then((saved) => this.setState({ saved }))}
          >
            Export my data
          </button>
        </p>
        {this.state.saved && <p role="status">{this.state.saved}</p>}
        {document.documentElement.dataset.look === 'worlds' && (
          <p style={{ margin: '12px 0 0' }}>
            <button
              type="button"
              id="app-crash-classic"
              style={{ minHeight: 48, padding: '0 24px' }}
              onClick={() => window.location.replace(window.location.pathname + '?look=classic')}
            >
              Open the previous design
            </button>
          </p>
        )}
        <p style={{ marginTop: 32, fontSize: 12, opacity: 0.6 }}>{this.state.msg}</p>
      </main>
    );
  }
}
