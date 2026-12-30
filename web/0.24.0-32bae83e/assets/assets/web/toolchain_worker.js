// The web 墨伴's compiler (lib/local/toolchain_web.dart, compiler_web.dart): YoWASP Clang, downloaded from
// npm's registry, checked, unpacked into IndexedDB, and run here, off the page's own thread.
// In: {id, do: 'status'|'download'|'remove'|'compile', ...}; out: {id, progress} and at the end {id, ok, ...}.
'use strict';
const open = () => new Promise((done, fail) => {
  const r = indexedDB.open('moban-toolchain', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => done(r.result);
  r.onerror = () => fail(r.error);
});
const run = async (mode, what) => {
  const db = await open();
  try {
    return await new Promise((done, fail) => {
      const t = db.transaction('files', mode), r = what(t.objectStore('files'));
      t.oncomplete = () => done(r && r.result);
      t.onerror = t.onabort = () => fail(t.error || new Error('IndexedDB'));
    });
  } finally { db.close(); }
};
const read = (name) => run('readonly', (s) => s.get(name));

// crypto.subtle is only there on https pages, and this one comes from the device by http.
const K = (() => {
  const primes = [], k = [];
  for (let n = 2; primes.length < 80; n++) if (primes.every((p) => n % p)) primes.push(n);
  const root = (n, e) => {  // the fraction of n's square or cube root, 64 bits
    let lo = 0n, hi = 1n << 68n;
    const target = BigInt(n) << (64n * BigInt(e));
    while (hi - lo > 1n) { const m = (lo + hi) >> 1n; if (m ** BigInt(e) <= target) lo = m; else hi = m; }
    return lo & 0xffffffffffffffffn;
  };
  for (const p of primes) k.push(root(p, 3));
  return { k, h: primes.slice(0, 8).map((p) => root(p, 2)) };
})();
function sha512(data) {
  const hi = (v) => Number(v >> 32n) | 0, lo = (v) => Number(v & 0xffffffffn) | 0;
  const KH = Int32Array.from(K.k, hi), KL = Int32Array.from(K.k, lo), H = Int32Array.from(K.h.flatMap((v) => [hi(v), lo(v)]));
  const size = Math.ceil((data.length + 17) / 128) * 128, last = new Uint8Array(size - (data.length & ~127));
  last.set(data.subarray(data.length & ~127));
  last[data.length & 127] = 0x80;
  new DataView(last.buffer).setUint32(last.length - 4, (data.length * 8) >>> 0);
  new DataView(last.buffer).setUint32(last.length - 8, Math.floor(data.length / 0x20000000));
  const W = new Int32Array(160), v = new Int32Array(16);
  const block = (d, at) => {
    for (let i = 0; i < 32; i++, at += 4) W[i] = (d[at] << 24) | (d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3];
    for (let i = 32; i < 160; i += 2) {
      const ah = W[i - 30], al = W[i - 29], bh = W[i - 4], bl = W[i - 3];
      const s0h = ((ah >>> 1) | (al << 31)) ^ ((ah >>> 8) | (al << 24)) ^ (ah >>> 7), s0l = ((al >>> 1) | (ah << 31)) ^ ((al >>> 8) | (ah << 24)) ^ ((al >>> 7) | (ah << 25));
      const s1h = ((bh >>> 19) | (bl << 13)) ^ ((bl >>> 29) | (bh << 3)) ^ (bh >>> 6), s1l = ((bl >>> 19) | (bh << 13)) ^ ((bh >>> 29) | (bl << 3)) ^ ((bl >>> 6) | (bh << 26));
      const l = (W[i - 31] >>> 0) + (s0l >>> 0) + (W[i - 13] >>> 0) + (s1l >>> 0);
      W[i] = W[i - 32] + s0h + W[i - 14] + s1h + ((l / 0x100000000) | 0);
      W[i + 1] = l;
    }
    v.set(H);
    let [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl] = H;
    for (let i = 0; i < 80; i++) {
      const S1h = ((eh >>> 14) | (el << 18)) ^ ((eh >>> 18) | (el << 14)) ^ ((el >>> 9) | (eh << 23)), S1l = ((el >>> 14) | (eh << 18)) ^ ((el >>> 18) | (eh << 14)) ^ ((eh >>> 9) | (el << 23));
      const t1l = (hl >>> 0) + (S1l >>> 0) + (((el & fl) ^ (~el & gl)) >>> 0) + (KL[i] >>> 0) + (W[2 * i + 1] >>> 0);
      const t1h = (hh + S1h + ((eh & fh) ^ (~eh & gh)) + KH[i] + W[2 * i] + ((t1l / 0x100000000) | 0)) | 0;
      const S0h = ((ah >>> 28) | (al << 4)) ^ ((al >>> 2) | (ah << 30)) ^ ((al >>> 7) | (ah << 25)), S0l = ((al >>> 28) | (ah << 4)) ^ ((ah >>> 2) | (al << 30)) ^ ((ah >>> 7) | (al << 25));
      const t2l = (S0l >>> 0) + (((al & bl) ^ (al & cl) ^ (bl & cl)) >>> 0), t2h = (S0h + ((ah & bh) ^ (ah & ch) ^ (bh & ch)) + ((t2l / 0x100000000) | 0)) | 0;
      hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el;
      let s = (dl >>> 0) + (t1l >>> 0);
      eh = (dh + t1h + ((s / 0x100000000) | 0)) | 0; el = s | 0;
      dh = ch; dl = cl; ch = bh; cl = bl; bh = ah; bl = al;
      s = (t1l >>> 0) + (t2l >>> 0);
      ah = (t1h + t2h + ((s / 0x100000000) | 0)) | 0; al = s | 0;
    }
    [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl].forEach((x, i) => { v[i] = x; });
    for (let i = 0; i < 16; i += 2) {
      const s = (H[i + 1] >>> 0) + (v[i + 1] >>> 0);
      H[i] = H[i] + v[i] + ((s / 0x100000000) | 0);
      H[i + 1] = s;
    }
  };
  for (let at = 0; at + 128 <= data.length; at += 128) block(data, at);
  for (let at = 0; at < last.length; at += 128) block(last, at);
  let out = '';
  for (const x of H) out += String.fromCharCode((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255);
  return btoa(out);
}

const jobs = {
  // Ready when the mark written last is there.
  async status({ version }) { return (await read('.complete')) === version ? { bytes: await read('.bytes') } : { bytes: 0 }; },

  async download({ url, digest, version, names }, tell) {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error('network');
    const total = +answer.headers.get('content-length') || 28e6, parts = [], reader = answer.body.getReader();
    let got = 0;
    for (let p; !(p = await reader.read()).done;) { parts.push(p.value); got += p.value.length; tell({ progress: Math.min(1, got / total) }); }
    tell({ unpacking: true });
    const packed = new Uint8Array(got);
    let at = 0;
    for (const p of parts) { packed.set(p, at); at += p.length; }
    if (sha512(packed) !== digest) throw new Error('digest');
    const tar = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    await run('readwrite', (s) => s.clear());
    const text = (from, n) => { let s = ''; for (let i = from; i < from + n && tar[i]; i++) s += String.fromCharCode(tar[i]); return s; };
    let bytes = 0;
    const found = new Set();
    for (let p = 0; p + 512 <= tar.length && tar[p];) {
      const name = text(p, 100).replace('package/gen/', ''), size = parseInt(text(p + 124, 12), 8) || 0;
      if (names.includes(name) && text(p, 100).startsWith('package/gen/')) {  // fixed names, nothing else is kept
        await run('readwrite', (s) => s.put(tar.slice(p + 512, p + 512 + size), name));
        bytes += size;
        found.add(name);
      }
      p += 512 + Math.ceil(size / 512) * 512;
    }
    if (found.size !== names.length) throw new Error('incomplete');
    await run('readwrite', (s) => { s.put(bytes, '.bytes'); s.put(version, '.complete'); });
    return { bytes };
  },

  async remove() { await run('readwrite', (s) => s.clear()); clang = null; return {}; },

  async compile({ args, files }, tell) {
    clang ??= load();
    const { runClang } = await clang;
    const tree = {};
    for (const [path, data] of Object.entries(files)) {
      const parts = path.split('/'), name = parts.pop();
      let node = tree;
      for (const p of parts) node = node[p] ??= {};
      node[name] = data;
    }
    let log = '';
    const words = new TextDecoder(), hear = (b) => { if (b) log += words.decode(b, { stream: true }); };
    try {
      const out = await runClang(args, tree, { stdout: hear, stderr: hear, fetchProgress: (e) => tell({ progress: e.doneLength / Math.max(1, e.totalLength) }) });
      return { wasm: (out && out['app.wasm']) || null, log };
    } catch (e) {
      return { wasm: null, log: log + (e && e.code !== undefined ? '' : '\n' + ((e && e.message) || e)) };
    }
  },
};

let clang = null;
// The bundle asks for its parts beside itself; they come from IndexedDB.
async function load() {
  const real = self.fetch.bind(self);
  self.fetch = async (what, options) => {
    const url = String(what.url || what);
    if (!url.startsWith('http://moban.invalid/')) return real(what, options);
    const data = await read(url.slice(21));
    if (!data) throw new Error(url);
    return new Response(data, { headers: { 'Content-Type': url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream', 'Content-Length': String(data.length) } });
  };
  const source = new TextDecoder().decode(await read('bundle.js')).replaceAll('import.meta.url', "'http://moban.invalid/bundle.js'");
  const at = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  try { return await import(at); } finally { URL.revokeObjectURL(at); }
}

onmessage = async ({ data: m }) => {
  const tell = (x) => postMessage({ id: m.id, ...x });
  try { tell({ ok: true, ...(await jobs[m.do](m, tell)) }); } catch (e) { tell({ ok: false, error: String((e && e.message) || e) }); }
};
