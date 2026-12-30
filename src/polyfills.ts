// Vite translates new syntax for old TVs, but not missing functions. Chromium 68 lacks these two, and Solid needs the first to start.
if (!window.queueMicrotask) {
  window.queueMicrotask = (callback) => void Promise.resolve().then(callback);
}
if (!Array.prototype.flatMap) {
  Object.defineProperty(Array.prototype, 'flatMap', {
    configurable: true,
    writable: true,
    value(this: unknown[], callback: (item: unknown, index: number, all: unknown[]) => unknown) {
      return ([] as unknown[]).concat(...this.map(callback));
    },
  });
}
