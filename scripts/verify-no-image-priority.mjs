/**
 * No `priority` on `next/image`.
 *
 * Next.js 16 deprecated the `priority` prop (see
 * node_modules/next/dist/docs/01-app/03-api-reference/02-components/image.md,
 * "priority"). The repo rule is `loading="eager"` + `fetchPriority="high"`
 * for an above-the-fold image. Six components still carried `priority` until
 * 4 Dec 2026; this keeps a seventh from arriving.
 *
 * It looks at every `<Image ...>` element in a file that imports `next/image`
 * and fails on a bare `priority` attribute or `priority={...}` inside it.
 *
 * Run: node scripts/verify-no-image-priority.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

/** Name the file binds `next/image` to (`Image` almost always). */
function imageBinding(src) {
  const m = src.match(/import\s+(\w+)\s+from\s+["']next\/image["']/);
  return m ? m[1] : null;
}

/** Offending lines, as `path:line`. */
function findPriorityProps(src, path = "<input>") {
  const tag = imageBinding(src);
  if (!tag) return [];
  const hits = [];
  const open = new RegExp(`<${tag}\\b`, "g");
  let m;
  while ((m = open.exec(src))) {
    // The element ends at the first `/>` or `>` that is not inside braces.
    let depth = 0;
    let end = m.index + m[0].length;
    for (; end < src.length; end += 1) {
      const c = src[end];
      if (c === "{") depth += 1;
      else if (c === "}") depth -= 1;
      else if (c === ">" && depth === 0) break;
    }
    const body = src.slice(m.index, end);
    const attr = body.search(/\spriority(\s|=|\/|$)/);
    if (attr !== -1) {
      // `attr` sits on the whitespace before the name; +1 lands on the `p`.
      const line = src.slice(0, m.index + attr + 1).split("\n").length;
      hits.push(`${path}:${line}`);
    }
  }
  return hits;
}

// Self-test, so a broken matcher cannot pass the gate by finding nothing.
const sample = [
  'import Image from "next/image";',
  "<Image src='/a.png' alt='' width={1} height={1}",
  "  priority",
  "/>",
  "<Image src='/b.png' alt='' width={1} height={1} loading=\"eager\" fetchPriority=\"high\" />",
  "<Image src='/c.png' alt='' fill priority={true} sizes={`${1}px`} />",
].join("\n");
const selfHits = findPriorityProps(sample);
if (JSON.stringify(selfHits) !== JSON.stringify(["<input>:3", "<input>:6"])) {
  console.error(`verify-no-image-priority: self-test failed, got ${JSON.stringify(selfHits)}`);
  process.exit(1);
}
console.log("  ok  matcher finds bare and braced priority, ignores fetchPriority");

const files = walk("src");
const hits = files.flatMap((f) => findPriorityProps(readFileSync(f, "utf8"), f));
if (hits.length) {
  console.error(
    `next/image \`priority\` is deprecated in Next 16; use loading="eager" fetchPriority="high":\n  ` +
      hits.join("\n  "),
  );
  process.exit(1);
}
console.log(`  ok  no next/image priority prop in ${files.length} .tsx files`);
