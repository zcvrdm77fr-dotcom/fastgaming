import { join } from 'node:path';
import { makeServer } from './kortteli/server.js';

const prefix = '/harbor-and-deed';
const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR;
const harborDbPath = process.env.HARBOR_DB_PATH || (volume && join(volume, 'harbor-and-deed', 'rooms.sqlite'));
if (harborDbPath) process.env.DB_PATH = harborDbPath;
process.env.HARBOR_PAGES_ORIGIN ??= 'https://zcvrdm77fr-dotcom.github.io';
const { handleHarborRequest, shutdownHarbor } = await import('./harbor-and-deed/server/index.js');

const server = makeServer();
const [handleKortteliRequest] = server.listeners('request');
server.off('request', handleKortteliRequest);
server.on('request', (req, res) => {
  if (req.url.split('?')[0] === prefix) {
    res.writeHead(308, { Location: prefix + '/' });
    return res.end();
  }
  if (req.url.startsWith(prefix + '/')) {
    req.url = req.url.slice(prefix.length);
    return handleHarborRequest(req, res);
  }
  return handleKortteliRequest(req, res);
});

const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT ?? 3000);
process.once('SIGINT', () => shutdownHarbor(server));
process.once('SIGTERM', () => shutdownHarbor(server));
server.listen(port, host, () => {
  console.log(`Fastgaming listening on http://${host}:${server.address().port}`);
});
