/**
 * CSS-ul respectă deja prefers-reduced-motion; aici e aceeași regulă pentru
 * animațiile pornite din JavaScript (numerele care cresc, derularea lină).
 */
export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Durata unei animații, sau 0 dacă vizitatorul a cerut mai puțină mișcare. */
export const motionMs = (ms) => (prefersReducedMotion() ? 0 : ms);
