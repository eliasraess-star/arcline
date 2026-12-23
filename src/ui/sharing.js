/**
 * Copying, saving and sharing pictures and text.
 * Everything starts right in the click, because Safari asks for the user's gesture. And no canvas.toBlob:
 * it waits for an idle moment, which takes seconds while the board is moving.
 */
const FILE = 'arcline.png';
const made = new WeakMap(); // canvas → {url, blob}

/** The picture as a data URL. */
export function pictureUrl(canvas) {
  if (!made.has(canvas)) made.set(canvas, { url: canvas.toDataURL('image/png') });
  return made.get(canvas).url;
}
function pictureBlob(canvas) {
  const url = pictureUrl(canvas);
  const entry = made.get(canvas);
  if (!entry.blob) {
    const bytes = Uint8Array.from(atob(url.split(',')[1]), (letter) => letter.charCodeAt(0));
    entry.blob = new Blob([bytes], { type: 'image/png' });
  }
  return entry.blob;
}

/** Puts a picture on the clipboard. */
export async function copyPicture(canvas) {
  try {
    const { clipboard } = navigator;
    const Item = window.ClipboardItem;
    if (!canvas || !clipboard || !clipboard.write || !Item) return false;
    const blob = pictureBlob(canvas);
    let item;
    try {
      item = new Item({ 'image/png': Promise.resolve(blob) });
    } catch {
      item = new Item({ 'image/png': blob }); // older browsers only take a finished picture
    }
    await clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}

/** The way without navigator.clipboard (file://, http, old browsers): select and copy. */
export function copySelected(node) {
  const selection = getSelection();
  const focused = document.activeElement;
  try {
    if (node.select) {
      node.focus({ preventScroll: true });
      node.select();
      node.setSelectionRange(0, node.value.length);
    } else {
      const range = document.createRange();
      range.selectNode(node);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    selection.removeAllRanges();
    if (focused && focused.focus) focused.focus({ preventScroll: true });
  }
}

/** Copies text. host: the open dialog, since nothing outside of it can be selected. */
export async function copyText(text, host = document.body) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.className = 'by-hand';
  area.setAttribute('aria-hidden', 'true');
  host.append(area);
  try {
    return copySelected(area);
  } finally {
    area.remove();
  }
}

/** Saves a picture as a file. */
export function savePicture(canvas) {
  if (!canvas) return false;
  const link = document.createElement('a');
  const url = URL.createObjectURL(pictureBlob(canvas));
  link.href = url;
  link.download = FILE;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

const parcel = (canvas) => ({
  files: [new File([pictureBlob(canvas)], FILE, { type: 'image/png' })],
});
/** Whether this device can pass on a picture. */
export function canSharePicture(canvas) {
  try {
    return !!navigator.share && !!navigator.canShare && navigator.canShare(parcel(canvas));
  } catch {
    return false;
  }
}

/** Opens the share sheet of the system. true: shared, null: closed by the person, false: failed. */
async function share(data) {
  try {
    await navigator.share(data);
    return true;
  } catch (error) {
    return error && error.name === 'AbortError' ? null : false;
  }
}
export const sharePicture = (canvas) => share(parcel(canvas));

/** Shares a page, or copies its address where there is no share sheet. 'copied' tells the two apart. */
export async function sharePage(data) {
  if (navigator.share) {
    const shared = await share(data);
    if (shared !== false) return shared;
  }
  return (await copyText(data.url)) && 'copied';
}
