// Vercel Serverless Function: kelola user (khusus admin)
// Env vars di Vercel: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_USERS
const { createClient } = require("@supabase/supabase-js");
const DOMAIN = "@arsip.local";

module.exports = async (req, res) => {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(500).json({ error: "Server belum dikonfigurasi (env var)." });
  const admin = createClient(url, key, { auth: { persistSession: false } });

  // 1. Pastikan pemanggil adalah admin
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  const { data: caller } = await admin.auth.getUser(token);
  const email = caller?.user?.email?.toLowerCase();
  const admins = (process.env.ADMIN_USERS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    .map((s) => (s.includes("@") ? s : s + DOMAIN));
  if (!email || !admins.includes(email)) return res.status(403).json({ error: "Khusus admin." });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  try {
    if (req.method === "GET") {
      const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 });
      if (error) throw error;
      return res.json({ users: data.users.map((u) => ({ id: u.id, email: u.email })) });
    }
    if (req.method === "POST") {
      const username = String(body.username || "").trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) return res.status(400).json({ error: "Nama user 3-30 karakter: huruf kecil, angka, titik, strip, underscore." });
      if (String(body.password || "").length < 6) return res.status(400).json({ error: "Password minimal 6 karakter." });
      const { error } = await admin.auth.admin.createUser({ email: username + DOMAIN, password: body.password, email_confirm: true });
      if (error) throw error;
      return res.json({ ok: true });
    }
    if (req.method === "PATCH" || req.method === "PUT") {
      if (String(body.password || "").length < 6) return res.status(400).json({ error: "Password minimal 6 karakter." });
      const { error } = await admin.auth.admin.updateUserById(body.id, { password: body.password });
      if (error) throw error;
      return res.json({ ok: true });
    }
    if (req.method === "DELETE") {
      if (body.id === caller.user.id) return res.status(400).json({ error: "Tidak bisa menghapus akun sendiri." });
      const { error } = await admin.auth.admin.deleteUser(body.id);
      if (error) throw error;
      return res.json({ ok: true });
    }
    res.status(405).json({ error: "Method tidak didukung." });
  } catch (e) {
    res.status(400).json({ error: e.message || "Terjadi kesalahan." });
  }
};
