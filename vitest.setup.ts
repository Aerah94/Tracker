if (typeof globalThis.Temporal === 'undefined') {
  const mod = await import('temporal-polyfill');
  globalThis.Temporal = mod.Temporal;
}

export {};
