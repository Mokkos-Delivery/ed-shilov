import {docFields} from './core.mjs';
import {fetchHeaders,readJSON} from './http.mjs';

const ttl = 15000;
const catalogueKinds = new Set(['tracks', 'videos', 'news', 'photos']);

// Read with the same published-only rules as visitors.
export function createCatalogueReader(net = fetch, now = () => Date.now()) {
  const cache = new Map();
  const pending = new Map();
  const pendingSettings = new Map();

  function publicSettings(parent) {
    const existing = pendingSettings.get(parent);
    if (existing) return existing;
    const task = (async () => {
      const response = await fetchHeaders(net, parent + '/settings/public', {}, 8000);
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 404) return {};
        throw Error('Catalogue unavailable');
      }
      return docFields(await readJSON(response, 65536, 8000));
    })().finally(() => pendingSettings.delete(parent));
    pendingSettings.set(parent, task);
    return task;
  }

  return async (kind, env) => {
    if (!catalogueKinds.has(kind)) throw Error('Invalid catalogue');
    if (!/^[a-z][a-z0-9-]{4,62}$/.test(env.PROJECT_ID || '')) throw Error('Missing project');
    const base = `https://firestore.googleapis.com/v1/projects/${env.PROJECT_ID}/databases/(default)/documents`;
    const parent = env.CATALOGUE_SITE === 'troika' ? base + '/sites/troika' : base;
    const key = parent + '/' + kind;
    if (pending.has(key)) return pending.get(key);

    const task = (async () => {
      const settings = await publicSettings(parent);
      if (settings.catalogueSeeded !== true) {
        cache.delete(key);
        return {ok: true, seeded: false, items: [], checkedAt: now()};
      }
      const revision = typeof settings.catalogueRevision === 'string' ? settings.catalogueRevision : '';
      const previous = cache.get(key);
      if (previous?.expires > now() && previous.value.revision === revision) return previous.value;

      const structuredQuery = {
        from: [{collectionId: kind}],
        where: {fieldFilter: {field: {fieldPath: 'published'}, op: 'EQUAL', value: {booleanValue: true}}},
        limit: 2001
      };
      const response = await fetchHeaders(net, parent + ':runQuery', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({structuredQuery})
      }, 8000);
      if (!response.ok) {
        await response.body?.cancel();
        throw Error('Catalogue unavailable');
      }
      const rows = await readJSON(response, 4 * 1024 * 1024, 8000);
      if (!Array.isArray(rows) || rows.length > 2000) throw Error('Incomplete catalogue');
      const items = rows.filter(row => row.document)
        .map(row => ({...docFields(row.document), id: row.document.name.split('/').pop()}))
        .filter(item => item.published === true)
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
      const value = {ok: true, seeded: true, revision, items, checkedAt: now()};
      if (cache.size >= 16 && !cache.has(key)) cache.delete(cache.keys().next().value);
      cache.set(key, {value, expires: value.checkedAt + ttl});
      return value;
    })();
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
}
