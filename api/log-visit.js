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
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { type, latitude, longitude, accuracy } = body;

    // Coarse, IP-based location (works even if the person never clicks Share Location).
    // Vercel automatically attaches these geo headers at the edge.
    const forwardedFor = req.headers['x-forwarded-for'] || '';
    const ip = forwardedFor.split(',')[0].trim() || req.socket?.remoteAddress || null;
    const country = req.headers['x-vercel-ip-country'] || null;
    const region = req.headers['x-vercel-ip-country-region'] || null;
    const city = req.headers['x-vercel-ip-city']
      ? decodeURIComponent(req.headers['x-vercel-ip-city'])
      : null;
    const approxLatitude = req.headers['x-vercel-ip-latitude'] || null;
    const approxLongitude = req.headers['x-vercel-ip-longitude'] || null;

    const client = await getClient();
    const db = client.db(process.env.MONGODB_DB || 'congrats_site');
    const visits = db.collection('visits');

    const doc = {
      type: type || 'pageview', // 'pageview' | 'location_shared' | 'location_denied'
      createdAt: new Date(),
      ip,
      userAgent: req.headers['user-agent'] || null,
      approxLocation: {
        country,
        region,
        city,
        latitude: approxLatitude,
        longitude: approxLongitude,
      },
      // Only populated when the visitor explicitly tapped "Share Location" and allowed it
      exactLocation:
        latitude != null && longitude != null
          ? { latitude, longitude, accuracy: accuracy ?? null }
          : null,
    };

    await visits.insertOne(doc);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('log-visit error:', err);
    res.status(500).json({ error: 'Failed to log visit' });
  }
};
