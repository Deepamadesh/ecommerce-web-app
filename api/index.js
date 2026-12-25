const connectDB = require('../backend/config/db');
const app = require('../backend/server');

module.exports = async (req, res) => {
  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    console.error('Serverless DB init failed:', err.message);
    return res.status(500).json({ message: 'Database connection failed. Check MONGO_URI in Vercel environment variables.' });
  }
};
