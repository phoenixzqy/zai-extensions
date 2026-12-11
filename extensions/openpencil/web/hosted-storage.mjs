function volatileStorage() {
  const items = new Map();
  return {
    get length() { return items.size; },
    key(index) { return [...items.keys()][index] ?? null; },
    getItem(key) { return items.get(String(key)) ?? null; },
    setItem(key, value) { items.set(String(key), String(value)); },
    removeItem(key) { items.delete(String(key)); },
    clear() { items.clear(); }
  };
}

export function installHostedStorage(view) {
  if (view.parent === view || new URL(view.location.href).searchParams.get('zai-extension') !== '1') return false;
  for (const key of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(view, key, { value: volatileStorage() });
  }
  view.localStorage.setItem('open-pencil:credential-persistence', 'session');
  return true;
}
