// Formatted notes from the laptop writing page are stored as a small subset of HTML.
// Ideas can be shared, so anything shown is first passed through sanitizeHtml: only
// plain formatting tags survive, and only colour/weight/style/decoration CSS.

const ALLOWED = new Set([
  "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "SPAN", "FONT", "MARK",
  "BR", "DIV", "P", "H1", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE",
]);
// Removed along with everything inside them
const DROP = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "SVG", "MATH", "LINK", "META"]);
const STYLE_PROPS = ["color", "background-color", "font-weight", "font-style", "text-decoration", "text-decoration-line"];
const SAFE_VALUE = /^[#a-z0-9(),.\s%-]+$/i;
const BLOCKS = new Set(["DIV", "P", "H1", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE"]);

function cleanStyle(el) {
  const out = [];
  for (const prop of STYLE_PROPS) {
    const v = el.style.getPropertyValue(prop);
    if (v && SAFE_VALUE.test(v) && !/url|expression/i.test(v)) out.push(`${prop}: ${v}`);
  }
  return out.join("; ");
}

function cleanNode(node, doc) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) continue; // text
    if (child.nodeType !== 1) { child.remove(); continue; } // comments etc.
    const tag = child.tagName;
    if (DROP.has(tag)) { child.remove(); continue; }
    cleanNode(child, doc);
    if (!ALLOWED.has(tag)) {
      // Keep the text, lose the tag
      child.replaceWith(...child.childNodes);
      continue;
    }
    let style = cleanStyle(child);
    // Old-style <font color> becomes a span with a colour
    if (tag === "FONT") {
      const color = child.getAttribute("color");
      const span = doc.createElement("span");
      if (color && SAFE_VALUE.test(color)) style = [style, `color: ${color}`].filter(Boolean).join("; ");
      span.append(...child.childNodes);
      child.replaceWith(span);
      if (style) span.setAttribute("style", style);
      continue;
    }
    for (const attr of [...child.attributes]) child.removeAttribute(attr.name);
    if (style) child.setAttribute("style", style);
  }
}

export function sanitizeHtml(html) {
  if (!html || typeof window === "undefined") return "";
  // DOMParser never runs scripts or loads resources
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  cleanNode(doc.body, doc);
  return doc.body.innerHTML;
}

// Plain text with line breaks, for titles, previews and search
export function htmlToText(html) {
  if (!html || typeof window === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<body>${sanitizeHtml(html)}</body>`, "text/html");
  const lines = [];
  let line = "";
  const flush = () => { lines.push(line); line = ""; };
  const walk = (node) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) { line += child.textContent; continue; }
      if (child.tagName === "BR") { flush(); continue; }
      const block = BLOCKS.has(child.tagName);
      if (block && line) flush();
      if (child.tagName === "LI") line += "• ";
      walk(child);
      if (block && line) flush();
    }
  };
  walk(doc.body);
  if (line) flush();
  return lines.map(l => l.replace(/\u00a0/g, " ").trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// The first line becomes the idea's title; the rest stays formatted as the note.
export function splitTitle(html) {
  const doc = new DOMParser().parseFromString(`<body>${sanitizeHtml(html)}</body>`, "text/html");
  const body = doc.body;
  // Skip leading empty lines
  while (body.firstChild && ((body.firstChild.nodeType === 3 && !body.firstChild.textContent.trim()) || body.firstChild.tagName === "BR" ||
    (body.firstChild.nodeType === 1 && BLOCKS.has(body.firstChild.tagName) && !body.firstChild.textContent.trim()))) {
    body.firstChild.remove();
  }
  let title = "";
  const first = body.firstChild;
  if (first && first.nodeType === 1 && BLOCKS.has(first.tagName) && !["UL", "OL"].includes(first.tagName)) {
    title = first.textContent;
    first.remove();
  } else {
    // Inline text up to the first line break or block
    while (body.firstChild) {
      const n = body.firstChild;
      if (n.nodeType === 1 && (n.tagName === "BR" || BLOCKS.has(n.tagName))) {
        if (n.tagName === "BR") n.remove();
        break;
      }
      title += n.textContent;
      n.remove();
    }
  }
  return { title: title.trim(), bodyHtml: body.innerHTML.trim() };
}
