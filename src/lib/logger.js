export function createLogger({ verbose = false } = {}) {
  const prefix = "[assignment]";

  return {
    verbose,
    info(message) {
      console.log(`${prefix} ${message}`);
    },
    warn(message) {
      console.warn(`${prefix} ${message}`);
    },
    error(message) {
      console.error(`${prefix} ${message}`);
    },
    debug(message) {
      if (verbose) {
        console.log(`${prefix} ${message}`);
      }
    },
  };
}
