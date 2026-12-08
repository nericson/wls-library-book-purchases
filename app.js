import {
  names,
  blank,
  fields,
  plain,
  validIsbn,
  extractBooks,
  sameBook,
  amazonLink,
  publisherLink,
  safeUrl,
  amazonHost,
  lookup,
} from "./books.js";
import {
  lists,
  restoreDeviceCopy,
  local,
  connected,
  connect,
  disconnect,
  refresh,
  change,
  all,
  checkItem,
} from "./register.js";
const $ = (id) => document.getElementById(id);
const el = (tag, cls = "", text = "") => {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  x.textContent = text;
  return x;
};
const btn = (label, cls, fn) => {
  const b = el("button", cls, label);
  b.type = "button";
  b.onclick = fn;
  return b;
};
const date = () => new Date().toISOString();
let active = "live",
  editing = null,
  noticeTimer,
  reviewGeneration = 0;
const label = {
  title: "Title",
  author: "Author or editor",
  publisher: "Publisher",
  date: "Publication date",
  isbn: "ISBN",
  amazonUrl: "Amazon listing URL",
  amazonPrice: "Amazon price (USD)",
  publisherUrl: "Publisher listing URL",
  publisherPrice: "Publisher price (USD)",
};
function notify(message) {
  $("notice").textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").textContent = ""), 6500);
}
function ask(title, body, yes) {
  $("confirm-title").textContent = title;
  $("confirm-body").textContent = body;
  $("yes").textContent = yes;
  const dlg = $("confirm");
  dlg.returnValue = "";
  dlg.showModal();
  return new Promise((resolve) =>
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "yes"), {
      once: true,
    }),
  );
}
$("yes").onclick = () => $("confirm").close("yes");
$("cancel").onclick = () => $("confirm").close();
for (const b of document.querySelectorAll("[data-close]"))
  b.onclick = () => b.closest("dialog").close();
function outlink(url, text) {
  const a = el("a", "", text + " ↗");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function localDate(iso) {
  return iso
    ? new Date(iso).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";
}
function vendor(b, k) {
  const col = el("div", "vendor"),
    [u, txt] = k === "amazon" ? amazonLink(b) : publisherLink(b);
  col.append(el("div", "vendor-name", k === "amazon" ? "Amazon" : "Publisher"));
  const price = b[k + "Price"],
    amount =
      price !== "" && price != null && Number.isFinite(+price)
        ? "$" + Number(price).toFixed(2)
        : "";
  if (amount) col.append(el("strong", "vendor-price", amount));
  col.append(outlink(u, txt));
  if (amount) {
    const stamp = localDate(b[k + "PriceAt"]);
    col.append(
      el(
        "small",
        "",
        [b[k + "PriceSource"] || "Recorded price", stamp]
          .filter(Boolean)
          .join(" · "),
      ),
    );
  } else
    col.append(
      el(
        "small",
        "",
        b.priceCheck?.at
          ? "Price unavailable · " + localDate(b.priceCheck.at)
          : "Price not recorded",
      ),
    );
  return col;
}
function render() {
  const state = local(),
    db = state.register;
  $("storage-label").textContent = connected()
    ? "Private register"
    : state.shared
      ? "Reconnect register"
      : "Connect private register";
  $("connection").classList.toggle("online", connected());
  $("tabs").replaceChildren();
  for (const k of lists) {
    const b = btn(names[k], "", () => {
      active = k;
      $("filter").value = "";
      render();
    });
    b.setAttribute("aria-pressed", String(active === k));
    b.append(el("span", "count", String(db[k].length)));
    $("tabs").append(b);
  }
  $("clear").hidden = active !== "live" || !db.live.length;
  const query = plain($("filter").value),
    rows = db[active].filter((b) =>
      plain([b.title, b.author, b.publisher, b.isbn].join(" ")).includes(query),
    );
  const target = $("entries");
  target.replaceChildren();
  if (!rows.length) {
    const box = el("div", "empty");
    box.append(
      el(
        "h3",
        "",
        query
          ? "No matching books"
          : {
              live: "Your live list is empty",
              saved: "No books saved for later",
              purchased: "No purchases recorded",
            }[active],
      ),
      el(
        "p",
        "",
        query
          ? "Try a different title, author or ISBN."
          : {
              live: "Review an email above or add a book by hand.",
              saved: "Choose Save for later on a book to keep it here.",
              purchased: "Mark a book as purchased to add it here.",
            }[active],
      ),
    );
    target.append(box);
    return;
  }
  for (const book of rows) {
    const k = active,
      card = el("article", "book"),
      bib = el("div");
    bib.append(
      el("h3", "", book.title),
      el("p", "", book.author || "Author unrecorded"),
      el(
        "small",
        "",
        [book.publisher, book.date, book.isbn && "ISBN " + book.isbn]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    if (k !== "live" && book.statusAt)
      bib.append(
        el(
          "small",
          "",
          (k === "saved" ? "Saved " : "Purchased ") + localDate(book.statusAt),
        ),
      );
    const actions = el("div", "actions");
    for (const [to, caption] of [
      ["purchased", "Mark purchased"],
      ["saved", "Save for later"],
      ["live", "Return to live list"],
    ])
      if (to !== k)
        actions.append(btn(caption, "outline", () => move(book, k, to)));
    if (
      connected() &&
      k !== "purchased" &&
      book.priceCheck &&
      (!book.amazonPrice || !book.publisherPrice)
    )
      actions.append(
        btn("Retry missing prices", "quiet", async () => {
          try {
            await change((db) => {
              const i = checkItem(db, k, book);
              delete db[k][i].priceCheck;
              db[k][i].updated = date();
            });
            render();
            notify("Missing prices queued for another check.");
          } catch (e) {
            notify(e.message);
          }
        }),
      );
    actions.append(
      btn("Edit", "quiet", () => review([book], { book, list: k })),
      btn("Delete", "quiet", () => move(book, k, null)),
    );
    card.append(
      bib,
      vendor(book, "amazon"),
      vendor(book, "publisher"),
      actions,
    );
    target.append(card);
  }
}
async function move(b, k, to) {
  if (
    !to &&
    !(await ask(
      "Delete this book?",
      "Remove “" + b.title + "” from " + names[k].toLowerCase() + "?",
      "Delete book",
    ))
  )
    return;
  try {
    await change((db) => {
      const i = checkItem(db, k, b);
      const [entry] = db[k].splice(i, 1);
      if (to) {
        entry.updated = entry.statusAt = date();
        db[to].unshift(entry);
      }
    });
    render();
    notify(to ? "Moved to " + names[to].toLowerCase() + "." : "Book deleted.");
  } catch (e) {
    notify(e.message);
  }
}
$("clear").onclick = async () => {
  const ids = local().register.live.map((x) => x.id + ":" + x.updated);
  if (
    !(await ask(
      "Clear the live list?",
      "Remove all " +
        ids.length +
        " live requests? Your saved and purchased books stay in their lists.",
      "Clear live list",
    ))
  )
    return;
  try {
    await change((db) => {
      if (
        db.live.length !== ids.length ||
        db.live.some((x) => !ids.includes(x.id + ":" + x.updated))
      )
        throw Error("The live list changed. Review it before clearing.");
      db.live = [];
    });
    render();
    notify("Live list cleared.");
  } catch (e) {
    notify(e.message);
  }
};
$("filter").oninput = render;
function updateStorage() {
  $("connect-form").hidden = connected();
  $("connected-tools").hidden = !connected();
  $("connection-info").textContent = connected()
    ? "Changes save to the library’s private GitHub register."
    : local().shared
      ? "Showing the last synced copy. Reconnect to edit or refresh it."
      : "Your lists are saved in this browser. Connect to enable vendor price checks, keep a private file history, and use the lists on another device. Books on this device are merged on first connection.";
}
$("connection").onclick = () => {
  updateStorage();
  $("connect-msg").textContent = "";
  $("connect").showModal();
};
$("connect-form").onsubmit = async (e) => {
  e.preventDefault();
  const b = e.submitter;
  b.disabled = true;
  $("connect-msg").textContent = "Connecting…";
  try {
    await connect($("token").value.trim());
    $("token").value = "";
    $("connect-msg").textContent = "Private register connected.";
    updateStorage();
    render();
  } catch (err) {
    $("connect-msg").textContent = err.message;
  } finally {
    b.disabled = false;
  }
};
$("refresh").onclick = async () => {
  try {
    await refresh();
    render();
    $("connect-msg").textContent = "Register refreshed.";
  } catch (e) {
    $("connect-msg").textContent = e.message;
  }
};
$("disconnect").onclick = () => {
  disconnect();
  render();
  updateStorage();
  $("connect-msg").textContent = "Disconnected.";
};
$("connect").addEventListener("close", () => {
  $("token").value = "";
});
$("export").onclick = () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(local().register, null, 2)], {
      type: "application/json",
    }),
  );
  const a = el("a");
  a.href = url;
  a.download = "wls-library-register-" + date().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function current(row) {
  const b = { ...row.original };
  for (const input of row.querySelectorAll("[data-field]"))
    b[input.dataset.field] = input.value.trim();
  return b;
}
function fill(row, b) {
  for (const input of row.querySelectorAll("[data-field]"))
    input.value = b[input.dataset.field] || "";
}
async function search(row, auto = false) {
  const start = current(row),
    result = row.querySelector(".lookup-result"),
    button = row.querySelector(".lookup"),
    v = reviewGeneration;
  if (!start.isbn && !start.title) {
    result.textContent = "Enter a title or ISBN first.";
    return;
  }
  const sig = [start.title, start.author, start.isbn, start.date].join("|");
  button.disabled = true;
  result.textContent = "Checking catalogs…";
  try {
    const books = await lookup(start);
    if (!row.isConnected || v !== reviewGeneration) return;
    const now = current(row);
    if ([now.title, now.author, now.isbn, now.date].join("|") !== sig) {
      result.textContent = "Details changed. Run the lookup again.";
      return;
    }
    if (!books.length) {
      result.textContent =
        "No matching edition found. You can enter its details.";
      return;
    }
    const apply = (record) => {
      const edited = current(row);
      for (const k of ["title", "author", "publisher", "date", "isbn"])
        if (
          record[k] &&
          (!edited[k] || ((!auto || !start.isbn) && k !== "isbn"))
        )
          edited[k] = record[k];
      fill(row, edited);
      result.textContent =
        "Catalog details added. Check the edition before saving.";
    };
    if (books.length === 1) {
      apply(books[0]);
      return;
    }
    result.replaceChildren(document.createTextNode("Choose an edition "));
    const pick = el("select");
    pick.setAttribute("aria-label", "Catalog editions");
    pick.append(new Option("Select an edition…", ""));
    books.forEach((c, i) =>
      pick.append(
        new Option(
          [c.title, c.author, c.publisher, c.date, c.isbn]
            .filter(Boolean)
            .join(" · "),
          String(i),
        ),
      ),
    );
    pick.onchange = () => {
      if (pick.value !== "") apply(books[+pick.value]);
    };
    result.append(pick);
  } catch {
    result.textContent =
      "Catalog lookup unavailable. You can enter the details now.";
  } finally {
    button.disabled = false;
  }
}
function addDraft(b, automatic = false) {
  const row = el("fieldset", "draft");
  row.original = { ...b };
  row.append(el("legend", "", "Book " + ($("drafts").children.length + 1)));
  const bib = el("div", "fields"),
    offers = el("div", "fields"),
    detail = el("details");
  detail.append(el("summary", "", "Vendor links and prices"), offers);
  for (const k of fields) {
    const wrap = el(
      "label",
      k === "title" || k.endsWith("Url") ? "wide" : "",
      label[k],
    );
    const input = el("input");
    input.dataset.field = k;
    if (k === "title") input.required = true;
    if (k.endsWith("Url")) input.type = "url";
    if (k.endsWith("Price")) {
      input.type = "number";
      input.min = "0";
      input.step = ".01";
    }
    wrap.append(input);
    (k.includes("Url") || k.includes("Price") ? offers : bib).append(wrap);
  }
  const tools = el("div", "draft-tools"),
    result = el("div", "lookup-result");
  result.setAttribute("role", "status");
  tools.append(
    btn("Look up edition", "outline lookup", () => search(row)),
    result,
  );
  if (!editing)
    tools.append(
      btn("Remove", "quiet", () => {
        row.remove();
        [...$("drafts").children].forEach(
          (d, i) => (d.querySelector("legend").textContent = "Book " + (i + 1)),
        );
      }),
    );
  row.append(bib, tools, detail);
  $("drafts").append(row);
  fill(row, b);
  if (
    automatic &&
    (b.isbn ||
      ((b.author || b.publisher) &&
        b.title &&
        b.title.length < 160 &&
        !/@|https?:|[!?]/i.test(b.title)))
  ) {
    const delay = ($("drafts").children.length - 1) * 1100;
    setTimeout(() => {
      if (row.isConnected && $("review").open) search(row, true);
    }, delay);
  }
}
function review(books, edit = null) {
  editing = edit;
  reviewGeneration++;
  $("drafts").replaceChildren();
  $("review-heading").textContent = edit
    ? "Edit book"
    : books.length > 1
      ? "Review books"
      : "Review book";
  $("more").hidden = !!edit;
  $("review-note").textContent = edit
    ? "Update bibliographic details or a vendor quote."
    : "Check each title and edition. Identified citations are checked against book catalogs. For a title alone, choose Look up edition.";
  $("submit-books").textContent = edit ? "Save changes" : "Add to live list";
  $("review").showModal();
  books.forEach((b) => addDraft(b, !edit));
}
$("more").onclick = () => addDraft(blank());
$("manual").onclick = () => review([blank()]);
$("extract").onclick = () => {
  const text = $("email").value.trim();
  if (!text) {
    $("email").focus();
    notify("Paste a request or choose an email file.");
    return;
  }
  const books = extractBooks(text);
  review(books.length ? books : [blank()]);
  if (!books.length)
    $("review-note").textContent =
      "No title was detected. Enter a title or ISBN to look it up.";
};
$("review-form").onsubmit = async (e) => {
  e.preventDefault();
  const b = e.submitter;
  const items = [...$("drafts").children].map(current);
  if (!items.length) {
    $("review-note").textContent = "Add at least one book.";
    return;
  }
  for (const item of items) {
    if (!item.title || (item.isbn && !validIsbn(item.isbn))) {
      return ($("review-note").textContent =
        "Check the title and ISBN. Use a valid ISBN-10 or ISBN-13, or leave ISBN blank.");
    }
    if (
      (item.amazonUrl &&
        (!safeUrl(item.amazonUrl) ||
          !amazonHost(new URL(item.amazonUrl).hostname))) ||
      (item.publisherUrl && !safeUrl(item.publisherUrl))
    ) {
      return ($("review-note").textContent =
        "Use an Amazon listing URL and a valid publisher web address.");
    }
    item.isbn = validIsbn(item.isbn);
    for (const k of ["amazonPrice", "publisherPrice"]) {
      const orig = editing?.book;
      if (item[k] && (orig?.[k] !== item[k] || !item[k + "At"])) {
        item[k + "At"] = date();
        item[k + "Source"] =
          !editing && item[k + "Source"] === "Email quote"
            ? "Email quote"
            : "Staff quote";
      }
      if (!item[k]) {
        delete item[k + "At"];
        delete item[k + "Source"];
      }
    }
  }
  b.disabled = true;
  try {
    let added = 0;
    await change((db) => {
      if (editing) {
        const i = checkItem(db, editing.list, editing.book),
          entry = items[0];
        if (all(db).some((x) => x.id !== entry.id && sameBook(x, entry)))
          throw Error("This edition already appears in the register.");
        if (
          ["isbn", "title", "amazonUrl", "publisherUrl", "publisher"].some(
            (k) => editing.book[k] !== entry[k],
          )
        )
          delete entry.priceCheck;
        db[editing.list][i] = { ...entry, updated: date() };
      } else {
        for (const item of items) {
          if (all(db).some((x) => sameBook(x, item))) continue;
          db.live.unshift({
            ...item,
            id: crypto.randomUUID(),
            created: date(),
            updated: date(),
            statusAt: date(),
          });
          added++;
        }
      }
    });
    if (!editing) {
      active = "live";
      $("filter").value = "";
      if (added) {
        $("email").value = "";
        $("file-note").textContent = "";
      }
    }
    $("review").close();
    render();
    notify(
      editing
        ? "Book updated."
        : added +
            " added" +
            (added < items.length
              ? " · " + (items.length - added) + " already in the register"
              : "") +
            ".",
    );
  } catch (err) {
    $("review-note").textContent = err.message;
    $("review-note").scrollIntoView({ block: "nearest" });
  } finally {
    b.disabled = false;
  }
};
function htmlText(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const f = tpl.content;
  f.querySelectorAll("script,style,head,img,iframe,object,svg").forEach((x) =>
    x.remove(),
  );
  for (const a of f.querySelectorAll("a[href]")) {
    const url = safeUrl(a.getAttribute("href"));
    if (url && !a.textContent.includes(url))
      a.append(document.createTextNode(" " + url + " "));
  }
  for (const x of f.querySelectorAll("br,p,div,li,tr,h1,h2,h3"))
    x.append(document.createTextNode("\n"));
  return f.textContent.trim();
}
async function loadFile(file) {
  if (!file) return;
  try {
    if (file.size > 25 * 1024 * 1024)
      throw Error("Choose an email under 25 MB or paste its contents.");
    let s = "";
    if (/\.(eml|msg)$/i.test(file.name) || file.type === "message/rfc822") {
      const { readMail } = await import("./assets/mail.js");
      const mail = await readMail(file);
      s =
        mail.text?.trim() ||
        (mail.html && htmlText(mail.html)) ||
        mail.subject ||
        "";
    } else if (/\.txt$/i.test(file.name) || file.type === "text/plain")
      s = await file.text();
    else throw Error("Choose an EML, MSG or plain-text file.");
    if (!s.trim())
      throw Error(
        "This message has no readable body. Paste the request instead.",
      );
    $("email").value = s;
    $("file-note").textContent = file.name;
    $("extract").focus();
  } catch (e) {
    $("file-note").textContent = e.message || "This email could not be read.";
  } finally {
    $("file").value = "";
  }
}
$("choose").onclick = () => $("file").click();
$("file").onchange = () => loadFile($("file").files[0]);
const intake = document.querySelector(".intake");
for (const ev of ["dragenter", "dragover"])
  intake.addEventListener(ev, (e) => {
    e.preventDefault();
    intake.classList.add("drag");
  });
intake.ondragleave = () => intake.classList.remove("drag");
intake.ondrop = (e) => {
  e.preventDefault();
  intake.classList.remove("drag");
  if (e.dataTransfer.files.length) loadFile(e.dataTransfer.files[0]);
  else
    $("email").value =
      e.dataTransfer.getData("text/plain") ||
      htmlText(e.dataTransfer.getData("text/html"));
};
window.addEventListener("storage", () => render());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && connected())
    refresh()
      .then(render)
      .catch(() =>
        notify("Refresh failed. Your last synced copy is displayed."),
      );
});
setInterval(() => {
  if (
    connected() &&
    !document.hidden &&
    !document.querySelector("dialog[open]")
  )
    refresh()
      .then(render)
      .catch(() => {});
}, 60000);
try {
  await restoreDeviceCopy();
  render();
} catch (e) {
  $("entries").textContent =
    "The saved register could not be opened. " + e.message;
}
