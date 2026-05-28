const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 30 * 1024 * 1024;

const ALLOWED_KEYS = new Set([
  'ldssirg_v2_users',
  'ldssirg_v2_posts',
  'ldssirg_v2_notifs',
  'ldssirg_v2_dms',
  'ldssirg_v2_content',
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

function ensureDataDir(){
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readDb(){
  ensureDataDir();
  try{
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) || {};
  }catch(e){
    return {};
  }
}

function writeDb(db){
  ensureDataDir();
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function sendJson(res, status, payload){
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req){
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if(Buffer.byteLength(body) > MAX_BODY){
        reject(new Error('body_too_large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function keyFromApiPath(urlPath){
  const prefix = '/api/store/';
  if(!urlPath.startsWith(prefix)) return null;
  try{
    return decodeURIComponent(urlPath.slice(prefix.length));
  }catch(e){
    return '';
  }
}

async function handleApi(req, res, url){
  if(url.pathname === '/api/health'){
    sendJson(res, 200, { ok: true });
    return true;
  }

  const key = keyFromApiPath(url.pathname);
  if(key == null) return false;
  if(!ALLOWED_KEYS.has(key)){
    sendJson(res, 403, { ok: false, msg: 'Forbidden key' });
    return true;
  }

  const db = readDb();

  if(req.method === 'GET'){
    const exists = Object.prototype.hasOwnProperty.call(db, key);
    sendJson(res, 200, { ok: true, exists, value: exists ? db[key] : null });
    return true;
  }

  if(req.method === 'PUT'){
    try{
      const raw = await readBody(req);
      const parsed = raw ? JSON.parse(raw) : {};
      db[key] = parsed.value;
      writeDb(db);
      sendJson(res, 200, { ok: true });
    }catch(e){
      sendJson(res, e.message === 'body_too_large' ? 413 : 400, { ok: false, msg: 'Bad JSON' });
    }
    return true;
  }

  if(req.method === 'DELETE'){
    delete db[key];
    writeDb(db);
    sendJson(res, 200, { ok: true });
    return true;
  }

  sendJson(res, 405, { ok: false, msg: 'Method not allowed' });
  return true;
}

function serveStatic(req, res, url){
  let pathname = decodeURIComponent(url.pathname);
  if(pathname === '/') pathname = '/index.html';
  if(pathname.startsWith('/data/')){
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const filePath = path.normalize(path.join(ROOT, pathname));
  if(!filePath.startsWith(ROOT)){
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if(err){
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300',
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if(await handleApi(req, res, url)) return;
  serveStatic(req, res, url);
});

server.listen(PORT, HOST, () => {
  console.log(`LDSSIRG server: http://localhost:${PORT}`);
  console.log(`Data file: ${DB_PATH}`);
});
