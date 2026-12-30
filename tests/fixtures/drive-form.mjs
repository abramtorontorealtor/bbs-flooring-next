// Test-only: runs one real form component without a browser. It answers React's hooks itself, keeps the
// state between renders and hands back the elements the component drew, so a test can type in a field and
// press the real submit handler. Child components are not run: only what the form itself draws is seen.
// The test file registers ./jsx-hooks.mjs first.
import React from 'react';

const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
const sameDeps = (a, b) => !!a && !!b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

function* walk(node) {
  if (Array.isArray(node)) { for (const n of node) yield* walk(n); return; }
  if (!node || typeof node !== 'object' || !node.props) return;
  yield node;
  yield* walk(node.props.children);
}

/** contexts: Map of React context -> value, for a form that reads one. */
export function mount(Component, { props = {}, contexts = new Map() } = {}) {
  const slots = [];
  let i = 0, tree = null, dirty = true, effects = [], renders = 0;
  const slot = (make) => { const at = i++; if (!slots[at]) slots[at] = make(); return slots[at]; };
  const useReducer = (reducer, arg, init) => {
    const s = slot(() => {
      const made = { value: init ? init(arg) : arg };
      made.set = (action) => { const next = reducer(made.value, action); if (!Object.is(next, made.value)) { made.value = next; dirty = true; } };
      return made;
    });
    return [s.value, s.set];
  };
  const useMemo = (make, deps) => {
    const s = slot(() => ({}));
    if (!('value' in s) || !sameDeps(s.deps, deps)) { s.value = make(); s.deps = deps; }
    return s.value;
  };
  const useEffect = (run, deps) => {
    const s = slot(() => ({}));
    if (!sameDeps(s.deps, deps)) effects.push(() => { s.stop?.(); s.stop = run(); });
    s.deps = deps;
  };
  const hooks = {
    useReducer, useMemo, useEffect, useLayoutEffect: useEffect, useInsertionEffect: useEffect,
    useState: (first) => useReducer((old, next) => (typeof next === 'function' ? next(old) : next), undefined, () => (typeof first === 'function' ? first() : first)),
    useRef: (value) => slot(() => ({ current: value })),
    useCallback: (fn, deps) => useMemo(() => fn, deps),
    useContext: (ctx) => (contexts.has(ctx) ? contexts.get(ctx) : ctx._currentValue),
    useSyncExternalStore: (_subscribe, read) => { i += 1; return read(); },
    useId: () => slot(() => ({ id: `id${i}` })).id,
    useDebugValue: () => {},
  };
  const render = () => {
    while (dirty) {
      if ((renders += 1) > 500) throw new Error('the form never stops rendering');
      dirty = false; i = 0;
      const before = internals.H;
      internals.H = hooks;
      try { tree = Component(props); } finally { internals.H = before; }
      const run = effects; effects = [];
      run.forEach((f) => f());
    }
    return tree;
  };
  const all = () => [...walk(render())];
  const find = (match) => {
    const hit = all().find((el) => match(el.props, el));
    if (!hit) throw new Error(`nothing on the form matches ${match}`);
    return hit.props;
  };
  return {
    find,
    has: (match) => all().some((el) => match(el.props, el)),
    renderAgain: () => { dirty = true; render(); },
    /** key = the field's id, name or placeholder. */
    type: (key, value) => find((p) => p.onChange && [p.id, p.name, p.placeholder].includes(key)).onChange({ target: { id: key, name: key, value, type: 'text' } }),
    submit: () => find((p) => p.onSubmit).onSubmit({ preventDefault() {} }),
    /** Every piece of text drawn, joined. */
    text: () => all().flatMap((el) => [el.props.children].flat(Infinity)).filter((c) => typeof c === 'string').join(' '),
  };
}
