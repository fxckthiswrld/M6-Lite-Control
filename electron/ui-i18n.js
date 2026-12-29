'use strict';
// Runtime localisation of the interface.
//
// The interface mixes a legacy form, React studios and a few overlays, with
// several hundred strings. Instead of threading a translation call through
// each of them, the text is translated where it becomes visible: an observer
// follows every text node and a few attributes and rewrites them from a pack
// keyed by the English source. The application keeps producing English.
//
// What is left alone, because something reads it back:
//   - the legacy form (ui-bridge.js marks it translate="no"): its headings,
//     option labels and status lines are read by name and mirrored into the
//     React views, which are translated instead;
//   - <select>, <option>, <kbd>, <code>: data, not prose;
//   - the key legends of the keyboard preview and of the tester;
//   - <main> and <aside> until the window has loaded, so the scripts that
//     structure the legacy form by its headings still find them in English.
(function (global) {
  'use strict';

  const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt', 'data-shortcut'];
  const KEY_ATTRIBUTES = ['title', 'data-shortcut'];
  const NEUTRAL = 'script, style, noscript, template, code, kbd, pre, textarea, select, option, [translate="no"]';
  const BOARDS = '#keyboard, #tester-board, #tester-log';
  const LEGACY = 'main, aside';
  const LETTER = /\p{L}/u;
  const LANGUAGES = ['en', 'ru'];

  const packs = new Map();
  let pack = null;
  let language = 'en';
  // Without a document (a plain Node process) only the dictionary works.
  const hasDom = typeof document === 'object' && document !== null;
  let booted = hasDom && document.readyState === 'complete';
  let storage = null;
  const listeners = new Set();
  // Text node -> { source, rendered }. The source is what the application
  // wrote; the rendered value is what is on screen.
  const sources = new WeakMap();
  const attributeSources = new WeakMap();
  const textQueue = new Set();
  const parentQueue = new Set();
  const attributeQueue = new Set();
  let scheduled = false;
  // A pass over the whole document takes the attribute on screen as the
  // source again, even when an earlier pass in English left it unchanged.
  let resyncing = false;
  // Patterns may translate the parts they capture; a part that is already
  // being looked up is left alone.
  const looking = new Set();

  const squash = value => value.replace(/\s+/g, ' ').trim();
  const edges = value => {
    const lead = /^\s*/.exec(value)[0];
    const trail = /\s*$/.exec(value)[0];
    return { lead, trail, core: value.slice(lead.length, value.length - trail.length) };
  };

  /* ----------------------------------------------------------- dictionary -- */

  function lookup(key, context) {
    if (!pack || !LETTER.test(key) || looking.has(key)) return null;
    if (context) {
      const table = pack.contexts && pack.contexts[context];
      // null in a context table keeps the English word on purpose.
      if (table && Object.prototype.hasOwnProperty.call(table, key)) return table[key] === null ? false : table[key];
    }
    if (Object.prototype.hasOwnProperty.call(pack.messages, key)) return pack.messages[key];
    for (const [expression, render] of pack.patterns || []) {
      const match = expression.exec(key);
      if (!match) continue;
      looking.add(key);
      let output;
      try {
        output = render(match, part => {
          const found = lookup(squash(part), context);
          return typeof found === 'string' ? found : part;
        });
      } finally {
        looking.delete(key);
      }
      if (output != null) return output;
    }
    return null;
  }

  // The translation of one piece of text, or null when it stays as it is.
  function translate(text, context) {
    if (language === 'en') return null;
    const { lead, trail, core } = edges(text);
    if (!core) return null;
    const found = lookup(squash(core), context);
    return typeof found === 'string' ? lead + found + trail : null;
  }

  function plural(count, one, few, many) {
    const absolute = Math.abs(count) % 100;
    const last = absolute % 10;
    if (absolute > 10 && absolute < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
  }

  /* ------------------------------------------------------------------ dom -- */

  function contextOf(element) {
    const owner = element.closest('[data-i18n-context]');
    return owner ? owner.getAttribute('data-i18n-context') : null;
  }

  function skip(element) {
    if (!element || !element.isConnected) return true;
    if (element.closest(NEUTRAL)) return true;
    return !booted && !!element.closest(LEGACY);
  }

  function skipText(node) {
    const element = node.parentElement;
    return skip(element) || !!element.closest(BOARDS);
  }

  function skipAttribute(element, name) {
    if (skip(element)) return true;
    const board = element.closest(BOARDS);
    // The keys of the preview keep their legend; only their tooltips and the
    // factory shortcut under them are prose.
    return !!board && (board.id !== 'keyboard' || !KEY_ATTRIBUTES.includes(name));
  }

  // Takes the text the application last wrote. Returns the entry of the node;
  // entry.changed tells whether the text is new.
  function sync(node) {
    let entry = sources.get(node);
    if (!entry) {
      sources.set(node, (entry = { source: node.nodeValue, rendered: node.nodeValue }));
      entry.changed = true;
    } else {
      entry.changed = node.nodeValue !== entry.rendered;
    }
    if (entry.changed) entry.source = node.nodeValue;
    return entry;
  }

  function write(node, value, entry) {
    if (node.nodeValue !== value) node.nodeValue = value;
    entry.rendered = value;
  }

  function renderElement(element) {
    if (skip(element) || element.closest(BOARDS)) return;
    const nodes = [];
    for (const child of element.childNodes) if (child.nodeType === 3) nodes.push(child);
    if (!nodes.length) return;
    const entries = nodes.map(sync);
    // "Selected key: " and "A" are two text nodes of one sentence: when the
    // element holds nothing but text, the whole sentence is looked up and the
    // translation goes into its first node.
    if (nodes.length > 1 && nodes.length === element.childNodes.length) {
      const full = entries.map(entry => entry.source).join('');
      const found = translate(full, contextOf(element));
      if (found !== null) {
        write(nodes[0], found, entries[0]);
        for (let i = 1; i < nodes.length; i++) write(nodes[i], '', entries[i]);
        return;
      }
    }
    const context = contextOf(element);
    for (let i = 0; i < nodes.length; i++) {
      const found = translate(entries[i].source, context);
      write(nodes[i], found === null ? entries[i].source : found, entries[i]);
    }
  }

  function renderAttribute(element, name, resync) {
    if (skipAttribute(element, name)) return;
    const value = element.getAttribute(name);
    if (value == null) return;
    let map = attributeSources.get(element);
    if (!map) attributeSources.set(element, (map = new Map()));
    let entry = map.get(name);
    // Our own write comes back as a mutation: the value is the one we set.
    if (entry && !resync && value === entry.rendered) return;
    if (!entry) map.set(name, (entry = {}));
    entry.source = value;
    // The keys of the preview carry the factory shortcut: its action is
    // translated, the name of a key is not.
    const shortcut = name === 'data-shortcut' || element.closest('#keyboard');
    const context = shortcut ? 'shortcut' : contextOf(element);
    const found = translate(value, context);
    entry.rendered = found === null ? value : found;
    if (entry.rendered !== value) element.setAttribute(name, entry.rendered);
  }

  function collectText(node) {
    if (skipText(node)) return;
    // A node that holds a blanked part of a sentence is followed as well, so
    // a space written back into it is not lost.
    if (LETTER.test(node.nodeValue) || sources.has(node)) textQueue.add(node);
  }

  function collect(node) {
    if (node.nodeType === 3) {
      collectText(node);
      return;
    }
    if (node.nodeType !== 1 || node.matches(NEUTRAL)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let current = walker.nextNode(); current; current = walker.nextNode()) {
      if (current.nodeType === 3) collectText(current);
      else for (const name of ATTRIBUTES) {
        if (current.hasAttribute(name) && !skipAttribute(current, name)) attributeQueue.add(current);
      }
    }
  }

  function flush() {
    scheduled = false;
    for (const node of textQueue) {
      if (!node.isConnected || !sync(node).changed) continue;
      if (!skipText(node)) parentQueue.add(node.parentElement);
    }
    textQueue.clear();
    for (const element of attributeQueue) {
      for (const name of ATTRIBUTES) if (element.isConnected && element.hasAttribute(name)) renderAttribute(element, name, resyncing);
    }
    attributeQueue.clear();
    for (const element of parentQueue) renderElement(element);
    parentQueue.clear();
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    // Before the next frame, so the English text never reaches the screen.
    queueMicrotask(flush);
  }

  function walkText(visit) {
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) visit(node);
  }

  function walkElements(visit) {
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT);
    for (let element = walker.nextNode(); element; element = walker.nextNode()) visit(element);
  }

  // Every text the application wrote goes back on screen, untranslated.
  function restoreAll() {
    walkText(node => {
      const entry = sources.get(node);
      if (entry && node.nodeValue !== entry.source) write(node, entry.source, entry);
    });
    walkElements(element => {
      const map = attributeSources.get(element);
      if (!map) return;
      for (const [name, entry] of map) {
        if (element.getAttribute(name) !== entry.source) element.setAttribute(name, entry.source);
        entry.rendered = entry.source;
      }
    });
  }

  function applyAll() {
    walkText(node => {
      if (skipText(node) || !LETTER.test(node.nodeValue)) return;
      sync(node);
      parentQueue.add(node.parentElement);
    });
    walkElements(element => {
      for (const name of ATTRIBUTES) {
        if (element.hasAttribute(name) && !skipAttribute(element, name)) attributeQueue.add(element);
      }
    });
    resyncing = true;
    try {
      flush();
    } finally {
      resyncing = false;
    }
  }

  /* -------------------------------------------------------------- language -- */

  function detect() {
    const locale = typeof navigator === 'object' && navigator ? navigator.language : '';
    return String(locale || '').toLowerCase().startsWith('ru') ? 'ru' : 'en';
  }

  function loaded() {
    if (document.readyState === 'complete') return Promise.resolve();
    return new Promise(resolve => {
      const done = () => { window.removeEventListener('load', done); clearTimeout(timer); resolve(); };
      const timer = setTimeout(done, 4000);
      window.addEventListener('load', done);
    });
  }

  async function start(adapter) {
    storage = adapter || null;
    let saved = null;
    try {
      saved = storage ? await storage.read() : null;
    } catch (error) {
      console.warn('[i18n] The saved language could not be read.', error);
    }
    language = LANGUAGES.includes(saved) ? saved : detect();
    use(language);
    if (hasDom) {
      document.documentElement.lang = language === 'ru' ? 'ru' : 'en';
      // What is on screen already (the shell outside the legacy form) is
      // translated before the first frame; the page keeps its body hidden
      // until then.
      if (language !== 'en') applyAll();
      document.documentElement.setAttribute('data-i18n-ready', '');
      await loaded();
      booted = true;
      // The static markup is parsed before this script observes anything.
      if (language !== 'en') applyAll();
    }
  }

  async function set(next) {
    if (!LANGUAGES.includes(next)) throw new RangeError('Unsupported language: ' + next);
    if (next === language) return next;
    const previous = language;
    if (hasDom) {
      language = 'en';
      restoreAll();
    }
    language = next;
    use(next);
    if (hasDom) {
      document.documentElement.lang = next === 'ru' ? 'ru' : 'en';
      if (next !== 'en') applyAll();
      flush();
    }
    for (const listener of listeners) {
      try {
        listener(next, previous);
      } catch (error) {
        console.error(error);
      }
    }
    if (storage) {
      try {
        await storage.write(next);
      } catch (error) {
        console.warn('[i18n] The language could not be saved.', error);
      }
    }
    return next;
  }

  function add(code, definition) {
    if (!LANGUAGES.includes(code)) throw new RangeError('Unsupported language: ' + code);
    packs.set(code, definition);
    if (code !== language) return;
    pack = definition;
    // A pack that arrives after the interface is up translates it at once.
    if (hasDom && booted && language !== 'en') applyAll();
  }

  function use(code) {
    pack = packs.get(code) || null;
  }

  const observer = hasDom ? new MutationObserver(records => {
    let touched = false;
    for (const record of records) {
      if (record.type === 'childList') {
        for (const node of record.addedNodes) collect(node);
        if (record.target.nodeType === 1 && !skip(record.target)) parentQueue.add(record.target);
        touched = true;
      } else if (record.type === 'characterData') {
        collect(record.target);
        touched = true;
      } else if (record.type === 'attributes') {
        if (!skipAttribute(record.target, record.attributeName)) attributeQueue.add(record.target);
        touched = true;
      }
    }
    if (touched) schedule();
  }) : null;
  if (observer) observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRIBUTES
  });

  use(language);

  global.M6I18N = {
    add,
    start,
    set,
    plural,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getLanguage: () => language,
    // For code that builds a string itself, and for tests: the translation of
    // a text, or the text itself when the pack has none.
    t: (text, context) => {
      const found = translate(text, context);
      return found === null ? text : found;
    },
    translate: (text, context) => (language === 'en' ? null : translate(text, context))
  };
})(typeof window === 'object' ? window : globalThis);
