/**
 * A large picture reaches the upload route small enough, and a refusal reads as words. Vercel refuses a
 * request over 4.5 MB before the site's code runs, and the editor sent the file as it was, then read the refusal as JSON.
 * Also: the editor reads a content file over 1 MB with the GitHub driver, which the contents API answers empty, and
 * its save is one commit that moves the branch without force and writes content only.
 * Run: npx --yes tsx scripts/upload-fit.test.ts (no network).
 */
import { existsSync, readFileSync } from "node:fs";
import { SEND_LIMIT_BYTES, fitForUpload, uploadAnswer, type FitTools } from "../packages/schema/src/upload-fit";

let fails = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) fails++;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${ok || !detail ? "" : `\n      ${detail}`}`);
};
const url = (p: string) => new URL(`../${p}`, import.meta.url);

const picture = (bytes: number, type = "image/jpeg", name = "kiln.jpg") => new File([new Uint8Array(bytes)], name, { type });
/** A stand-in browser: an encoded picture weighs its pixels times the quality times `perPixel`. */
function tools(perPixel: number, size = { width: 6000, height: 4000 }) {
  const drawn: { width: number; height: number; type: string; quality: number }[] = [];
  const t: FitTools = {
    decode: async () => size,
    draw: async (_bitmap, width, height, type, quality) => {
      drawn.push({ width, height, type, quality });
      return new Blob([new Uint8Array(Math.round(width * height * quality * perPixel))], { type });
    },
  };
  return { t, drawn };
}
const failure = async (p: Promise<unknown>) => p.then(() => "", (e: Error) => e.message);

async function main() {
  console.log("a picture on its way to the server");
  const small = picture(SEND_LIMIT_BYTES);
  check("a file under the limit is sent as it is", (await fitForUpload(small, {}, tools(1).t)) === small);
  const a = tools(0.4);
  const out = await fitForUpload(picture(8_000_000), {}, a.t);
  check("an 8 MB photo is scaled to 2400px and sent under the limit", out.size <= SEND_LIMIT_BYTES && a.drawn[0].width === 2400 && a.drawn[0].height === 1600, `${out.size} ${JSON.stringify(a.drawn)}`);
  check("it keeps its name, as a JPEG", out.name === "kiln.jpg" && out.type === "image/jpeg", `${out.name} ${out.type}`);
  const b = tools(1.5);
  const harder = await fitForUpload(picture(9_000_000), {}, b.t);
  check("when one size is not enough a smaller one is tried", harder.size <= SEND_LIMIT_BYTES && b.drawn.length > 2, `${b.drawn.length} tries`);
  const c = tools(0.4);
  const logo = await fitForUpload(picture(6_000_000, "image/png", "logo.png"), { keepAlpha: true }, c.t);
  check("Studio's PNG keeps its transparency", logo.type === "image/webp" && logo.name === "logo.webp", `${logo.name} ${logo.type}`);
  check("a picture that never fits says so", (await failure(fitForUpload(picture(9_000_000), {}, tools(20).t))).includes("still over 4 MB"));
  check("a large GIF says so", (await failure(fitForUpload(picture(6_000_000, "image/gif", "a.gif"), {}, tools(1).t))).includes("A GIF can be up to 4 MB"));
  const heic: FitTools = { decode: async () => { throw new Error("unsupported"); }, draw: async () => null };
  check("a file the browser cannot read says so", (await failure(fitForUpload(picture(6_000_000, "image/heic", "a.heic"), {}, heic))).includes("Save it as a JPEG"));

  console.log("the server's answer");
  const platform = new Response("Request Entity Too Large\n\nFUNCTION_PAYLOAD_TOO_LARGE", { status: 413 });
  check("a platform 413 reads as words", (await uploadAnswer(platform)).error?.includes("too large") === true);
  check("any other page instead of JSON names the status", (await uploadAnswer(new Response("<html>", { status: 502 }))).error?.includes("502") === true);
  check("a route's own answer is passed through", (await uploadAnswer(new Response(JSON.stringify({ error: "No file." }), { status: 400 }))).error === "No file.");
  if (existsSync(url("src/app/admin/(app)/media/Uploader.tsx"))) {
    const uploader = readFileSync(url("src/app/admin/(app)/media/Uploader.tsx"), "utf8");
    check("the site's editor scales and reads the answer that way", uploader.includes("await fitForUpload(file)") && uploader.includes("await uploadAnswer"));
  }
  if (existsSync(url("studio/app/(studio)/tenants/[slug]/SiteEditor.tsx"))) {
    const editor = readFileSync(url("studio/app/(studio)/tenants/[slug]/SiteEditor.tsx"), "utf8");
    check("so does Studio", editor.includes("await fitForUpload(file, { keepAlpha: true })") && editor.includes("await uploadAnswer"));
  }

  if (!existsSync(url("src/lib/crm/store.ts"))) return console.log("  - the CRM is off on this site: no store to read");
  console.log("a content file over 1 MB");
  const posts = JSON.stringify({ posts: [{ body: "kiln ".repeat(300_000) }] });
  const asked: string[] = [];
  globalThis.fetch = (async (input: unknown) => {
    const address = String(input);
    asked.push(address);
    const body = address.includes("/git/blobs/")
      ? { content: Buffer.from(posts).toString("base64").replace(/.{60}/g, "$&\n"), encoding: "base64" }
      : { content: "", encoding: "none", sha: "abc123" };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  process.env.CRM_DRIVER = "github";
  process.env.GITHUB_TOKEN = "test-token";
  process.env.GITHUB_REPO = "kopje/site";
  // A plain string, so the type checker does not resolve it in a site without the CRM.
  const store = "../src/lib/crm/store";
  const { readJson } = (await import(store)) as { readJson: <T>(p: string) => Promise<T> };
  const read = await readJson<{ posts: { body: string }[] }>("src/data/posts.json").catch((e: Error) => e.message);
  check("posts.json over 1 MB is read whole", typeof read !== "string" && read.posts[0].body.length === 1_500_000, typeof read === "string" ? read : "");
  check("from the blob API, once", asked.length === 2 && asked[1].endsWith("/repos/kopje/site/git/blobs/abc123"), asked.join(" "));

  const pages = JSON.stringify({ pages: [{ slug: "studio", text: "glaze ".repeat(250_000) }] });
  globalThis.fetch = (async (input: unknown) => {
    const body = String(input).includes("/git/blobs/")
      ? { content: Buffer.from(pages).toString("base64"), encoding: "base64" }
      : { content: "", encoding: "none", sha: "def456" };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  const readPages = await readJson<{ pages: { text: string }[] }>("src/data/pages.json").catch((e: Error) => e.message);
  check("pages.json over 1 MB is read whole", Buffer.byteLength(pages) > 1024 * 1024 && typeof readPages !== "string" && readPages.pages[0].text.length === 1_500_000, typeof readPages === "string" ? readPages : "");

  console.log("a save with the GitHub driver");
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = [];
  let blobs = 0;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const path = String(input).replace("https://api.github.com/repos/kopje/site", "");
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const answer =
      path === "/git/ref/heads/main" ? { object: { sha: "head1" } }
      : path === "/git/commits/head1" ? { tree: { sha: "tree1" } }
      : path === "/git/blobs" ? { sha: `blob${++blobs}` }
      : path === "/git/trees" ? { sha: "tree2" }
      : path === "/git/commits" ? { sha: "commit2" }
      : {};
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as typeof fetch;
  type Write = { path: string; content: string; encoding?: "utf8" | "base64" };
  const { writeFiles } = (await import(store)) as { writeFiles: (files: Write[], message: string) => Promise<{ committed: string[]; sha?: string }> };
  const saved = await writeFiles(
    [
      { path: "src/data/pages.json", content: '{"pages":[]}' },
      { path: "public/images/uploads/kiln.jpg", content: "AAAA", encoding: "base64" },
    ],
    "crm: update the studio page",
  );
  const sent = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path).map((c) => c.body);
  check("each file is a blob in its own encoding", sent("POST", "/git/blobs").map((b) => b?.encoding).sort().join() === "base64,utf-8", JSON.stringify(sent("POST", "/git/blobs")));
  const [tree] = sent("POST", "/git/trees") as { base_tree: string; tree: { path: string; mode: string; type: string }[] }[];
  check("one tree on top of the branch's tree", sent("POST", "/git/trees").length === 1 && tree.base_tree === "tree1" && tree.tree.map((e) => e.path).join() === "src/data/pages.json,public/images/uploads/kiln.jpg" && tree.tree.every((e) => e.mode === "100644" && e.type === "blob"), JSON.stringify(tree));
  const commits = sent("POST", "/git/commits");
  check("one commit on the branch's head", commits.length === 1 && JSON.stringify(commits[0]) === JSON.stringify({ message: "crm: update the studio page", tree: "tree2", parents: ["head1"] }), JSON.stringify(commits));
  const moves = sent("PATCH", "/git/refs/heads/main");
  check("the branch moves to it without force", moves.length === 1 && JSON.stringify(moves[0]) === '{"sha":"commit2"}' && saved.sha === "commit2", JSON.stringify(moves));
  calls.length = 0;
  for (const outside of ["src/app/page.tsx", "src/data/../app/page.tsx", ".github/workflows/ci.yml"]) {
    const why = await failure(writeFiles([{ path: outside, content: "x" }], "crm: no"));
    check(`${outside} is refused before anything is sent`, why.startsWith("Not a CRM-writable path") && calls.length === 0, why || "it was saved");
  }
}

main().then(() => {
  if (fails) {
    console.error(`\n${fails} check${fails === 1 ? "" : "s"} failed`);
    process.exit(1);
  }
  console.log("\nall checks passed");
});
