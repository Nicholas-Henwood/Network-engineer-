/**
 * Computer or phone mode. Chosen automatically from the pointer type and screen size,
 * and can be changed in settings.
 */
import type { Settings } from '../save/schema';

export type Mode = 'computer' | 'phone';
export type GraphicsPreset = 'low' | 'medium' | 'high';

export interface DeviceEnv {
  /** `(pointer: coarse)` matches: the main input is a finger. */
  coarse: boolean;
  width: number;
  height: number;
}

export function detectMode(env: DeviceEnv): Mode {
  if (env.coarse) return 'phone';
  // A fine pointer on a very small screen is still best served by the phone layout.
  return Math.min(env.width, env.height) < 480 ? 'phone' : 'computer';
}

export function effectiveMode(settings: Pick<Settings, 'mode'>, env: DeviceEnv): Mode {
  return settings.mode === 'auto' ? detectMode(env) : settings.mode;
}

/** Smallest on-screen size, in CSS px, for anything you can tap or click. */
/**
 * Phones draw text, controls and targets this much larger than the chosen size: a phone is read
 * at arm's length, often one-handed, and playtesting on an iPhone found the 1.0 size too small.
 */
export const PHONE_SIZE_BOOST = 1.15;

/** How much larger than the 16 px base the interface is drawn: the setting, boosted on phones. */
export function uiScaleFactor(uiScale: number, mode: Mode): number {
  return uiScale * (mode === 'phone' ? PHONE_SIZE_BOOST : 1);
}

/**
 * Smallest on-screen size, in CSS px, at which a port becomes a target. On phones 44 px at
 * least, growing with the interface, so larger text also means larger ports; 24 px with a mouse.
 */
export function minTargetPx(mode: Mode, scale = 1): number {
  return mode === 'phone' ? Math.max(44, Math.round(44 * scale)) : 24;
}

export function effectivePreset(settings: Pick<Settings, 'graphics'>, mode: Mode): GraphicsPreset {
  if (settings.graphics !== 'auto') return settings.graphics;
  return mode === 'phone' ? 'low' : 'medium';
}

export interface RenderSettings {
  dpr: number;
  antialias: boolean;
  /** Frames per second cap for animations (rendering is on demand otherwise). */
  maxFps: number;
}

export function renderSettings(
  preset: GraphicsPreset,
  mode: Mode,
  deviceDpr: number,
): RenderSettings {
  const cap = preset === 'low' ? 1.25 : preset === 'medium' ? 2 : 3;
  return {
    dpr: Math.max(1, Math.min(deviceDpr, cap)),
    antialias: preset !== 'low',
    maxFps: mode === 'phone' ? 30 : 60,
  };
}

export function reducedMotion(
  settings: Pick<Settings, 'reducedMotion'>,
  systemPrefers: boolean,
): boolean {
  if (settings.reducedMotion === 'on') return true;
  if (settings.reducedMotion === 'off') return false;
  return systemPrefers;
}
