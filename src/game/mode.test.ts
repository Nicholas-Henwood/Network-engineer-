import { describe, expect, it } from 'vitest';
import {
  detectMode,
  effectiveMode,
  effectivePreset,
  minTargetPx,
  reducedMotion,
  renderSettings,
} from './mode';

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
