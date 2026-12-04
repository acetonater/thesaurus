// Perantara Datamuse (fungsi Vercel). API key tetap di server, tidak pernah sampai ke browser.
//
// Isi di Vercel: Project > Settings > Environment Variables, lalu Redeploy.
//   DATAMUSE_KEY         kunci dari Datamuse
//   DATAMUSE_KEY_PARAM   nama parameter URL untuk kunci, sesuai petunjuk Datamuse
//   DATAMUSE_KEY_HEADER  isi ini sebagai ganti PARAM jika kuncinya dikirim lewat header
// Selama belum diisi, aplikasi memanggil Datamuse langsung dari browser.

const ALLOWED = new Set(["sp", "ml", "rel_syn", "rel_ant", "rel_jja", "rel_jjb", "rel_bga", "rel_bgb", "md", "ipa", "max", "s"]);

function reply(body, status, cache = "no-store") {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": cache } });
}

export async function GET(request) {
  const input = new URL(request.url, "http://localhost").searchParams;
  const { DATAMUSE_KEY: key, DATAMUSE_KEY_PARAM: param, DATAMUSE_KEY_HEADER: header } = process.env;
  const ready = Boolean(key && (param || header));
  const endpoint = input.get("endpoint");

  if (endpoint === "status") return reply({ key: ready }, 200);
  if (!ready) return reply({ error: "API key belum diatur" }, 503);
  if (endpoint !== "words" && endpoint !== "sug") return reply({ error: "endpoint tidak dikenal" }, 400);

  // Hanya parameter yang dipakai aplikasi yang diteruskan, agar tidak jadi perantara bebas.
  const url = new URL("https://api.datamuse.com/" + endpoint);
  for (const [name, value] of input) {
    if (!ALLOWED.has(name) || value.length > 60) continue;
    url.searchParams.set(name, name === "max" ? String(Math.min(Number(value) || 10, 500)) : value);
  }
  const headers = {};
  if (param) url.searchParams.set(param, key);
  else headers[header] = key;

  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    if (!res.ok) return reply({ error: "Datamuse menolak permintaan" }, res.status);
    // Disimpan di CDN Vercel sehari, jadi kata populer tidak menghabiskan jatah berulang kali.
    return reply(await res.json(), 200, "public, max-age=0, s-maxage=86400");
  } catch {
    return reply({ error: "Datamuse tidak bisa dihubungi" }, 502);
  }
}
