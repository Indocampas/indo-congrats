const { MongoClient } = require('mongodb');

let cachedClient = null;

async function getClient() {
  if (cachedClient) return cachedClient;
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  cachedClient = client;
  return client;
}

module.exports = async (req, res) => {
  const password = req.headers['x-dashboard-password'] || req.query.password;

  if (!process.env.DASHBOARD_PASSWORD || password !== process.env.DASHBOARD_PASSWORD) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const client = await getClient();
    const db = client.db(process.env.MONGODB_DB || 'congrats_site');
    const visits = db.collection('visits');

    const data = await visits.find({}).sort({ createdAt: -1 }).limit(500).toArray();
    res.status(200).json({ ok: true, visits: data });
  } catch (err) {
    console.error('visits error:', err);
    res.status(500).json({ error: 'Failed to fetch visits' });
  }
};
