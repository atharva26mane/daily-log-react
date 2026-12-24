// The last safety net: when the app itself throws while drawing, React would leave an empty white page. This shows a
// short message with a Reload button instead. Nothing saved on the phone is touched. It uses plain inline styles, so
// it works even when the app's own components are what broke.
import { Component, type ReactNode } from 'react';
import { markCrashed } from '../lib/native/updates';

export class CrashGuard extends Component<{ children: ReactNode }, { msg: string }> {
  state = { msg: '' };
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
