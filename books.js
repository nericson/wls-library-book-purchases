export const names = {
  live: "Live list",
  saved: "Saved for later",
  purchased: "Purchased",
};
export const fields = [
  "title",
  "author",
  "publisher",
  "date",
  "isbn",
  "amazonUrl",
  "amazonPrice",
  "publisherUrl",
  "publisherPrice",
];
export const blank = () => Object.fromEntries(fields.map((k) => [k, ""]));
export const plain = (s) =>
  String(s || "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export const trim = (s) =>
  String(s || "")
    .trim()
    .replace(/^[“"‘*]+|[”"’*.,;!?]+$/g, "")
    .trim();
export function safeUrl(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
}
export const amazonHost = (s) =>
  /^(?:(?:www|smile|m)\.)?amazon\.(?:com|ca|co\.uk|de)$|^(?:a\.co|amzn\.to)$/i.test(
    s,
  );
export function validIsbn(value) {
  const s = String(value || "")
    .replace(/[-\s]/g, "")
    .toUpperCase();
  if (
    /^\d{9}[\dX]$/.test(s) &&
    [...s].reduce((n, c, i) => n + (c === "X" ? 10 : +c) * (10 - i), 0) % 11 ===
      0
  )
    return s;
  if (
    /^97[89]\d{10}$/.test(s) &&
    [...s].reduce((n, c, i) => n + +c * (i % 2 ? 3 : 1), 0) % 10 === 0
  )
    return s;
  return "";
}
export function isbn13(s) {
  s = validIsbn(s);
  if (s.length !== 10) return s;
  const p = "978" + s.slice(0, 9);
  return (
    p +
    ((10 - ([...p].reduce((n, c, i) => n + +c * (i % 2 ? 3 : 1), 0) % 10)) % 10)
  );
}
function isbn10(s) {
  s = validIsbn(s);
  if (s.length === 10) return s;
  if (!s.startsWith("978")) return "";
  const p = s.slice(3, 12),
    n = (11 - ([...p].reduce((a, c, i) => a + +c * (10 - i), 0) % 11)) % 11;
  return p + (n === 10 ? "X" : n);
}
export function amazonLink(b) {
  if (safeUrl(b.amazonUrl) && amazonHost(new URL(b.amazonUrl).hostname))
    return [b.amazonUrl, "View listing"];
  const ten = isbn10(b.isbn);
  return ten
    ? ["https://www.amazon.com/dp/" + ten, "View by ISBN"]
    : [
        "https://www.amazon.com/s?k=" +
          encodeURIComponent(
            b.isbn || [b.title, b.author].filter(Boolean).join(" "),
          ) +
          "&i=stripbooks",
        "Search Amazon",
      ];
}
export const presses = [
  [/eerdmans/, "eerdmans.com"],
  [/intervarsity|ivp academic/, "ivpress.com"],
  [/baker academic|baker book|brazos/, "bakeracademic.com"],
  [/concordia publishing/, "cph.org"],
  [/fortress/, "fortresspress.com"],
  [/zondervan/, "zondervanacademic.com"],
  [/crossway/, "crossway.org"],
  [/northwestern publishing/, "nph.net"],
  [/lexham/, "lexhampress.com"],
  [/wipf|cascade books|pickwick/, "wipfandstock.com"],
  [/cambridge university/, "cambridge.org"],
  [/oxford university/, "oup.com"],
  [/yale university/, "yalebooks.yale.edu"],
  [/mohr siebeck/, "mohrsiebeck.com"],
  [/brill/, "brill.com"],
  [/b&h|b h academic/, "bhacademic.com"],
  [/bloomsbury|t t clark/, "bloomsbury.com"],
  [/westminster john knox/, "wjkbooks.com"],
  [/sbl press|society of biblical literature/, "sbl-site.org"],
  [/catholic university of america/, "cuapress.org"],
  [/liturgical press/, "litpress.org"],
];
export const pressHost = (b) =>
  presses.find(([re]) => re.test(plain(b.publisher)))?.[1] || "";
export function publisherLink(b) {
  if (safeUrl(b.publisherUrl)) return [b.publisherUrl, "View listing"];
  const domain = pressHost(b),
    q = [
      domain ? "site:" + domain : b.publisher,
      b.isbn || b.title,
      domain ? "" : "publisher",
    ]
      .filter(Boolean)
      .join(" ");
  return [
    "https://www.google.com/search?q=" + encodeURIComponent(q),
    "Find publisher listing",
  ];
}
const isbnPattern =
  /(?<!\d)(?:97[89][\s-]?(?:\d[\s-]?){9}\d|(?:\d[\s-]?){9}[\dX])(?!\d)/gi;
function prices(b, s) {
  const links = s.match(/https?:\/\/[^\s<>"’”]+/gi) || [];
  for (const raw of links) {
    const u = safeUrl(raw.replace(/[.,;)\]]+$/, ""));
    if (!u) continue;
    const host = new URL(u).hostname;
    if (amazonHost(host)) {
      b.amazonUrl = u;
      b.isbn ||= validIsbn(u.match(/\/(?:dp|product)\/([\dX]{10})/i)?.[1]);
    } else if (
      presses.some(([, d]) => host === d || host.endsWith("." + d)) ||
      /publisher(?:'s)?\s*(?:link|url|site)?\s*:/i.test(s)
    )
      b.publisherUrl = u;
  }
  const noUrls = s.replace(/https?:\/\/\S+/gi, "");
  for (const [vendor, key] of [
    ["amazon", "amazonPrice"],
    ["publisher|list price", "publisherPrice"],
  ]) {
    const quote = noUrls.match(
      new RegExp(
        "(?:" +
          vendor +
          ")(?:\\s+(?:price|lists?|listing|for|is|at|quote|price is))*[\\s:()–—-]*(?:US\\s*)?\\$\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)",
        "i",
      ),
    );
    if (quote) {
      b[key] = quote[1].replaceAll(",", "");
      b[key + "Source"] = "Email quote";
    }
  }
}
const addInfo =
  /^(author|publisher|published|publication date|date|year|isbn(?:-1[03])?|amazon(?: price| link)?|publisher (?:price|link)|https?:\/\/|\$)/i;
function parseLine(s) {
  const b = blank();
  prices(b, s);
  const ids = (s.match(isbnPattern) || []).map(validIsbn).filter(Boolean);
  b.isbn ||= ids[0] || "";
  let t = s
    .replace(/https?:\/\/\S+/gi, "")
    .replace(isbnPattern, "")
    .replace(/\bISBN(?:-1[03])?\s*:?\s*/gi, "")
    .replace(
      /\s*[;|,(–—-]*\s*(?:amazon|publisher(?: price)?)\s*(?:price|link)?\s*[:$].*$/i,
      "",
    )
    .trim();
  t = t
    .replace(
      /^(?:i(?: would like| want| am writing) to (?:request|recommend|suggest)(?: that)?\s+)?(?:the |our )?library (?:purchase|buy|order|acquire)\s+/i,
      "",
    )
    .replace(
      /^(?:could|would) you (?:please )?(?:purchase|order|buy) (?:the following (?:book|title)|a copy of)\s*[:–—-]?\s*/i,
      "",
    );
  const quoted = t.match(/[“"]([^”"]+)[”"]/),
    by = t.match(/\s+(?:edited\s+by|by)\s+(.+)$/i);
  const date = t.match(/\b(?:18|19|20)\d{2}\b/);
  b.date = date?.[0] || "";
  const imprint =
    t.match(/\(([^()]*?)\s*[,;]\s*((?:18|19|20)\d{2})\)/) ||
    t.match(/,\s*([^,;()]+?),\s*((?:18|19|20)\d{2})\b/);
  if (imprint) b.publisher = trim(imprint[1]).replace(/^.*?:\s*/, "");
  if (by)
    b.author = trim(
      by[1].split(
        /\s*\(|;\s*|,\s*(?=[^,]*,\s*(?:18|19|20)\d{2})|\s+[–—]\s+|\s+(?:for|to)\s+(?:the|our)\s+(?:library|collection)/i,
      )[0],
    ).replace(/\s*\?$/, "");
  t = t.split(/\s+(?:edited\s+by|by)\s+/i)[0].split(/\s*\(/)[0];
  if (imprint) t = t.split(imprint[0])[0];
  t = t
    .replace(
      /^(?:(?:hi|dear)\s+[^,]+,\s*)?(?:(?:i(?:'d| would) (?:like|love)(?: to (?:suggest|request|recommend))?|i (?:recommend|request)|(?:could|would|can) (?:you|we|the library)(?: please)?|please|would you consider)\s+)?(?:(?:consider\s+)?(?:purchas(?:e|ing)|buy(?:ing)?|order(?:ing)?|acquir(?:e|ing)|add(?:ing)?|get(?:ting)?)\s+)?(?:(?:a copy of|the (?:book|title))\s+)?/i,
      "",
    )
    .replace(/\s+(?:for|to)\s+(?:our|the)\s+(?:library|collection).*$/i, "")
    .replace(/^title\s*:\s*/i, "");
  const chicago = t.match(
    /^([\p{L}'’-]+,\s*[\p{L}'’ -]+)\.\s+(.+?)(?:\.\s+[^.]+:\s*[^.]+)?$/u,
  );
  if (chicago && !by) {
    b.author = trim(chicago[1]);
    t = chicago[2];
  }
  if (!by && !quoted && !chicago) {
    const parts = t.split(/\s+[—–]\s+/);
    if (parts.length === 2) {
      t = parts[0];
      b.author = trim(parts[1]);
    }
  }
  b.title = trim(quoted?.[1] || t).replace(/^[:–—\s]+|[,:(\s]+$/g, "");
  return b;
}
export function extractBooks(body) {
  const rows = [];
  let last = null;
  const lines = body.replace(/\r/g, "").split(/\n/);
  for (let raw of lines) {
    raw = raw.trim();
    if (/^--\s*$|^Sent from my |^On .+ wrote:$/.test(raw)) break;
    if (
      !raw ||
      /^>|^(?:From|To|Cc|Bcc|Subject|Sent|Date):\s*(?=.*@)|^(?:From|To|Cc|Bcc|Subject|Sent):/i.test(
        raw,
      )
    )
      continue;
    const s = raw.replace(/^(?:[-*•‣]|\d+[.)])\s+/, "").trim();
    if (
      /^(?:hi|hello|dear|good (?:morning|afternoon))\b[^,!?]{0,40}[,!.]?$|^(?:thank(?:s| you)|regards|best wishes|sincerely|blessings)[,!. ]*$/i.test(
        s,
      )
    ) {
      if (rows.length && /^(thank|regard|sincerely|blessing)/i.test(s)) break;
      continue;
    }
    if (
      /\b(?:following|these)\s+(?:(?:two|three|four|few|new)\s+)?(?:books|titles|volumes)\b/i.test(
        s,
      ) &&
      !/[“"]|\sby\s/i.test(s)
    )
      continue;
    if (
      /:\s*$|^(?:here are|the following|i hope|i was wondering|these (?:books|titles)|please (?:see|consider) the following)\b/i.test(
        s,
      ) &&
      !s.includes(" by ")
    )
      continue;
    if (last && /^by\s+/i.test(s)) {
      last.author = trim(s.replace(/^by\s+/i, ""));
      continue;
    }
    const label = s.match(
      /^(author|publisher|published|date|year|publication date)\s*:\s*(.*)/i,
    );
    if (last && label && !/^\s*(?:\$|https?:\/\/)/i.test(label[2])) {
      last[
        {
          author: "author",
          publisher: "publisher",
          published: "date",
          date: "date",
          year: "date",
          "publication date": "date",
        }[label[1].toLowerCase()]
      ] = label[2];
      continue;
    }
    if (last && (addInfo.test(s) || /^(?:97[89][- 0-9]+)\s*$/.test(s))) {
      prices(last, s);
      const id = (s.match(isbnPattern) || []).map(validIsbn).find(Boolean);
      if (id && (!last.isbn || isbn13(id) === isbn13(last.isbn)))
        last.isbn = id;
      else if (id) {
        last = parseLine(s);
        rows.push(last);
      }
      continue;
    }
    if (/^https?:\/\//i.test(s) || s.length < 2) {
      if (!s.startsWith("http")) continue;
    }
    const pieces = s
      .replace(/([”"])\s*(?:,\s*and\s+|and\s+)(?=[“"])/gi, "$1\n")
      .split(
        /\n|;\s+(?=(?:[“"]|[^;]+?\s+by\s+))|(?:,\s*|\s+)and\s+(?=[A-Z“"][^!?;]{1,120}\s+by\s+)/,
      );
    for (const p of pieces) {
      const b = parseLine(p);
      if (b.title || b.isbn || b.amazonUrl || b.publisherUrl) {
        last = b;
        rows.push(b);
      }
    }
  }
  return rows;
}
export function sameBook(a, b) {
  if (a.isbn && b.isbn)
    return isbn13(a.isbn) === isbn13(b.isbn) && !!isbn13(a.isbn);
  return (
    !!a.title &&
    plain(a.title) === plain(b.title) &&
    plain(a.author) === plain(b.author) &&
    (!a.date || !b.date || a.date === b.date)
  );
}
async function getJson(url) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(11000),
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!r.ok) throw Error("Catalog unavailable");
  return r.json();
}
function fits(b, c) {
  if (b.isbn) return c.isbns?.some((i) => isbn13(i) === isbn13(b.isbn));
  const x = plain(b.title),
    y = plain(c.title);
  return (
    (x === y ||
      plain(c.title.split(":")[0]) === x ||
      y === plain(b.title.split(":")[0])) &&
    (!b.author ||
      plain(b.author)
        .split(" ")
        .filter((w) => w.length > 2)
        .some((w) => plain(c.author).split(" ").includes(w))) &&
    (!b.date || !c.date || b.date.slice(0, 4) === c.date.slice(0, 4))
  );
}
export async function lookup(b) {
  if (!b.isbn && !b.title) return [];
  const q = b.isbn
    ? "isbn:" + b.isbn
    : "intitle:" + b.title + (b.author ? " inauthor:" + b.author : "");
  let books = [];
  try {
    const data = await getJson(
      "https://www.googleapis.com/books/v1/volumes?maxResults=8&q=" +
        encodeURIComponent(q),
    );
    books = (data.items || [])
      .map((i) => {
        const v = i.volumeInfo,
          ids = (v.industryIdentifiers || [])
            .map((s) => validIsbn(s.identifier))
            .filter(Boolean);
        return {
          title: [v.title, v.subtitle].filter(Boolean).join(": "),
          author: v.authors?.join(", ") || "",
          publisher: v.publisher || "",
          date: v.publishedDate || "",
          isbn: ids.find((i) => i.length === 13) || ids[0] || "",
          isbns: ids,
        };
      })
      .filter((c) => fits(b, c));
  } catch {}
  if (books.length) return books;
  if (b.isbn) {
    const k = "ISBN:" + b.isbn,
      data = await getJson(
        "https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=" +
          encodeURIComponent(k),
      ),
      v = data[k];
    return v
      ? [
          {
            title: [v.title, v.subtitle].filter(Boolean).join(": "),
            author: v.authors?.map((x) => x.name).join(", ") || "",
            publisher: v.publishers?.map((x) => x.name).join(", ") || "",
            date: v.publish_date || "",
            isbn: b.isbn,
          },
        ]
      : [];
  }
  const params = new URLSearchParams({
    title: b.title,
    limit: 5,
    fields:
      "title,author_name,editions,editions.title,editions.isbn,editions.publisher,editions.publish_date",
  });
  if (b.author) params.set("author", b.author);
  const data = await getJson("https://openlibrary.org/search.json?" + params);
  return (data.docs || [])
    .flatMap((work) =>
      (work.editions?.docs || []).map((e) => ({
        title: e.title || work.title,
        author: (work.author_name || []).join(", "),
        publisher: e.publisher?.[0] || "",
        date: e.publish_date?.[0] || "",
        isbn: (e.isbn || []).map(validIsbn).find(Boolean) || "",
      })),
    )
    .filter((c) => fits(b, c));
}
