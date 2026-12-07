const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const BUCKET = "arsip";
const DOMAIN = "@arsip.local"; // nama user "budi" => budi@arsip.local
const uname = (e) => e.replace(DOMAIN, "");
const KATEGORI = {
  SDM: ["Surat Keputusan", "Kontrak Kerja", "Data Pegawai", "Cuti & Absensi", "Pelatihan", "Penilaian Kinerja", "Lainnya"],
  Pengadaan: ["Kontrak/SPK", "Berita Acara", "Purchase Order", "Invoice", "Penawaran", "Aset & Inventaris", "Lainnya"],
};
let bagian = "SDM";
let docs = [];
const $ = (id) => document.getElementById(id);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Auth (login pakai nama user) ----------
const toEmail = (u) => { u = u.trim().toLowerCase(); return u.includes("@") ? u : u + DOMAIN; };
const toName = uname;

async function init() {
  const { data } = await sb.auth.getSession();
  showFor(data.session);
  sb.auth.onAuthStateChange((ev, session) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") showFor(session); });
}
function showFor(session) {
  $("loginView").classList.toggle("hidden", !!session);
  $("appView").classList.toggle("hidden", !session);
  if (session) { $("userEmail").textContent = "👤 " + toName(session.user.email); load(); checkAdmin(); }
}
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: toEmail($("email").value), password: $("password").value });
  if (error) $("loginError").textContent = "Login gagal: nama user atau password salah.";
});
$("logoutBtn").onclick = () => sb.auth.signOut();

// ---------- Data ----------
async function load() {
  const { data, error } = await sb.from("dokumen").select("*").eq("bagian", bagian).order("created_at", { ascending: false });
  if (error) { alert("Gagal memuat data: " + error.message); return; }
  docs = data;
  const years = [...new Set(docs.map((d) => d.tahun))].sort((a, b) => b - a);
  $("filterTahun").innerHTML = '<option value="">Semua tahun</option>' + years.map((y) => `<option>${y}</option>`).join("");
  render();
}
function render() {
  const q = $("search").value.trim().toLowerCase();
  const th = $("filterTahun").value;
  const list = docs.filter((d) =>
    (!th || String(d.tahun) === th) &&
    (!q || [d.judul, d.nomor, d.kategori, d.keterangan, d.file_name].join(" ").toLowerCase().includes(q))
  );
  $("count").textContent = `${list.length} dokumen di ${bagian}`;
  $("rows").innerHTML = list.length
    ? list.map((d) => `<tr>
        <td><b>${esc(d.judul)}</b></td><td>${esc(d.nomor)}</td><td>${esc(d.kategori)}</td>
        <td>${esc(d.tahun)}</td><td>${esc(d.keterangan)}</td>
        <td class="act">
          <button class="btn" onclick="openDoc('${d.id}')">Buka</button>
          <button class="btn" onclick="downloadDoc('${d.id}')">Unduh</button>
          <button class="btn danger" onclick="deleteDoc('${d.id}')">Hapus</button>
        </td></tr>`).join("")
    : '<tr><td colspan="6" class="empty">Belum ada dokumen.</td></tr>';
}
$("search").addEventListener("input", render);
$("filterTahun").addEventListener("change", render);
document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => {
  document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
  t.classList.add("active");
  bagian = t.dataset.bagian;
  $("search").value = "";
  load();
}));

// ---------- Buka / Unduh / Hapus ----------
const find = (id) => docs.find((d) => d.id === id);
async function signed(d, download) {
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(d.file_path, 120, download ? { download: d.file_name } : undefined);
  if (error) { alert("Gagal: " + error.message); return null; }
  return data.signedUrl;
}
window.openDoc = async (id) => { const u = await signed(find(id), false); if (u) window.open(u, "_blank"); };
window.downloadDoc = async (id) => { const u = await signed(find(id), true); if (u) location.href = u; };
window.deleteDoc = async (id) => {
  const d = find(id);
  if (!confirm(`Hapus "${d.judul}"? Tindakan ini tidak bisa dibatalkan.`)) return;
  await sb.storage.from(BUCKET).remove([d.file_path]);
  const { error } = await sb.from("dokumen").delete().eq("id", id);
  if (error) alert("Gagal hapus: " + error.message);
  load();
};

// ---------- Upload ----------
$("addBtn").onclick = () => {
  $("modalBagian").textContent = "— " + bagian;
  $("kategoriList").innerHTML = KATEGORI[bagian].map((k) => `<option value="${k}">`).join("");
  $("uploadForm").reset();
  $("fTahun").value = new Date().getFullYear();
  $("uploadError").textContent = "";
  $("modal").showModal();
};
$("cancelBtn").onclick = () => $("modal").close();
$("uploadForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = $("fFile").files[0];
  if (file.size > 20 * 1024 * 1024) { $("uploadError").textContent = "File lebih dari 20 MB."; return; }
  $("saveBtn").disabled = true;
  $("uploadError").textContent = "";
  const safe = file.name.replace(/[^\w.\-]+/g, "_");
  const path = `${bagian}/${Date.now()}_${safe}`;
  const up = await sb.storage.from(BUCKET).upload(path, file);
  if (up.error) { $("uploadError").textContent = "Upload gagal: " + up.error.message; $("saveBtn").disabled = false; return; }
  const { data: u } = await sb.auth.getUser();
  const { error } = await sb.from("dokumen").insert({
    bagian, judul: $("fJudul").value.trim(), nomor: $("fNomor").value.trim(),
    kategori: $("fKategori").value.trim(), tahun: +$("fTahun").value,
    keterangan: $("fKet").value.trim(), file_path: path, file_name: file.name, created_by: u.user.id,
  });
  $("saveBtn").disabled = false;
  if (error) { await sb.storage.from(BUCKET).remove([path]); $("uploadError").textContent = "Gagal simpan: " + error.message; return; }
  $("modal").close();
  load();
});

// ---------- Kelola user (admin) ----------
async function api(method, body) {
  const { data } = await sb.auth.getSession();
  const r = await fetch("/api/users", {
    method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Gagal (" + r.status + ")");
  return j;
}
async function checkAdmin() {
  try { await api("GET"); $("usersBtn").classList.remove("hidden"); } catch { $("usersBtn").classList.add("hidden"); }
}
async function loadUsers() {
  const { users } = await api("GET");
  $("usersList").innerHTML = users.map((u) => `<tr><td>${esc(uname(u.email))}</td>
    <td class="act"><button class="btn" onclick="resetUser('${u.id}')">Ganti password</button>
    <button class="btn danger" onclick="delUser('${u.id}','${esc(uname(u.email))}')">Hapus</button></td></tr>`).join("");
}
$("usersBtn").onclick = async () => { $("usersMsg").textContent = ""; $("usersModal").showModal(); try { await loadUsers(); } catch (e) { $("usersMsg").textContent = e.message; } };
$("closeUsers").onclick = () => $("usersModal").close();
$("addUserForm").addEventListener("submit", async (e) => {
  e.preventDefault(); $("usersMsg").textContent = "";
  try {
    await api("POST", { username: $("nuName").value.trim().toLowerCase(), password: $("nuPass").value });
    $("addUserForm").reset(); await loadUsers();
  } catch (err) { $("usersMsg").textContent = err.message; }
});
window.delUser = async (id, name) => {
  if (!confirm(`Hapus user "${name}"?`)) return;
  try { await api("DELETE", { id }); await loadUsers(); } catch (err) { $("usersMsg").textContent = err.message; }
};
window.resetUser = async (id) => {
  const password = prompt("Password baru (min. 6 karakter):");
  if (!password) return;
  try { await api("PUT", { id, password }); alert("Password diganti."); } catch (err) { $("usersMsg").textContent = err.message; }
};

init();
