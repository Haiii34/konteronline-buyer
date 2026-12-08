// Sementara, untuk melihat format list_product. Butuh env KHFY_API_KEY. Hapus file ini setelah dipakai.
module.exports = async (req, res) => {
  if (!process.env.KHFY_API_KEY) return res.status(400).json({ error: 'KHFY_API_KEY belum diisi' });
  try {
    const r = await fetch('https://panel.khfy-store.com/api_v2/list_product?api_key=' + encodeURIComponent(process.env.KHFY_API_KEY));
    res.setHeader('Content-Type', 'application/json');
    res.status(200).send(await r.text());
  } catch (e) {
    res.status(502).json({ error: 'Gagal' });
  }
};
