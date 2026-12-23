/** Small helpers for building and updating the page. */

/** Creates an element and appends it to its parent. */
export function element(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (parent) parent.append(node);
  return node;
}

/** An element with text in it. */
export function textElement(tag, className, parent, content) {
  const node = element(tag, className, parent);
  node.textContent = content;
  return node;
}

/** Writes only what changed: keeps focus, transitions and live regions quiet. */
export function setText(node, content) {
  if (node.textContent !== content) node.textContent = content;
}

/** Sets an attribute, or removes it for null. Writes only what changed. */
export function setAttribute(node, name, value) {
  if (value == null) {
    if (node.hasAttribute(name)) node.removeAttribute(name);
  } else if (node.getAttribute(name) !== String(value)) {
    node.setAttribute(name, value);
  }
}

export function setAttributes(node, attributes) {
  for (const [name, value] of Object.entries(attributes)) setAttribute(node, name, value);
}

/** Focus without scrolling the page. */
export function focusOn(node) {
  if (node) node.focus({ preventScroll: true });
}

/** The last input was a key. main.js keeps this class, the focus ring depends on it as well. */
export const isByKeyboard = () => document.body.classList.contains('is-keys');

/** Buttons are never truly disabled, so they keep their place in the tab order. */
export const isOff = (button) => button.getAttribute('aria-disabled') === 'true';

export function button(className, parent, run) {
  const node = element('button', className, parent);
  node.type = 'button';
  if (run) node.addEventListener('click', run);
  return node;
}

/** A link to another site, in a tab of its own. */
export function outsideLink(className, parent, href, content) {
  const node = textElement('a', className, parent, content);
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener';
  return node;
}

/** Everything inside a node that Tab can reach. */
export const tabStops = (node) =>
  [...node.querySelectorAll('a[href],button,input,[tabindex="0"]')].filter(
    (stop) => stop.tabIndex >= 0 && stop.getClientRects().length,
  );
