// Tells the app which Phase 2 features are switched on (never reveals the keys).
export default function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  res.status(200).json({
    claude: !!process.env.ANTHROPIC_API_KEY,
    maps: !!process.env.GOOGLE_MAPS_KEY,
    passcode: !!process.env.APP_PASSCODE,
  });
}
