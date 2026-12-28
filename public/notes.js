// Only notes explicitly saved for offline use go into this device-local store.
async function noteStore() {
  const request = indexedDB.open("apex-local", 1);
  request.onupgradeneeded = () =>
    request.result.createObjectStore("notes", { keyPath: "id" });
  return new Promise((ok, fail) => {
    request.onsuccess = () => ok(request.result);
    request.onerror = () => fail(request.error);
  });
}
async function notes(op, value) {
  const db = await noteStore();
  const tx = db.transaction("notes", "readwrite");
  const store = tx.objectStore("notes");
  const result =
    op === "list"
      ? store.getAll()
      : op === "save"
        ? store.put(value)
        : op === "clear"
          ? store.clear()
          : store.delete(value);
  return new Promise((ok, fail) => {
    tx.oncomplete = () => {
      db.close();
      ok(result.result);
    };
    tx.onabort = () => fail(tx.error);
  });
}
async function syncNotes() {
  for (const item of await notes("list")) {
    if (!item.pending) continue;
    const r = await fetch("/api/learn", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...item, action: "note" }),
    });
    if (!r.ok)
      throw Error(
        "Sign in with the original account to sync, or free space in your notebook.",
      );
    if ((await notes("list")).some((n) => n.id === item.id))
      await notes("save", { ...item, pending: false });
  }
}
async function queueNote(text, owner) {
  if (!text.trim()) return;
  await notes("save", {
    id: crypto.randomUUID(),
    owner,
    text: text.trim().slice(0, 2400),
    pending: true,
  });
  const sw = await navigator.serviceWorker.ready;
  if (sw.sync) await sw.sync.register("apex-notes").catch(() => {});
  if (navigator.onLine) await syncNotes();
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => syncNotes().catch(() => {}));
}
