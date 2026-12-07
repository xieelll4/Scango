/**
 * Holds pasted prescription text in memory while it is reviewed. Screens pass
 * only the short id in navigation params, so patient details never end up in
 * the web address bar or browser history. Only the last few texts are kept.
 */
const MAX_KEPT = 5;
const texts = new Map();
let counter = 0;

export const pastedTextStore = {
  /** Keeps the text and returns an id to pass to the Result screen. */
  put(text) {
    counter += 1;
    const id = `paste-${Date.now().toString(36)}-${counter}`;
    texts.set(id, String(text));
    while (texts.size > MAX_KEPT) texts.delete(texts.keys().next().value);
    return id;
  },

  /** The text for an id, or '' if it is gone (e.g. after an app restart). */
  get(id) {
    return (id && texts.get(id)) || '';
  },
};
