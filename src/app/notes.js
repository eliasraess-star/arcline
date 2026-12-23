/**
 * What the page writes down for the next visit. Where the browser blocks its storage, the notes at
 * least survive loading again: they are kept with the entry of the page in the history.
 */
const spare = { ...(history.state && history.state.notes) };

/** @returns {string|null} */
export function read(key) {
  if (Object.hasOwn(spare, key)) return spare[key];
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function write(key, value) {
  try {
    localStorage.setItem(key, value);
    delete spare[key];
  } catch {
    spare[key] = value;
  }
  if (Object.keys(spare).length || history.state) setAddress();
}

/** Changes the address without a new entry in the history. Safari limits how often; that is fine. */
export function setAddress(address = location.href) {
  try {
    const hasNotes = Object.keys(spare).length > 0;
    history.replaceState(hasNotes ? { notes: spare } : null, '', address);
  } catch {}
}
