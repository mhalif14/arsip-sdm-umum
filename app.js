const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const BUCKET = "arsip";
const KATEGORI = {
  SDM: ["Surat Keputusan", "Kontrak Kerja", "Data Pegawai", "Cuti & Absensi", "Pelatihan", "Penilaian Kinerja", "Lainnya"],
  Pengadaan: ["Kontrak/SPK", "Berita Acara", "Purchase Order", "Invoice", "Penawaran", "Aset & Inventaris", "Lainnya"],
};
let bagian = "SDM";
let docs = [];
const $ = (id) => document.getElementById(id);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Auth ----------
async function init() {
  const { data } = await sb.auth.getSession();
  showFor(data.session);
  sb.auth.onAuthStateChange((_e, session) => showFor(session));
}
function showFor(session) {
  $("loginView").classList.toggle("hidden", !!session);
  $("appView").classList.toggle("hidden", !session);
  if (session) { $("userEmail").textContent = session.user.email; load(); }
}
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
  if (error) $("loginError").textContent = "Login gagal: email atau password salah.";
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

init();
