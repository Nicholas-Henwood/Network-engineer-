/**
 * Sound effects made with Web Audio, so there is no audio file to download. For now there is
 * one: the click of a plug seating in its port.
 */
import { useEffect } from 'react';
import { gameStore } from './hooks';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  ctx ??= new AudioContext();
  return ctx;
}

/** A short, dry click: a burst of filtered noise with a fast decay. */
export function playClick(): void {
  const ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume();
  const len = Math.floor(ac.sampleRate * 0.03);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 3200;
  filter.Q.value = 1.4;
  const gain = ac.createGain();
  gain.gain.value = 0.5;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

const CLICK_KEYS = new Set(['ok.pluggedFirst', 'ok.pluggedSecond', 'ok.connected']);

/** Click when a plug seats (the store reports it as a toast), if sound is on. */
export function useSoundEffects(): void {
  useEffect(
    () =>
      gameStore.subscribe((s, prev) => {
        if (!s.toast || s.toast === prev.toast || !s.settings.sound) return;
        if (CLICK_KEYS.has(s.toast.key)) playClick();
      }),
    [],
  );
}
