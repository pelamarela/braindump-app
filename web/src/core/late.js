// Everything the app's behaviour files share with the screens, and with files that load before them.
export const __late = {}

// A file calls this as it starts, so names are readable the moment they exist, even by a file loaded earlier.
export const share = get => { for (const k in get) Object.defineProperty(__late, k, { get: get[k], set() {}, enumerable: true, configurable: true }) }
