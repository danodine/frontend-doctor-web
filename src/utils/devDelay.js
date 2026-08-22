/**
 * Simulated delay for testing loading states locally.
 * Set to 0 to disable (e.g. for production). Use 3000 for 3 seconds.
 */
export const DEV_SIMULATE_DELAY_MS = 0; // 0 = off

export const devDelay = () =>
  DEV_SIMULATE_DELAY_MS > 0
    ? new Promise((r) => setTimeout(r, DEV_SIMULATE_DELAY_MS))
    : Promise.resolve();
