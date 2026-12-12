// <html data-theme data-mode> for the design kit and body.no-copy, set before the first frame (old index.html at
// 87fa6e1: the head script and home-p2 `syncTheme`).
import { describe, expect, it } from 'vitest';
import { bodyView, bootBody, kitMode } from '../../src/app/body';

const h = document.documentElement;

describe('kit root attributes', () => {
  it('theme from the saved theme, light mode until someone picks dark, copy buttons off by default', () => {
    localStorage.clear();
    localStorage.setItem('daily_log_theme_v1', 'himalaya');
    bootBody();
    expect(h.getAttribute('data-theme')).toBe('himalaya');
    expect(h.getAttribute('data-mode')).toBe('light');
    expect(document.body.classList.contains('no-copy')).toBe(true);
  });
  it('mode from daily_log_ds_v1; anything else is light', () => {
    localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode: 'dark' }));
    expect(kitMode()).toBe('dark');
    localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode: 'device' }));
    expect(kitMode()).toBe('device');
    localStorage.setItem('daily_log_ds_v1', JSON.stringify({ mode: 'purple' }));
    expect(kitMode()).toBe('light');
    localStorage.setItem('daily_log_ds_v1', '{bad');
    expect(kitMode()).toBe('light');
  });
  it('copy buttons show only when switched on', () => {
    localStorage.setItem('daily_log_copybtn_v1', 'on');
    bootBody();
    expect(document.body.classList.contains('no-copy')).toBe(false);
    localStorage.setItem('daily_log_copybtn_v1', 'off');
    bootBody();
    expect(document.body.classList.contains('no-copy')).toBe(true);
  });
  it('the kit theme follows the app theme (body class)', async () => {
    localStorage.setItem('daily_log_theme_v1', 'forest');
    bootBody();
    document.body.classList.add('theme-volcano');
    await Promise.resolve();
    expect(h.getAttribute('data-theme')).toBe('volcano');
    document.body.classList.remove('theme-volcano');
    await Promise.resolve();
    expect(h.getAttribute('data-theme')).toBe('forest');
  });
});

describe('body view class', () => {
  const now = new Date(2026, 11, 11, 10, 18);
  it('Home and Water on today; none on a past day or on History / Settings', () => {
    expect(bodyView('home', null, now)).toBe('home');
    expect(bodyView('water', '2026-12-11', now)).toBe('water');
    expect(bodyView('water', '2026-12-09', now)).toBe(null);
    expect(bodyView('home', '2026-12-09', now)).toBe(null);
    expect(bodyView('history', null, now)).toBe(null);
  });
});
