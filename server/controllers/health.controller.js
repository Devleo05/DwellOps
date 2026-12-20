export function getHealth(_req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'dwellops-api',
    timestamp: new Date().toISOString(),
  });
}
