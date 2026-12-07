/**
 * Android/desktop install prompt. iOS has no prompt; the title screen shows instructions.
 */
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    for (const fn of listeners) fn();
  });
}

/** Returns a function that shows the install prompt, or null when it isn't available. */
export function useInstallPrompt(): (() => void) | null {
  const [available, setAvailable] = useState(deferred !== null);
  useEffect(() => {
    const on = () => {
      setAvailable(deferred !== null);
    };
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  if (!available) return null;
  return () => {
    const d = deferred;
    deferred = null;
    setAvailable(false);
    void d?.prompt();
  };
}
