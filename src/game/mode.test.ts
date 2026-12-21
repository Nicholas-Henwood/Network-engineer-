import { describe, expect, it } from 'vitest';
import {
  detectMode,
  effectiveMode,
  effectivePreset,
  minTargetPx,
  reducedMotion,
  renderSettings,
  uiScaleFactor,
} from './mode';
import { hudInsets } from '../world/hud-insets';

describe('mode detection', () => {
  it('picks phone for touch and computer for a mouse on a big screen', () => {
    expect(detectMode({ coarse: true, width: 844, height: 390 })).toBe('phone');
    expect(detectMode({ coarse: false, width: 1366, height: 768 })).toBe('computer');
    expect(detectMode({ coarse: false, width: 400, height: 800 })).toBe('phone');
  });

  it('lets the player override it', () => {
    const env = { coarse: true, width: 844, height: 390 };
    expect(effectiveMode({ mode: 'auto' }, env)).toBe('phone');
    expect(effectiveMode({ mode: 'computer' }, env)).toBe('computer');
  });

  it('sets target sizes and graphics presets per mode', () => {
    expect(minTargetPx('phone')).toBe(44);
    expect(minTargetPx('computer')).toBe(24);
    expect(effectivePreset({ graphics: 'auto' }, 'phone')).toBe('low');
    expect(effectivePreset({ graphics: 'auto' }, 'computer')).toBe('medium');
    expect(effectivePreset({ graphics: 'high' }, 'phone')).toBe('high');
  });

  it('draws the interface larger on phones, and scales targets and HUD margins with it', () => {
    expect(uiScaleFactor(1, 'computer')).toBe(1);
    expect(uiScaleFactor(1, 'phone')).toBeCloseTo(1.15);
    expect(uiScaleFactor(1.2, 'phone')).toBeCloseTo(1.38);
    // The phone target never drops below 44 px, and grows with the interface.
    expect(minTargetPx('phone', uiScaleFactor(1, 'phone'))).toBe(51);
    expect(minTargetPx('phone', uiScaleFactor(0.8, 'phone'))).toBe(44);
    expect(minTargetPx('computer', 1.5)).toBe(24);
    // Narrow portrait: the current level has its own row under the top bar.
    expect(hudInsets(390, 844, 1.15).insetTop).toBe(103);
    expect(hudInsets(844, 390, 1.15).insetTop).toBe(64);
    expect(hudInsets(844, 390, 1.15).insetLeft).toBe(64);
  });

  it('caps pixel ratio and frame rate', () => {
    expect(renderSettings('low', 'phone', 3)).toEqual({ dpr: 1.25, antialias: false, maxFps: 30 });
    expect(renderSettings('medium', 'computer', 1)).toEqual({
      dpr: 1,
      antialias: true,
      maxFps: 60,
    });
  });

  it('follows the system reduced-motion setting unless overridden', () => {
    expect(reducedMotion({ reducedMotion: 'system' }, true)).toBe(true);
    expect(reducedMotion({ reducedMotion: 'off' }, true)).toBe(false);
    expect(reducedMotion({ reducedMotion: 'on' }, false)).toBe(true);
  });
});
