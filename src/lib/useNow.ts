import { useEffect, useState } from 'react';

/** Reloj reactivo: se actualiza cada segundo para contadores regresivos. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Segundos restantes hasta `expiresAt`, corregidos con el desfase del servidor. */
export function remainingFrom(expiresAt: string, now: number, offsetMs = 0): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - (now + offsetMs)) / 1000));
}

export function formatRemaining(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}
