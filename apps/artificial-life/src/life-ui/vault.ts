/**
 * 世界の保存場所。localStorage には大きすぎるので IndexedDB に置く。
 * 'one' は第11回までの保存で、読むだけ。第12回からは 'two' に書くので、前の世界は上書きされない。
 */
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('artificial-life-biosphere', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('world');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction('world', mode), r = job(t.objectStore('world'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
export const putWorld = (value: unknown) => run('readwrite', (s) => s.put(value, 'two'));
export const getWorld = async () => (await run<unknown>('readonly', (s) => s.get('two'))) ?? run<unknown>('readonly', (s) => s.get('one'));
