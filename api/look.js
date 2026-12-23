// The look the admin published, for every visitor. Public, small and cached at the edge.
const { open, limited } = require('./_http.js');
const { configured, select } = require('./_sb.js');

module.exports = async function handler(req, res) {
  if (!open(req, res, 'GET') || limited(req, res, 'look', 60)) return;
  try {
    const [row] = configured() ? await select('site_look', 'id,look', 'order=id.desc&limit=1') : [];
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=120');
    return res.status(200).json(row ? { id: row.id, look: row.look } : { id: 0, look: {} });
  } catch (e) {
    console.error('[look]', String(e.message).slice(0, 160));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'Could not read the site look.' });
  }
};
