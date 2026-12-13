const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const BUCKET = "arsip";
const DOMAIN = "@arsip.local"; // nama user "budi" => budi@arsip.local
const uname = (e) => (e || "").replace(DOMAIN, "");
const toEmail = (u) => { u = u.trim().toLowerCase(); return u.includes("@") ? u : u + DOMAIN; };
const KATEGORI = {
  SDM: ["Surat Keputusan", "Kontrak Kerja", "Data Pegawai", "Cuti & Absensi", "Pelatihan", "Penilaian Kinerja", "Lainnya"],
  Pengadaan: ["Kontrak/SPK", "Berita Acara", "Purchase Order", "Invoice", "Penawaran", "Aset & Inventaris", "Lainnya"],
};
const TITLES = { dashboard: "Dashboard", SDM: "Dokumen SDM", Pengadaan: "Dokumen Pengadaan", users: "Kelola User" };
let view = "dashboard", bagian = "SDM", docs = [], page = 1, editing = null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tgl = (s) => new Date(s).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
function ext(name) {
  const e = (name.split(".").pop() || "").toLowerCase();
  if (e === "pdf") return ["pdf", "PDF"];
  if (["doc", "docx"].includes(e)) return ["doc", "DOC"];
  if (["xls", "xlsx", "csv"].includes(e)) return ["xls", "XLS"];
  if (["ppt", "pptx"].includes(e)) return ["ppt", "PPT"];
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(e)) return ["img", "IMG"];
  return ["", e.slice(0, 4).toUpperCase() || "FILE"];
}

// ---------- Auth ----------
async function init() {
  const { data } = await sb.auth.getSession();
  showFor(data.session);
  sb.auth.onAuthStateChange((ev, session) => { if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") showFor(session); });
}
function showFor(session) {
  $("loginView").classList.toggle("hidden", !!session);
  $("appView").classList.toggle("hidden", !session);
  if (!session) return;
  const n = uname(session.user.email);
  $("userEmail").textContent = n;
  $("avatar").textContent = n.charAt(0);
  setView("dashboard");
  checkAdmin();
}
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: toEmail($("email").value), password: $("password").value });
  if (error) $("loginError").textContent = "Login gagal: nama user atau password salah.";
});
$("logoutBtn").onclick = () => sb.auth.signOut();

// ---------- Navigasi ----------
document.querySelectorAll(".menu").forEach((m) => (m.onclick = () => { setView(m.dataset.view); if (innerWidth <= 860) document.body.classList.remove("collapsed"); }));
$("menuBtn").onclick = () => document.body.classList.toggle("collapsed");
document.querySelector(".backdrop").onclick = () => document.body.classList.remove("collapsed");
if (innerWidth <= 860) document.body.classList.remove("collapsed");

let presetKat = "";
function setView(v, kat) {
  view = v;
  document.querySelectorAll(".menu").forEach((m) => m.classList.toggle("active", m.dataset.view === v));
  const isDoc = v === "SDM" || v === "Pengadaan";
  $("v-dashboard").classList.toggle("hidden", v !== "dashboard");
  $("v-docs").classList.toggle("hidden", !isDoc);
  $("v-users").classList.toggle("hidden", v !== "users");
  $("crumb").textContent = "Home » " + TITLES[v];
  if (v === "dashboard") loadDash();
  if (isDoc) { bagian = v; $("docsTitle").textContent = TITLES[v]; $("search").value = ""; $("filterKategori").value = ""; $("filterTahun").value = ""; presetKat = kat || ""; page = 1; loadDocs(); }
  if (v === "users") { $("usersMsg").textContent = ""; loadUsers(); }
}

document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => setView(b.dataset.go)));

// ---------- Dashboard ----------
async function loadDash() {
  const h = new Date().getHours();
  $("greet").textContent = `${h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam"}, ${$("userEmail").textContent}`;
  const { data, count } = await sb.from("dokumen").select("id,bagian,judul,kategori,tahun,created_at", { count: "exact" }).order("created_at", { ascending: false }).range(0, 4999);
  const all = data || [];
  const sdm = all.filter((d) => d.bagian === "SDM"), peng = all.filter((d) => d.bagian === "Pengadaan");
  const now = new Date();
  const month = all.filter((d) => { const t = new Date(d.created_at); return t.getMonth() === now.getMonth() && t.getFullYear() === now.getFullYear(); }).length;
  $("kTotal").textContent = count ?? all.length; $("kSDM").textContent = sdm.length; $("kPeng").textContent = peng.length; $("kMonth").textContent = month;
  chips("chipsSDM", "SDM", sdm); chips("chipsPeng", "Pengadaan", peng);

  // grafik per tahun (6 tahun terakhir)
  const years = [...new Set(all.map((d) => d.tahun).filter(Boolean))].sort((a, b) => a - b).slice(-6);
  const rows = years.map((y) => ({ y, s: sdm.filter((d) => d.tahun === y).length, p: peng.filter((d) => d.tahun === y).length }));
  const max = Math.max(1, ...rows.map((r) => r.s + r.p));
  $("bars").innerHTML = rows.length ? rows.map((r) => `<div class="bar-col" title="${r.y}: SDM ${r.s}, Pengadaan ${r.p}">
      <em>${r.s + r.p}</em><div class="stack" style="flex:${(r.s + r.p) / max}"><i class="s" style="flex:${r.p}"></i><i class="p" style="flex:${r.s}"></i></div><b>${r.y}</b></div>`).join("")
    : '<div class="empty">Belum ada data.</div>';

  $("recent").innerHTML = all.length ? all.slice(0, 6).map((d) => `<div class="item" data-v="${esc(d.bagian)}">
      <span class="badge">${esc(d.bagian)}</span><div class="t"><b>${esc(d.judul)}</b><small>${esc(d.kategori)} · ${tgl(d.created_at)}</small></div></div>`).join("")
    : '<div class="empty">Belum ada dokumen.</div>';
}
function chips(id, b, list) {
  const n = {}; list.forEach((d) => (n[d.kategori] = (n[d.kategori] || 0) + 1));
  const cats = [...new Set([...KATEGORI[b], ...Object.keys(n)])].sort((x, y) => (n[y] || 0) - (n[x] || 0));
  $(id).innerHTML = cats.map((k) => `<button class="chip2 ${n[k] ? "" : "zero"}" data-v="${b}" data-k="${esc(k)}">${esc(k)}<b>${n[k] || 0}</b></button>`).join("");
}
document.addEventListener("click", (e) => { const c = e.target.closest("[data-v]:not(.menu)"); if (c) setView(c.dataset.v, c.dataset.k); });

// ---------- Daftar dokumen ----------
async function loadDocs() {
  const { data, error } = await sb.from("dokumen").select("*").eq("bagian", bagian).order("created_at", { ascending: false });
  if (error) { alert("Gagal memuat data: " + error.message); return; }
  docs = data;
  const cats = [...new Set([...KATEGORI[bagian], ...docs.map((d) => d.kategori).filter(Boolean)])];
  const years = [...new Set(docs.map((d) => d.tahun))].sort((a, b) => b - a);
  const keepK = presetKat || $("filterKategori").value; presetKat = ""; const keepT = $("filterTahun").value;
  $("filterKategori").innerHTML = '<option value="">Semua Kategori</option>' + cats.map((c) => `<option>${esc(c)}</option>`).join("");
  $("filterTahun").innerHTML = '<option value="">Semua Tahun</option>' + years.map((y) => `<option>${y}</option>`).join("");
  $("filterKategori").value = keepK; $("filterTahun").value = keepT;
  render();
}
function render() {
  const q = $("search").value.trim().toLowerCase(), k = $("filterKategori").value, th = $("filterTahun").value;
  const list = docs.filter((d) => (!k || d.kategori === k) && (!th || String(d.tahun) === th) &&
    (!q || [d.judul, d.nomor, d.kategori, d.keterangan, d.file_name].join(" ").toLowerCase().includes(q)));
  const per = +$("perPage").value, pages = Math.max(1, Math.ceil(list.length / per));
  if (page > pages) page = pages;
  const from = (page - 1) * per, slice = list.slice(from, from + per);
  $("rows").innerHTML = slice.length ? slice.map((d, i) => {
    const [cls, lbl] = ext(d.file_name);
    return `<tr>
      <td>${from + i + 1}</td>
      <td><b>${esc(d.judul)}</b>${d.nomor ? `<small>No. ${esc(d.nomor)}</small>` : ""}</td>
      <td><span class="badge">${esc(d.kategori)}</span><small>Tahun ${esc(d.tahun)}</small></td>
      <td>${esc(d.keterangan)}</td>
      <td style="white-space:nowrap">${tgl(d.created_at)}</td>
      <td><div class="file"><button class="chip" title="Buka ${esc(d.file_name)}" onclick="openDoc('${d.id}')"><span class="ext ${cls}">${lbl}</span><span class="n">${esc(d.file_name)}</span></button><button class="dl" title="Unduh" onclick="downloadDoc('${d.id}')">⬇</button></div></td>
      <td class="act"><button class="btn green small" onclick="editDoc('${d.id}')">✎ Edit</button><button class="btn red small" onclick="deleteDoc('${d.id}')">✕ Hapus</button></td></tr>`;
  }).join("") : '<tr><td colspan="7" class="empty">Tidak ada dokumen.</td></tr>';
  $("info").textContent = list.length ? `Menampilkan ${from + 1} sampai ${from + slice.length} dari ${list.length} data` : "Menampilkan 0 data";
  let b = `<button ${page === 1 ? "disabled" : ""} onclick="goPage(${page - 1})">Sebelumnya</button>`;
  for (let p = Math.max(1, page - 2); p <= Math.min(pages, page + 2); p++) b += `<button class="${p === page ? "on" : ""}" onclick="goPage(${p})">${p}</button>`;
  b += `<button ${page === pages ? "disabled" : ""} onclick="goPage(${page + 1})">Berikutnya</button>`;
  $("pager").innerHTML = b;
}
window.goPage = (p) => { page = p; render(); };
["search", "filterKategori", "filterTahun", "perPage"].forEach((id) => $(id).addEventListener(id === "search" ? "input" : "change", () => { page = 1; render(); }));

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
  loadDocs();
};

// ---------- Tambah / Edit ----------
function openModal(d) {
  editing = d || null;
  $("uploadForm").reset();
  $("uploadError").textContent = "";
  $("kategoriList").innerHTML = KATEGORI[bagian].map((k) => `<option value="${k}">`).join("");
  $("modalTitle").textContent = (d ? "Edit Dokumen" : "Tambah Dokumen") + " — " + bagian;
  $("fFile").required = !d;
  $("fileLabel").textContent = d ? `Ganti file (kosongkan jika tidak diganti) — saat ini: ${d.file_name}` : "File (PDF/Word/Excel/gambar, maks 20 MB)";
  $("fJudul").value = d?.judul ?? ""; $("fNomor").value = d?.nomor ?? "";
  $("fKategori").value = d?.kategori ?? ""; $("fTahun").value = d?.tahun ?? new Date().getFullYear();
  $("fKet").value = d?.keterangan ?? "";
  $("modal").showModal();
}
$("addBtn").onclick = () => openModal(null);
window.editDoc = (id) => openModal(find(id));
$("cancelBtn").onclick = () => $("modal").close();
$("uploadForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = $("fFile").files[0];
  if (file && file.size > 20 * 1024 * 1024) { $("uploadError").textContent = "File lebih dari 20 MB."; return; }
  $("saveBtn").disabled = true; $("uploadError").textContent = "";
  const fields = { judul: $("fJudul").value.trim(), nomor: $("fNomor").value.trim(), kategori: $("fKategori").value.trim(), tahun: +$("fTahun").value, keterangan: $("fKet").value.trim() };
  let path = null;
  if (file) {
    path = `${bagian}/${Date.now()}_${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const up = await sb.storage.from(BUCKET).upload(path, file);
    if (up.error) { $("uploadError").textContent = "Upload gagal: " + up.error.message; $("saveBtn").disabled = false; return; }
    fields.file_path = path; fields.file_name = file.name;
  }
  let error;
  if (editing) ({ error } = await sb.from("dokumen").update(fields).eq("id", editing.id));
  else { const { data: u } = await sb.auth.getUser(); ({ error } = await sb.from("dokumen").insert({ ...fields, bagian, created_by: u.user.id })); }
  $("saveBtn").disabled = false;
  if (error) { if (path) await sb.storage.from(BUCKET).remove([path]); $("uploadError").textContent = "Gagal simpan: " + error.message; return; }
  if (editing && path) await sb.storage.from(BUCKET).remove([editing.file_path]);
  $("modal").close();
  loadDocs();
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
  let ok = false;
  try { await api("GET"); ok = true; } catch {}
  document.querySelectorAll(".admin-only").forEach((el) => el.classList.toggle("hidden", !ok));
}
async function loadUsers() {
  try {
    const { users } = await api("GET");
    $("usersList").innerHTML = users.map((u, i) => `<tr><td>${i + 1}</td><td><b>${esc(uname(u.email))}</b></td>
      <td class="act"><button class="btn green small" onclick="resetUser('${u.id}')">✎ Ganti password</button>
      <button class="btn red small" onclick="delUser('${u.id}','${esc(uname(u.email))}')">✕ Hapus</button></td></tr>`).join("");
  } catch (e) { $("usersMsg").textContent = e.message; }
}
$("addUserForm").addEventListener("submit", async (e) => {
  e.preventDefault(); $("usersMsg").textContent = "";
  try { await api("POST", { username: $("nuName").value.trim().toLowerCase(), password: $("nuPass").value }); $("addUserForm").reset(); await loadUsers(); }
  catch (err) { $("usersMsg").textContent = err.message; }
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
