// Optional BLAKE3 acceleration is disabled for Vite; @siglum/engine falls back to its DJB2 hash.
throw new Error('BLAKE3 acceleration disabled in this build');
export function hash() {}
