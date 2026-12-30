// Vite translates new syntax for old TVs, but not missing functions. Chromium 68 lacks these, and Solid needs the first to start.
// `lib` in tsconfig.json allows only these, so most other new functions of the language fail to compile. It does not catch `flat` or browser APIs.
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
if (!Object.fromEntries) {
  Object.fromEntries = (entries: Iterable<readonly [PropertyKey, unknown]>) => {
    const object: Record<PropertyKey, unknown> = {};
    for (const [key, value] of entries) object[key] = value;
    return object;
  };
}
if (!String.prototype.matchAll) {
  Object.defineProperty(String.prototype, 'matchAll', {
    configurable: true,
    writable: true,
    value(this: string, pattern: RegExp) {
      const search = new RegExp(pattern.source, pattern.flags);
      const matches: RegExpExecArray[] = [];
      for (let match = search.exec(this); match; match = search.exec(this)) {
        matches.push(match);
        // An empty match would repeat forever
        if (!match[0]) search.lastIndex++;
      }
      return matches[Symbol.iterator]();
    },
  });
}

export {};
