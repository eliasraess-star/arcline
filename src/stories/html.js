/** HTML from template strings. Everything put into a template is escaped, unless it is markup itself. */
const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Markup {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

export const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ENTITY[char]);

const render = (value) => {
  if (value === null || value === undefined || value === false) return '';
  if (Array.isArray(value)) return value.map(render).join('');
  return value instanceof Markup ? value.text : escape(value);
};

/** Text that is already safe markup. Only for strings made in this folder. */
export const markup = (text) => new Markup(text);

/** Tagged template: template`<p>${text}</p>`. Lists are joined, null and false leave nothing. */
export const template = (strings, ...values) =>
  new Markup(strings.reduce((all, part, i) => all + render(values[i - 1]) + part));

/** Data inside a <script> block that is never run. */
export const json = (data) => new Markup(JSON.stringify(data).replace(/</g, '\\u003c'));

/** An address from the content: web links only, never javascript: or relative ones. */
export function webLink(url) {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) throw new Error(`Not a web address: ${url}`);
  return url;
}
