// Vercel Serverless Function — kelola user (hanya admin).
// Env di Vercel: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL
const DOMAIN = "@arsip.local";

module.exports = async (req, res) => {
  const URL = process.env.SUPABASE_URL;
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const ADMIN = (process.env.ADMIN_EMAIL || "").toLowerCase();
  if (!URL || !KEY || !ADMIN) return res.status(500).json({ error: "Env belum diatur di Vercel" });

  const admin = (path, opt = {}) =>
    fetch(URL + "/auth/v1" + path, { ...opt, headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", ...(opt.headers || {}) } });

  // Verifikasi pemanggil = admin
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  const me = await fetch(URL + "/auth/v1/user", { headers: { apikey: KEY, Authorization: "Bearer " + token } });
  if (!me.ok) return res.status(401).json({ error: "Belum login" });
  const meUser = await me.json();
  if ((meUser.email || "").toLowerCase() !== ADMIN) return res.status(403).json({ error: "Hanya admin" });

  const body = req.body || {};
  try {
    if (req.method === "GET") {
      const r = await admin("/admin/users?per_page=200");
      const j = await r.json();
      return res.status(200).json({ users: (j.users || []).map((u) => ({ id: u.id, email: u.email })) });
    }
    if (req.method === "POST") {
      const username = String(body.username || "").toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) return res.status(400).json({ error: "Nama user 3-30 karakter: huruf kecil, angka, . _ -" });
      if (String(body.password || "").length < 6) return res.status(400).json({ error: "Password minimal 6 karakter" });
      const r = await admin("/admin/users", { method: "POST", body: JSON.stringify({ email: username + DOMAIN, password: body.password, email_confirm: true }) });
      const j = await r.json();
      if (!r.ok) return res.status(400).json({ error: /already|exists|registered/i.test(JSON.stringify(j)) ? "Nama user sudah dipakai" : (j.msg || j.message || "Gagal") });
      return res.status(200).json({ ok: true });
    }
    if (req.method === "PUT") {
      if (String(body.password || "").length < 6) return res.status(400).json({ error: "Password minimal 6 karakter" });
      const r = await admin("/admin/users/" + encodeURIComponent(body.id), { method: "PUT", body: JSON.stringify({ password: body.password }) });
      return r.ok ? res.status(200).json({ ok: true }) : res.status(400).json({ error: "Gagal ganti password" });
    }
    if (req.method === "DELETE") {
      if (body.id === meUser.id) return res.status(400).json({ error: "Tidak bisa menghapus akun sendiri" });
      const r = await admin("/admin/users/" + encodeURIComponent(body.id), { method: "DELETE" });
      return r.ok ? res.status(200).json({ ok: true }) : res.status(400).json({ error: "Gagal hapus" });
    }
    return res.status(405).json({ error: "Method tidak didukung" });
  } catch (e) {
    return res.status(500).json({ error: "Server error" });
  }
};