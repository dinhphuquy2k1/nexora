export const sharingReadLimit = 4;

export function createShareReadQueue() {
  let active = 0;
  const waiting: Array<() => void> = [];

  function dispatch() {
    while (active < sharingReadLimit && waiting.length) waiting.shift()?.();
  }

  return function schedule<T>(
    signal: AbortSignal,
    read: () => Promise<T>,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();

      function cancel() {
        const index = waiting.indexOf(start);
        if (index !== -1) waiting.splice(index, 1);
        reject(signal.reason);
      }

      function start() {
        signal.removeEventListener("abort", cancel);
        ++active;
        void Promise.resolve()
          .then(() => {
            signal.throwIfAborted();
            return read();
          })
          .then((value) => {
            if (signal.aborted) reject(signal.reason);
            else resolve(value);
          }, reject)
          .finally(() => {
            --active;
            dispatch();
          });
      }

      signal.addEventListener("abort", cancel, { once: true });
      waiting.push(start);
      dispatch();
    });
  };
}
