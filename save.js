// Spielstände in IndexedDB (versioniert)
export const SAVE_VERSION = 1;
function store(mode, fn) {
  return new Promise((res, rej) => {
    const open = indexedDB.open('diorama', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('saves');
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('saves', mode);
      const req = fn(tx.objectStore('saves'));
      tx.oncomplete = () => { open.result.close(); res(req.result); };
      tx.onerror = () => rej(tx.error);
    };
  });
}
export const writeSave = data => store('readwrite', s => s.put({ version: SAVE_VERSION, ...data }, 'slot1'));
export const readSave = () => store('readonly', s => s.get('slot1'));
