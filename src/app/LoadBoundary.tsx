import { Component, type ReactNode } from 'react';

/**
 * Catches a screen or sheet whose code could not load (for example offline before it was ever stored) and
 * shows `fallback` instead, so the rest of the app keeps working. The next start loads it again.
 */
export class LoadBoundary extends Component<{ fallback?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
