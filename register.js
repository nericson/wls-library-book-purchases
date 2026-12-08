import { sameBook } from "./books.js";
const key = "wls-library-book-purchases.v1";
export const lists = ["live", "saved", "purchased"];
const empty = () => ({ schema: 1, live: [], saved: [], purchased: [] });
const initial = () => ({ shared: false, register: empty() });
let token = "";
const api =
  "https://api.github.com/repos/nericson/wls-library-acquisitions-data";
export const connected = () => !!token;
export function validate(db) {
  if (db?.schema !== 1 || !lists.every((k) => Array.isArray(db[k])))
    throw Error("The register format could not be read.");
  const ids = new Set();
  for (const k of lists)
    for (const b of db[k]) {
      if (typeof b?.title !== "string" || !b.id || ids.has(b.id))
        throw Error("The register contains an invalid or repeated record.");
      ids.add(b.id);
    }
  return db;
}
export function local() {
  const s = localStorage.getItem(key);
  if (!s) return initial();
  const state = JSON.parse(s);
  validate(state.register);
  return state;
}
async function registerFile(create) {
  const root = await navigator.storage.getDirectory();
  const folder = await root.getDirectoryHandle("wls-library-book-purchases", {
    create,
  });
  return folder.getFileHandle("register.json", { create });
}
export async function restoreDeviceCopy() {
  if (localStorage.getItem(key) || !navigator.storage?.getDirectory) return;
  try {
    const file = await (await registerFile(false)).getFile(),
      state = JSON.parse(await file.text());
    validate(state.register);
    localStorage.setItem(key, JSON.stringify(state));
  } catch (e) {
    if (!["NotFoundError", "SecurityError", "NotAllowedError"].includes(e.name))
      throw e;
  }
}
async function write(state) {
  const data = JSON.stringify(state);
  localStorage.setItem(key, data);
  if (navigator.storage?.getDirectory) {
    try {
      const file = await registerFile(true),
        stream = await file.createWritable();
      await stream.write(data);
      await stream.close();
    } catch {
      /* The local register remains available when file storage is disabled. */
    }
  }
}
const locked = (fn) =>
  navigator.locks ? navigator.locks.request(key, fn) : fn();
async function apiCall(path, options = {}, credential = token) {
  const r = await fetch(api + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + credential,
      Accept: "application/vnd.github+json",
      ...(options.headers || {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  if (!r.ok) {
    const e = Error(
      r.status === 409 || r.status === 422
        ? "Another change was saved first. Refresh and try again."
        : "GitHub could not " +
            (options.method === "PUT" ? "save" : "read") +
            " the private register (" +
            r.status +
            "). Check your token and repository access.",
    );
    e.status = r.status;
    throw e;
  }
  return r.json();
}
function encode(text) {
  const bytes = new TextEncoder().encode(text);
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}
async function readRemote(t) {
  const file = await apiCall("/contents/register.json?ref=main", {}, t);
  const db = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(file.content), (c) => c.charCodeAt(0)),
    ),
  );
  return { db: validate(db), sha: file.sha };
}
async function saveRemote(db, sha, t) {
  await apiCall(
    "/contents/register.json",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branch: "main",
        message: "Update acquisitions register",
        sha,
        content: encode(JSON.stringify(db, null, 2) + "\n"),
      }),
    },
    t,
  );
}
export const all = (db) => lists.flatMap((k) => db[k]);
export const disconnect = () => {
  token = "";
};
export async function connect(t) {
  return locked(async () => {
    const info = await apiCall("", {}, t);
    if (!info.private || !info.permissions?.push)
      throw Error(
        "Select the private data repository and grant Contents read and write.",
      );
    const state = local(),
      { db, sha } = await readRemote(t);
    let added = 0;
    if (!state.shared)
      for (const k of lists)
        for (const b of state.register[k]) {
          if (!all(db).some((x) => x.id === b.id || sameBook(x, b))) {
            db[k].push(b);
            added++;
          }
        }
    if (added) await saveRemote(db, sha, t);
    token = t;
    await write({ shared: true, register: db });
    return added;
  });
}
export async function refresh() {
  if (!token) throw Error("Reconnect to refresh the private register.");
  return locked(async () => {
    const { db } = await readRemote(token);
    await write({ shared: true, register: db });
  });
}
export async function change(edit) {
  return locked(async () => {
    const state = local();
    if (state.shared && !token)
      throw Error("Reconnect the private register to save changes.");
    const remote = state.shared ? await readRemote(token) : null,
      db = remote?.db || state.register;
    const result = edit(db);
    validate(db);
    if (remote) await saveRemote(db, remote.sha, token);
    await write({ shared: state.shared, register: db });
    return result;
  });
}
export function checkItem(db, list, book) {
  const n = db[list].findIndex((x) => x.id === book.id);
  if (n < 0 || db[list][n].updated !== book.updated)
    throw Error(
      "This book changed in another session. Refresh the register and try again.",
    );
  return n;
}
