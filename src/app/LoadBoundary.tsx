import { Component, type ReactNode } from 'react';
import { isLoadError } from '../features/worlds/guard';

/**
 * Catches a screen or sheet whose code could not load (for example offline before it was ever stored) and
 * shows `fallback` instead, so the rest of the app keeps working. The next start loads it again.
 * With `broken`, any other error (the screen itself threw while drawing) shows that instead of `fallback`.
 */
export class LoadBoundary extends Component<
  { fallback?: ReactNode; broken?: (retry: () => void) => ReactNode; children: ReactNode },
  { failed: boolean; error: unknown }
> {
  state = { failed: false, error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }
  private retry = () => this.setState({ failed: false, error: null });
  render() {
    const { failed, error } = this.state;
    if (!failed) return this.props.children;
    const noFile = isLoadError(error) || /unable to preload/i.test(String((error as Error | null)?.message ?? ''));
    if (this.props.broken && !noFile) return this.props.broken(this.retry);
    return this.props.fallback ?? null;
  }
}
