'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Sound + vibration alerts for the live screens. Browsers only let a page play sound after the person has
 * interacted with it, so sound starts off until "Enable sound" is pressed (remembered per device; after a reload
 * the first tap anywhere on the page switches it back on). Tones are generated with Web Audio: no sound files.
 */
const PREF_KEY = 'scanzaa:alert-sound';

export type AlertKind = 'new' | 'ready' | 'call';
const TONES: Record<AlertKind, { freq: number[]; ms: number }> = {
  new: { freq: [880, 1175], ms: 160 },
  ready: { freq: [660, 880, 1320], ms: 140 },
  call: { freq: [988, 740, 988], ms: 150 },
};

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

function playTone(kind: AlertKind) {
  const a = audio();
  if (!a || a.state !== 'running') return;
  const { freq, ms } = TONES[kind];
  let t = a.currentTime;
  for (const f of freq) {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + ms / 1000 + 0.02);
    t += ms / 1000 + 0.04;
  }
}

export function useAlerts() {
  const [wanted, setWanted] = useState(false);
  const [running, setRunning] = useState(false);
  const wantedRef = useRef(false);

  const unlock = useCallback(async () => {
    const a = audio();
    if (!a) return false;
    try {
      await a.resume();
    } catch {
      return false;
    }
    setRunning(a.state === 'running');
    return a.state === 'running';
  }, []);

  // Remembered preference: switch back on at the first interaction after a reload.
  useEffect(() => {
    let pref = false;
    try {
      pref = localStorage.getItem(PREF_KEY) === 'on';
    } catch {
      // storage blocked: sound stays off
    }
    wantedRef.current = pref;
    setWanted(pref);
    if (!pref) return;
    const onGesture = () => void unlock();
    window.addEventListener('pointerdown', onGesture, { once: true });
    window.addEventListener('keydown', onGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, [unlock]);

  const setSound = useCallback(
    async (on: boolean) => {
      wantedRef.current = on;
      setWanted(on);
      try {
        localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
      } catch {
        // ignore
      }
      if (on && (await unlock())) playTone('new'); // a sample, so people hear it works
    },
    [unlock],
  );

  /** Sound (when enabled) + vibration (phones that support it). */
  const alert = useCallback((kind: AlertKind, vibrate = false) => {
    if (wantedRef.current) playTone(kind);
    // Browsers refuse (and log) vibration before the first tap on the page.
    const tapped =
      typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive !== false;
    if (vibrate && tapped && 'vibrate' in navigator) {
      navigator.vibrate(kind === 'ready' ? [200, 100, 200] : [300]);
    }
  }, []);

  return { soundOn: wanted && running, soundWanted: wanted, setSound, alert };
}
