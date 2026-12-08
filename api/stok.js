// KonterOnline - Vercel. Mengambil stok live dari KhfyPay.
const KHFY = 'https://panel.khfy-store.com';

// Harga & kuota A1-A4 per kode paket. Ubah di sini kalau harga berubah.
// harga null = tampil "Hubungi admin".
const PRODUK = {
  XLA14: { nama: "SuperMini", harga: 48000, a: ["13-15 GB", "15-17 GB", "20-22 GB", "30-32 GB"] },
  XLA20: { nama: "SuperMini V2", harga: 51000, a: ["19-21 GB", "21-23 GB", "26-28 GB", "36-38 GB"] },
  XLA26: { nama: "ExtraMini", harga: 54000, a: ["25-27 GB", "27-29 GB", "32-34 GB", "42-44 GB"] },
  XLA32: { nama: "Mini", harga: 58000, a: ["31-32 GB", "33-34 GB", "38-39 GB", "48-49 GB"] },
  XLA39: { nama: "Big New", harga: 63000, a: ["38-40 GB", "40-42 GB", "45-47 GB", "55-57 GB"] },
  XLA48: { nama: "Big V2", harga: 68000, a: ["48 GB", "50 GB", "55 GB", "65 GB"] },
  XLA55: { nama: "Mini Plus", harga: 73000, a: ["55 GB", "57 GB", "62 GB", "72 GB"] },
  XLA64: { nama: "Max", harga: 80000, a: ["63-65 GB", "65-67 GB", "70-72 GB", "80-82 GB"] },
  XLA65: { nama: "Jumbo", harga: 89000, a: ["65.5 GB", "70 GB", "83 GB", "123 GB"] },
  XLA77: { nama: "Ultra Max", harga: 88000, a: ["76-78 GB", "78-80 GB", "83-85 GB", "93-95 GB"] },
  XLA89: { nama: "Mega Big", harga: 94000, a: ["88-90 GB", "90-92 GB", "95-97 GB", "105-107 GB"] },
};

// Produk Stok Manual: diisi admin (tabel Supabase "produk_manual", hanya-baca lewat RLS). Gagal/tidak diatur = daftar kosong.
async function manual() {
  const u = process.env.SUPABASE_URL, k = process.env.SUPABASE_ANON_KEY;
  if (!u || !k) return [];
  try {
    let r = await fetch(u.replace(/\/$/, '') + '/rest/v1/produk_manual?select=id,nama,harga,harga_buyer,ket,ready,urutan,area&order=urutan.asc,nama.asc', { headers: k.startsWith('sb_') ? { apikey: k } : { apikey: k, Authorization: 'Bearer ' + k } });
    if (!r.ok) r = await fetch(u.replace(/\/$/, '') + '/rest/v1/produk_manual?select=id,nama,harga,ket,ready,urutan,area&order=urutan.asc,nama.asc', { headers: k.startsWith('sb_') ? { apikey: k } : { apikey: k, Authorization: 'Bearer ' + k } });
    if (!r.ok) return [];
    const a = await r.json();
    return Array.isArray(a) ? a.map(x => ({
      kode: 'M' + String(x.id).replace(/-/g, '').slice(0, 8),
      nama: String(x.nama || '').slice(0, 60),
      harga: (x.harga_buyer != null ? x.harga_buyer : x.harga) == null ? null : Math.max(0, parseInt(x.harga_buyer != null ? x.harga_buyer : x.harga, 10) || 0),
      ket: x.ket ? String(x.ket).slice(0, 200) : '',
      ready: x.ready === true,
      a: Array.isArray(x.area) ? x.area.slice(0, 4).map(v => String(v).slice(0, 40)) : [],
    })).filter(x => x.nama) : [];
  } catch (e) { return []; }
}

// Harga Stok Web: diatur admin (tabel "harga_web"). Tidak ada/gagal = pakai harga bawaan di atas.
async function hargaWeb() {
  const u = process.env.SUPABASE_URL, k = process.env.SUPABASE_ANON_KEY;
  if (!u || !k) return {};
  try {
    let r = await fetch(u.replace(/\/$/, '') + '/rest/v1/harga_web?select=kode,harga,harga_buyer', { headers: k.startsWith('sb_') ? { apikey: k } : { apikey: k, Authorization: 'Bearer ' + k } });
    if (!r.ok) r = await fetch(u.replace(/\/$/, '') + '/rest/v1/harga_web?select=kode,harga', { headers: k.startsWith('sb_') ? { apikey: k } : { apikey: k, Authorization: 'Bearer ' + k } });
    if (!r.ok) return {};
    const a = await r.json(), o = {};
    (Array.isArray(a) ? a : []).forEach(x => { const h = x.harga_buyer != null ? x.harga_buyer : x.harga; if (h != null) o[x.kode] = Math.max(0, parseInt(h, 10) || 0); });
    return o;
  } catch (e) { return {}; }
}

async function supplier() {
  try {
    const r = await fetch(KHFY + '/api_v3/cek_stock_akrab');
    const j = await r.json();
    return j.ok && Array.isArray(j.data) ? j.data : null;
  } catch (e) { return null; }
}

module.exports = async (req, res) => {
  try {
    const [sup, man, hw] = await Promise.all([supplier(), manual(), hargaWeb()]);
    if (!sup && !man.length) throw new Error('gagal');
    // Stok Web: dari supplier (KHFY), tidak diubah
    const data = (sup || [])
      .map(x => ({
        kode: x.type,
        nama: PRODUK[x.type] ? PRODUK[x.type].nama : String(x.nama).trim(),
        harga: hw[x.type] != null ? hw[x.type] : (PRODUK[x.type] ? PRODUK[x.type].harga : null),
        a: PRODUK[x.type] ? PRODUK[x.type].a : [],
        srv: 'xla',
        slot: x.sisa_slot || 0,
      }))
      .sort((p, q) => ((q.slot > 0) - (p.slot > 0)) || ((p.harga == null ? 1e9 : p.harga) - (q.harga == null ? 1e9 : q.harga))); // ready dulu, lalu termurah
    // Stok Manual: terpisah, urutan sesuai admin, yang ready di atas
    const manualList = man.map((x, i) => ({ x, i })).sort((p, q) => (q.x.ready - p.x.ready) || (p.i - q.i)).map(o => o.x);
    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate');
    res.status(200).json({ updated: new Date().toISOString(), data, manual: manualList });
  } catch (e) {
    res.status(502).json({ error: 'Gagal mengambil stok' });
  }
};
