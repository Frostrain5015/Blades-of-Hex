const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');
const os    = require('os');
const crypto = require('crypto');
const WebSocket = require('ws');
const { handlePcOnly } = require('./server/pcOnly.cjs');
const protocolReady = import('./protocol/messages.js');
const flagRulesReady = import('./rules/diplomacy.js');
const campRulesReady = import('./rules/camps.js');
const cultureRulesReady = import('./rules/cultures.js');
const privateFloatRulesReady=import('./rules/concealmentVisibility.js');
const { createPlayerProfileStore, normalizeProfile } = require('./server/playerProfileStore.js');
const { AI_DRIVER_ROLE, isValidAiDifficulty, aiSlotCount, humanCapacity, isRoomFull, firstFreeRole, takenRoles } = require('./server/roomAi.js');

const HTTP_PORT  = process.env.PORT || process.env.HTTP_PORT || 3000;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;
const AUTH_CONFIG_PATH = process.env.BOH_AUTH_CONFIG || path.join(__dirname, 'auth-config.json');
const ADMIN_CONFIG_PATH = process.env.BOH_ADMIN_CONFIG || path.join(__dirname, 'admin-config.json');

let AUTH_CFG = null;
try {
    AUTH_CFG = JSON.parse(fs.readFileSync(AUTH_CONFIG_PATH, 'utf-8'));
} catch {
    console.warn('[auth] OAuth configuration is unavailable; Frost ID login is disabled.');
}

let adminConfig = {};
try {
    adminConfig = JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, 'utf-8'));
} catch {
    console.warn('[admin] Admin configuration is unavailable; remote admin commands are disabled.');
}

const ADMIN_TOKEN = process.env.BOH_ADMIN_TOKEN || adminConfig.adminToken || null;
const SOURCE_PUBLIC_ROOT = path.resolve(__dirname);
const BUILD_PUBLIC_ROOT = path.join(SOURCE_PUBLIC_ROOT, 'dist');
// A git-only deployment does not refresh the ignored dist/ directory. Never
// infer that it is current from NODE_ENV alone: doing so can silently serve an
// older client after the server has already moved to a newer protocol. Built
// assets are opt-in until the deployment pipeline runs `npm ci && npm run build`.
const SERVE_BUILD_OUTPUT = process.env.BOH_SERVE_DIST === '1';
const playerProfileStore = createPlayerProfileStore({ databaseUrl: AUTH_CFG?.databaseUrl || '' });

function isAdminToken(token) {
    if (!ADMIN_TOKEN || typeof token !== 'string') return false;
    const expected = Buffer.from(ADMIN_TOKEN);
    const actual = Buffer.from(token);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

// ── Frost ID JWT verification ────────────────────────────
const JWT_SECRET = process.env.BOH_JWT_SECRET || AUTH_CFG?.jwtSecret || crypto.randomBytes(32).toString('base64url');
function base64urlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  return Buffer.from(str, 'base64');
}
function verifyJWT(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(parts[0] + '.' + parts[1]).digest();
    const actual = base64urlDecode(parts[2]);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
    const payload = JSON.parse(base64urlDecode(parts[1]).toString('utf-8'));
    if (payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch { return null; }
}

function sendApiJson(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(value));
}

function bearerPayload(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return verifyJWT(header.slice(7).trim());
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('payload_too_large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('invalid_json'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function handlePlayerProfileApi(req, res) {
  if (!playerProfileStore.configured) {
    sendApiJson(res, 503, { error: 'profile_database_unavailable' });
    return;
  }
  const payload = bearerPayload(req);
  const userId = typeof payload?.sub === 'string' ? payload.sub : '';
  if (!userId || userId.length > 36) {
    sendApiJson(res, 401, { error: 'invalid_token' });
    return;
  }

  try {
    if (req.method === 'GET') {
      sendApiJson(res, 200, await playerProfileStore.read(userId));
      return;
    }
    if (req.method === 'PUT') {
      const raw = await readJsonBody(req);
      const serialized = JSON.stringify(raw);
      if (Buffer.byteLength(serialized, 'utf8') > 64 * 1024) {
        sendApiJson(res, 413, { error: 'profile_too_large' });
        return;
      }
      sendApiJson(res, 200, await playerProfileStore.write(userId, normalizeProfile(raw)));
      return;
    }
    res.setHeader('Allow', 'GET, PUT');
    sendApiJson(res, 405, { error: 'method_not_allowed' });
  } catch (error) {
    console.error('[profile] Frost ID database operation failed:', error?.message || error);
    if (!res.headersSent) sendApiJson(res, error?.statusCode || 500, { error: 'profile_operation_failed' });
    else res.end();
  }
}
// ─────────────────────────────────────────────────────────

// 黑名单与用户追踪
let blacklist = new Set();
const clients = new Map();       // clientId → { ip, roomId, role, connectTime }
const adminIPs = new Set();      // 管理后台连接的 IP
try {
    if (adminConfig.blacklist) blacklist = new Set(adminConfig.blacklist);
} catch(e) { /* admin-config.json 不存在时忽略 */ }

function saveBlacklist() {
    try {
        const configPath = ADMIN_CONFIG_PATH;
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        config.blacklist = [...blacklist];
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
    } catch(e) { /* 写入失败静默忽略 */ }
}

// ====
//  静态文件服务
// ====
const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js':   'application/javascript; charset=utf-8',
    '.mjs':  'application/javascript; charset=utf-8',
    '.css':  'text/css; charset=utf-8',
    '.jpg':  'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.png':  'image/png',
    '.svg':  'image/svg+xml',
    '.ico':  'image/x-icon',
    '.mp3':  'audio/mpeg',
    '.wav':  'audio/wav',
    '.ogg':  'audio/ogg',
    '.oga':  'audio/ogg',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.map': 'application/json; charset=utf-8',
    // ESM JSON 模块（rules/maps/*.level.json 等以 import ... with { type: 'json' } 引入）
    '.json': 'application/json; charset=utf-8',
};
// 浏览器入口引用的根级背景图，以及被 ESM 状态模型导入的纯算法模块，都属于公开静态资源。
// 其余根级文件仍默认拒绝，避免把服务器代码和本地配置暴露出去。
const STATIC_ROOT_FILES = new Set(['/index.html', '/iris-blood.html', '/favicon.ico', '/bg.jpg']);
const STATIC_DIRECTORIES = ['/assets/', '/vendor/', '/js/', '/css/', '/img/', '/sounds/', '/locales/', '/commander/', '/rules/', '/engine/', '/protocol/', '/core/', '/ai/', '/campaign/'];

function resolvePublicFile(urlPath) {
    if (urlPath === '/vendor/pixi.mjs') {
        return {
            filePath: path.join(SOURCE_PUBLIC_ROOT, 'node_modules', 'pixi.js', 'dist', 'pixi.mjs'),
            built: false
        };
    }
    const relative = `.${urlPath.startsWith('/') ? urlPath : `/${urlPath}`}`;
    const roots = SERVE_BUILD_OUTPUT
        ? [BUILD_PUBLIC_ROOT, SOURCE_PUBLIC_ROOT]
        : [SOURCE_PUBLIC_ROOT];
    for (const root of roots) {
        const candidate = path.resolve(root, relative);
        if (candidate !== root && !candidate.startsWith(root + path.sep)) continue;
        try {
            if (fs.statSync(candidate).isFile()) return { filePath: candidate, built: root === BUILD_PUBLIC_ROOT };
        } catch {}
    }
    return { filePath: path.resolve(SOURCE_PUBLIC_ROOT, relative), built: false };
}

// ── Frost ID OAuth config ──────────────────────────────
const verifierStore = new Map();
setInterval(() => { const now = Date.now(); for (const [k,v] of verifierStore) if (v.expiresAt < now) verifierStore.delete(k); }, 60000);

function b64url(buf) { return buf.toString('base64url'); }
function sigJWT(payload) {
  const h = b64url(Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})));
  const p = b64url(Buffer.from(JSON.stringify({...payload,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+604800})));
  const s = b64url(crypto.createHmac('sha256',JWT_SECRET).update(h+'.'+p).digest());
  return h+'.'+p+'.'+s;
}
function genV() { return b64url(crypto.randomBytes(32)); }
function genC(v) { return b64url(crypto.createHash('sha256').update(v).digest()); }

function htmlForCB(destination, jwt, username) {
  const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const store = jwt
    ? `localStorage.setItem('blades_token', ${safeJson(jwt)});localStorage.setItem('blades_user', JSON.stringify({username:${safeJson(username)}}));`
    : '';
  return `<!doctype html><meta charset="utf-8"><script>${store}if(window.opener){window.opener.postMessage({type:'boh-auth-complete'},location.origin);window.opener.location.reload();window.close()}else{location.replace(${safeJson(destination)})}</script>`;
}

function staticHandler(req, res) {
    const rawQuery = req.url.split('?')[1] || '';
    const query = new URLSearchParams(rawQuery);
    let urlPath = req.url.split('?')[0];
    try { urlPath = decodeURIComponent(urlPath); } catch (_) {}
    if (handlePcOnly(req, res, urlPath)) return;
    if (urlPath === '/api/player-profile') {
      handlePlayerProfileApi(req, res);
      return;
    }
    // The atlas is a separate document. Only an explicit stage loads the
    // battle engine; never treat a supplied stage name as a filesystem path.
    if (['/iris-blood/','/irisblood','/irisblood/'].includes(urlPath)) {
        res.writeHead(308, { Location: '/iris-blood' + (rawQuery ? '?' + query.toString() : '') });
        res.end();
        return;
    }
    if (urlPath === '/iris-blood') urlPath = query.has('stage') ? '/index.html' : '/iris-blood.html';
    // Map the root (and any directory path) to its index file. Must run AFTER
    // stripping the query string, otherwise "/?token=..." stays as "/" and
    // path.join() resolves to the project directory → fs read → EISDIR crash.
    if (urlPath === '/' || urlPath.endsWith('/')) urlPath += 'index.html';

    // ── OAuth routes ────────────────────────────────────
    if (urlPath === '/auth/login') {
      if (!AUTH_CFG) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Frost ID login is not configured'); return; }
      const verifier = genV();
      const state = genV();
      verifierStore.set(state, { verifier, expiresAt: Date.now() + 10 * 60 * 1000 });
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: AUTH_CFG.clientId,
        redirect_uri: AUTH_CFG.redirectUrl,
        code_challenge: genC(verifier),
        code_challenge_method: 'S256',
        state,
        scope: 'openid profile email'
      });
      res.writeHead(302, { Location: `${AUTH_CFG.authorizeUrl}?${params}` }); res.end();
      return;
    }
    if (urlPath === '/auth/callback') {
      const code = query.get('code'); const state = query.get('state'); const err = query.get('error');
      if (!AUTH_CFG) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Frost ID login is not configured'); return; }
      if (err) { res.end(htmlForCB('/?auth_error='+encodeURIComponent(err))); return; }
      const pending = state ? verifierStore.get(state) : null;
      if (state) verifierStore.delete(state);
      const verifier = pending?.verifier;
      if (!code || !verifier) { res.end(htmlForCB('/?auth_error=invalid_state')); return; }
      fetch(AUTH_CFG.tokenUrl,{method:'POST',
        headers:{'Content-Type':'application/x-www-form-urlencoded'},
        body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:AUTH_CFG.redirectUrl,
          client_id:AUTH_CFG.clientId,client_secret:AUTH_CFG.clientSecret,code_verifier:verifier})
      }).then(r=>r.ok?r.json():Promise.reject('token'))
      .then(d=>d.access_token?fetch(AUTH_CFG.userinfoUrl||'http://127.0.0.1:4000/oauth/userinfo',{headers:{Authorization:'Bearer '+d.access_token}}):Promise.reject('no_token'))
      .then(ur=>ur.ok?ur.json():Promise.reject('userinfo'))
      .then(u=>{
        const jwt=sigJWT({sub:u.sub,email:u.email,preferred_username:u.username||u.email?.split('@')[0]||'User'});
        const uname=u.username||u.email?.split('@')[0]||'User';
        res.end(htmlForCB('/', jwt, uname));
      })
      .catch(e=>res.end(htmlForCB('/?auth_error='+(typeof e==='string'?e:e.message))));
      return;
    }

    if (urlPath === '/discover') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        res.end(JSON.stringify({ server: 'BladesOfHex', httpPort: HTTP_PORT, httpsPort: HTTPS_PORT }));
        return;
    }

    if (!STATIC_ROOT_FILES.has(urlPath) && !STATIC_DIRECTORIES.some((prefix) => urlPath.startsWith(prefix))) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
    }

    const { filePath, built } = resolvePublicFile(urlPath);
    if (filePath !== SOURCE_PUBLIC_ROOT && !filePath.startsWith(SOURCE_PUBLIC_ROOT + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 Forbidden');
        return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext];
    if (!contentType) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
    }

    fs.stat(filePath, (err, stats) => {
        if (err || stats.isDirectory()) {
            // Missing file, or a directory path that has no index → 404.
            // Reading a directory as a stream would throw EISDIR and crash.
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('404 Not Found');
            return;
        }
        const fileSize = stats.size;
        const range = req.headers.range;

        // Guard: any read error (EISDIR, EACCES, mid-stream failure) must not
        // bubble up as an uncaught exception that takes the whole server down.
        const onStreamError = () => {
            if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end();
        };

        if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
            let start;
            let end;
            if (match && match[1]) {
                start = Number(match[1]);
                end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
            } else if (match && match[2]) {
                const suffixLength = Number(match[2]);
                start = Math.max(0, fileSize - suffixLength);
                end = fileSize - 1;
            }
            if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)
                || start < 0 || end < start || start >= fileSize) {
                res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
                res.end();
                return;
            }
            const chunkSize = end - start + 1;

            const stream = fs.createReadStream(filePath, { start, end });
            stream.on('error', onStreamError);
            res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize,
                'Content-Type': contentType,
                'Cache-Control': 'no-cache'
            });
            stream.pipe(res);
        } else {
            res.writeHead(200, {
                'Content-Type': contentType,
                'Content-Length': fileSize,
                'Cache-Control': built && urlPath.startsWith('/assets/')
                    ? 'public, max-age=31536000, immutable'
                    : 'no-store'
            });
            fs.createReadStream(filePath).on('error', onStreamError).pipe(res);
        }
    });
}

// ====
//  房间系统
// ====
const rooms = new Map(); // roomId → { id, players: Map<ws, {ready, role}>, gameStarted }

// 房间号池：1-9，取最小可用
// 选旗、选将与五秒准备展示期间，浏览器切后台也应有充足的断线恢复窗口。
const ZOMBIE_TIMEOUT = 10 * 60 * 1000; // 10 分钟

const availableIds = new Set(['1','2','3','4','5','6','7','8','9']);

function acquireRoomId() {
    if (availableIds.size === 0) return null;
    // 取最小数字
    const sorted = [...availableIds].sort((a, b) => Number(a) - Number(b));
    const id = sorted[0];
    availableIds.delete(id);
    return id;
}

function releaseRoomId(id) {
    availableIds.add(id);
}

function roomList() {
    const list = [];
    for (const [id, room] of rooms) {
        // 未开始的对局，或对局中有玩家断线（可重连）
        if (!room.gameStarted || room._disconnectedRole || (room._disconnectedRoles && Object.keys(room._disconnectedRoles).length > 0)) {
            list.push({ roomId: id, playerCount: room.players.size, maxPlayers: room.maxPlayers || 2, aiCount: room.aiSlots ? room.aiSlots.size : 0, skirmishFog: room.skirmishFog || false, doubleCommanderMode: room.doubleCommanderMode || false, factionRuleMode: room.factionRuleMode || 'none', standardMapId: room.standardMapId || 'crown-ring' });
        }
    }
    return list;
}

function sendJson(ws, obj) {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(obj));
    }
}

function broadcastRoom(room, obj, exclude = null) {
    for (const ws of room.players.keys()) {
        if (ws !== exclude) sendJson(ws, obj);
    }
}

// 房间席位快照(真人 + AI 占位)广播:等待室槽位列表以此渲染
function broadcastRoomUpdate(room) {
    const players = [...room.players.values()].map(info => ({ role: info.role, kind: 'human' }));
    for (const [role, info] of (room.aiSlots || new Map())) {
        players.push({ role, kind: 'ai', difficultyId: info.difficultyId });
    }
    players.sort((a, b) => a.role.localeCompare(b.role));
    broadcastRoom(room, { type: 'roomUpdate', maxPlayers: room.maxPlayers || 2, players });
}

function createRoomAuthority() {
    return {
        revision: 0,
        state: null,
        matchSeed: crypto.randomBytes(4).readUInt32LE(0)
    };
}

const PLAYER_FACTION_COLORS = new Set(['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple']);
const DEFAULT_ROLE_COLORS = { player1: 'red', player2: 'blue', player3: 'green' };
const STANDARD_FLAG_EMOJIS = new Set(['⚜️', '🦅', '🦁', '🐺', '🐉', '⚔️', '🛡️', '👑', '☀️', '🌙', '🔥', '🌿', '⚓', '🔆', '⚖️']);
const DEFAULT_ROLE_FLAG_EMOJIS = { player1: '⚜️', player2: '🛡️', player3: '🦅' };
const STANDARD_MAP_IDS = new Set(['crown-ring', 'uncharted-passage']);

function rollNetworkTurnOrder(roles) {
    const histories = Object.fromEntries(roles.map(role => [role, []]));
    let groups = [roles];
    for (let round = 0; round < 12 && groups.some(group => group.length > 1); round++) {
        const next = [];
        for (const group of groups) {
            if (group.length <= 1) { next.push(group); continue; }
            const byRoll = new Map();
            for (const role of group) {
                const roll = crypto.randomInt(1, 7);
                histories[role].push(roll);
                if (!byRoll.has(roll)) byRoll.set(roll, []);
                byRoll.get(roll).push(role);
            }
            for (const roll of [...byRoll.keys()].sort((a, b) => b - a)) next.push(byRoll.get(roll));
        }
        groups = next;
    }
    for (const group of groups) {
        for (let i = group.length - 1; i > 0; i--) {
            const j = crypto.randomInt(0, i + 1);
            [group[i], group[j]] = [group[j], group[i]];
        }
    }
    return { turnOrder: [...groups.flat(), 'neutral'], turnOrderRolls: histories };
}

function assignNetworkCulturePresets(room, roles, { drawAvailableFlagPreset, isFlagPreset, getFlagPresetColor }, { includeAi = false } = {}) {
    const usedPresets = new Set();
    const assignedPresets = {};
    const humans = roles.filter(role => !room.aiSlots?.has(role));
    const candidates = includeAi ? [...humans, ...roles.filter(role => room.aiSlots?.has(role))] : humans;
    for (const role of humans) {
        const picked = room.factionPresets?.[role];
        if (isFlagPreset(picked) && !usedPresets.has(picked)) {
            assignedPresets[role] = picked;
            usedPresets.add(picked);
        }
    }
    for (const role of candidates) {
        if (assignedPresets[role]) continue;
        const chosen = drawAvailableFlagPreset(usedPresets, crypto.randomInt);
        assignedPresets[role] = chosen;
        usedPresets.add(chosen);
    }
    room.factionPresets = Object.fromEntries(roles.map(role => [role, assignedPresets[role] || null]));
    room.factionColors = Object.fromEntries(roles.map(role => [role, getFlagPresetColor(assignedPresets[role]) || DEFAULT_ROLE_COLORS[role]]));
}

function lockNetworkCultureSelection(room, role, msg, flagRules) {
    const confirmed = room.confirmedCultureRoles;
    if (!confirmed || !room.aiSlots?.size || room.authority?.state || msg.commanderPhase !== 'selection'
        || confirmed.has(role)) return;
    const camp = room.roleAssignments?.[role];
    if (!camp) return;
    const field = camp.replace('player', 'commanderP');
    if (!msg[field] || msg[`${field}Confirmed`] !== true) return;
    if (room.doubleCommanderMode && (!msg[`${field}Secondary`] || msg[`${field}SecondaryConfirmed`] !== true)) return;
    confirmed.add(role);

    const roles = Object.keys(room.roleAssignments);
    if (!roles.every(seat => room.aiSlots.has(seat) || confirmed.has(seat))) return;
    assignNetworkCulturePresets(room, roles, flagRules, { includeAi: true });
    broadcastRoom(room, {
        type: 'factionColors',
        factionColors: room.factionColors,
        factionEmojis: room.factionEmojis,
        factionPresets: room.factionPresets,
        factionNames: room.factionNames
    });
}

async function createNetworkMatchSetup(room, assignAiFactionColors) {
    const roles = takenRoles(room).sort();
    const flagRules = await flagRulesReady;
    const { FACTION_RULE_MODES, normalizeFactionRuleMode } = await cultureRulesReady;
    const ruleMode = normalizeFactionRuleMode(room.factionRuleMode);
    room.factionRuleMode = ruleMode;
    // 出生阵营席位随机分配：与回合顺序同刻洗牌，role → campKey 不再恒等，
    // 玩家不再按加入顺序固定出生在地图同一位置（地图出生点绑定 campKey）。
    const campKeys = [...roles];
    for (let i = campKeys.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [campKeys[i], campKeys[j]] = [campKeys[j], campKeys[i]];
    }
    room.roleAssignments = Object.fromEntries(roles.map((role, index) => [role, campKeys[index]]));
    const rolled = rollNetworkTurnOrder(roles);
    // 客户端与快照一律使用阵营键：回合顺序与掷骰记录投影到 camp 空间。
    room.turnOrder = rolled.turnOrder.map(key => key === 'neutral' ? key : room.roleAssignments[key]);
    room.turnOrderRolls = Object.fromEntries(Object.entries(rolled.turnOrderRolls)
        .map(([role, rolls]) => [room.roleAssignments[role], rolls]));
    // 阵营外观与名称按 role 保存：factionColor 消息按 role 写入，
    // 快照校验经 roleAssignments 翻译到 camp；下发给客户端时投影为 camp 键。
    room.factionEmojis = Object.fromEntries(roles.map(role => [
        role,
        STANDARD_FLAG_EMOJIS.has(room.factionEmojis?.[role]) ? room.factionEmojis[role] : DEFAULT_ROLE_FLAG_EMOJIS[role]
    ]));
    if (ruleMode === FACTION_RULE_MODES.CULTURE) {
        room.confirmedCultureRoles = new Set();
        assignNetworkCulturePresets(room, roles, flagRules);
        room.factionNames = Object.fromEntries(roles.map(role => [role, '']));
    } else if (ruleMode === FACTION_RULE_MODES.SYNERGY) {
        const usedColors = new Set();
        const nextColors = {};
        for (const role of roles) {
            if (room.aiSlots?.has(role)) continue;
            const picked = room.factionColors?.[role];
            const valid = PLAYER_FACTION_COLORS.has(picked) && !usedColors.has(picked)
                ? picked
                : [...PLAYER_FACTION_COLORS].find(color => !usedColors.has(color)) || DEFAULT_ROLE_COLORS[role];
            nextColors[role] = valid;
            usedColors.add(valid);
        }
        room.factionColors = assignAiFactionColors(nextColors, [...(room.aiSlots?.keys() || [])].sort());
        room.factionPresets = Object.fromEntries(roles.map(role => [role, null]));
        room.factionNames = Object.fromEntries(roles.map(role => [
            role,
            room.aiSlots?.has(role) ? '' : room.factionNames?.[role] || ''
        ]));
    } else {
        room.factionColors = Object.fromEntries(roles.map(role => [role, room.factionColors?.[role] || DEFAULT_ROLE_COLORS[role]]));
        room.factionColors = assignAiFactionColors(room.factionColors, [...(room.aiSlots?.keys() || [])].sort());
        room.factionPresets = Object.fromEntries(roles.map(role => [
            role, room.aiSlots?.has(role) ? null : room.factionPresets?.[role] || null
        ]));
        room.factionNames = Object.fromEntries(roles.map(role => [
            role,
            room.aiSlots?.has(role) ? '' : room.factionNames?.[role] || ''
        ]));
    }
    const campPresets = Object.fromEntries(roles.map(role => [room.roleAssignments[role], room.factionPresets[role]]));
    const campColors = Object.fromEntries(roles.map(role => [room.roleAssignments[role], room.factionColors[role]]));
    const campEmojis = Object.fromEntries(roles.map(role => [room.roleAssignments[role], room.factionEmojis[role]]));
    const campNames = Object.fromEntries(roles.map(role => [room.roleAssignments[role], room.factionNames[role]]));
    // AI 席位按阵营键存储：回合归属校验直接以 currentCampKey 命中
    room.aiSeats = Object.fromEntries([...(room.aiSlots || new Map())].map(([role, info]) => [room.roleAssignments[role], info.difficultyId]));
    return {
        turnOrder: room.turnOrder,
        turnOrderRolls: room.turnOrderRolls,
        standardMapId: room.standardMapId || 'crown-ring',
        factionRuleMode: ruleMode,
        roleAssignments: room.roleAssignments,
        factionColors: campColors,
        factionEmojis: campEmojis,
        factionPresets: campPresets,
        factionNames: campNames,
        aiSeats: room.aiSeats
    };
}

function snapshotMatchesRoomSetup(room, snapshot, getStandardFactionName) {
    if ((snapshot.factionRuleMode || 'none') !== (room.factionRuleMode || 'none')) return false;
    const assignments = room.roleAssignments || {};
    const snapshotAssignments = snapshot.roleAssignments || {};
    const assignmentKeys = Object.keys(assignments);
    if (Object.keys(snapshotAssignments).length !== assignmentKeys.length
        || assignmentKeys.some(role => snapshotAssignments[role] !== assignments[role])) return false;
    if (JSON.stringify(snapshot.turnOrder || []) !== JSON.stringify(room.turnOrder || [])) return false;
    for (const [role, colorId] of Object.entries(room.factionColors || {})) {
        const factionKey = assignments[role];
        const emoji = room.factionEmojis?.[role];
        const preset = room.factionPresets?.[role] || null;
        const customName = room.factionNames?.[role] || '';
        if ((room.factionRuleMode || 'none') === 'culture' && (!preset || customName)) return false;
        if ((room.factionRuleMode || 'none') === 'synergy' && preset) return false;
        if (!preset && !PLAYER_FACTION_COLORS.has(colorId)) return false;
        const faction = snapshot.factions?.[factionKey];
        if (!factionKey || faction?.colorId !== colorId
            || !STANDARD_FLAG_EMOJIS.has(emoji)
            || faction.flagEmoji !== emoji
            || (faction.customName ?? '') !== customName
            || (faction.customName !== undefined && faction.name !== getStandardFactionName(factionKey, customName, preset))
            || (faction.flagPreset ?? null) !== preset
            || (preset && faction.flagUrl !== preset)) return false;
    }
    return true;
}

function sendAuthoritativeSnapshot(ws, room, reason) {
    if (reason) sendJson(ws, { type: 'error', message: reason });
    if (!room?.authority?.state) return;
    sendJson(ws, {
        type: 'action',
        actionType: 'stateSync',
        state: room.authority.state,
        revision: room.authority.revision
    });
}

function startZombieTimer(room) {
    if (room._zombieTimer) return;
    room._zombieSince = Date.now();
    // 保留 gameStarted / _disconnectedRoles / _savedState 以便双方重连恢复
    room._zombieTimer = setTimeout(() => {
        if (room.players.size === 0) {
            delete room._savedState;
            delete room._disconnectedRoles;
            room._disconnectedRole = null;
            releaseRoomId(room.id);
            rooms.delete(room.id);
            console.log(`[房间 ${room.id}] 僵尸超时，已释放`);
        }
    }, ZOMBIE_TIMEOUT);
    console.log(`[房间 ${room.id}] 全员断开，${ZOMBIE_TIMEOUT / 60000} 分钟后释放（可重连恢复）`);
}

function clearZombieTimer(room) {
    if (room._zombieTimer) {
        clearTimeout(room._zombieTimer);
        room._zombieTimer = null;
    }
    room._zombieSince = null;
}

function reviveRoom(room, ws) {
    clearZombieTimer(room);
    room.gameStarted = false;
    for (const p of room.players.keys()) p._ready = false;
    console.log(`[房间 ${room.id}] 玩家重连，房间复活`);
}

function leaveCurrentRoom(ws) {
    const room = ws._room;
    if (!room) return;
    // 在删除 ws 前记录其 role（断线重连映射 + broadcast 用）
    const role = room.players.get(ws)?.role || null;
    if (role && room.gameStarted) {
        if (!room._disconnectedRoles) room._disconnectedRoles = {};
        room._disconnectedRoles[role] = ws._clientId || null;
    }
    room.players.delete(ws);
    ws._room = null;
    ws._ready = false;
    if (room.players.size === 0) {
        // 所有人都断开 → 进入僵尸状态，15 分钟后释放
        startZombieTimer(room);
    } else {
        clearZombieTimer(room);
        broadcastRoom(room, { type: 'opponentLeft', role });
        broadcastRoomUpdate(room);
        // 对局中不重置 gameStarted，保留重连可能
        if (!room.gameStarted) {
            for (const p of room.players.keys()) p._ready = false;
        }
    }
}

// ====
//  WebSocket 处理
// ====
async function handleMessage(ws, rawData) {
    const { assignAiFactionColors } = await campRulesReady;
    const protocol = await protocolReady;
    let msg;
    try { msg = JSON.parse(rawData); } catch { return; }

    // admin 消息标记（管理后台自身连接不计入用户列表）
    if (msg.type && msg.type.startsWith('admin') && isAdminToken(msg.token)) {
        ws._isAdmin = true;
        adminIPs.add(ws._ip);
    } else if (msg.type && !msg.type.startsWith('admin')) {
        // 非 admin 消息 → 真实玩家，从 adminIPs 移除
        adminIPs.delete(ws._ip);
    }

    switch (msg.type) {

        case 'hello': {
            if (msg.clientId) {
                ws._clientId = msg.clientId;
                clients.set(msg.clientId, { ip: ws._ip, roomId: null, role: null, connectTime: Date.now() });
            }
            break;
        }

        case 'createRoom': {
            leaveCurrentRoom(ws);
            const roomId = acquireRoomId();
            if (!roomId) {
                sendJson(ws, { type: 'error', message: '服务器房间已满（最多 9 个），请稍后再试' });
                break;
            }
            const maxPlayers = msg.maxPlayers || 2; // 默认双人，可选3人
            const skirmishFog = msg.skirmishFog || false;
            const doubleCommanderMode = msg.doubleCommanderMode || false;
            const { normalizeFactionRuleMode } = await cultureRulesReady;
            const factionRuleMode = normalizeFactionRuleMode(msg.factionRuleMode);
            const standardMapId = STANDARD_MAP_IDS.has(msg.standardMapId) ? msg.standardMapId : 'crown-ring';
            const room = {
                id: roomId,
                players: new Map(),
                gameStarted: false,
                maxPlayers,
                skirmishFog,
                doubleCommanderMode,
                factionRuleMode,
                standardMapId,
                aiSlots: new Map(),
                authority: createRoomAuthority()
            };
            room.players.set(ws, { role: 'player1' });
            rooms.set(roomId, room);
            ws._room = room;
            ws._ready = false;
            if (ws._clientId && clients.has(ws._clientId)) clients.get(ws._clientId).roomId = roomId;
            sendJson(ws, { type: 'roomCreated', roomId, role: 'player1', maxPlayers, playerCount: 1, factionRuleMode });
            broadcastRoomUpdate(room);
            console.log(`[房间 ${roomId}] 已创建 (player1, ${maxPlayers}P)`);
            break;
        }

        case 'joinRoom': {
            const roomId = msg.roomId;
            if (!roomId || !rooms.has(roomId)) {
                sendJson(ws, { type: 'error', message: '房间不存在' });
                break;
            }
            const room = rooms.get(roomId);

            // 对局中重连（支持新旧两种断线记录格式）
            const hasDisconnected = room._disconnectedRole ||
                (room._disconnectedRoles && Object.keys(room._disconnectedRoles).length > 0);
            console.log(`[重连] 房间${roomId} joinRoom，gameStarted=${room.gameStarted}，hasDisconnected=${hasDisconnected}，_disconnectedRoles=` + JSON.stringify(room._disconnectedRoles));
            if (room.gameStarted && hasDisconnected) {
                console.log(`[重连] 对局重连流程，当前在线=${room.players.size}，maxPlayers=${room.maxPlayers}`);
                leaveCurrentRoom(ws);

                // 清理同一 clientId 的残留旧连接：闪断重连时服务器可能尚未感知旧 socket
                // 关闭，旧连接仍占用角色会导致重连方匹配到他人角色（阵营错乱）或被误判房间已满
                const cid = ws._clientId;
                if (cid) {
                    for (const [pws, pdata] of [...room.players]) {
                        if (pws !== ws && pws._clientId === cid) {
                            room.players.delete(pws);
                            pws._room = null;
                            if (!room._disconnectedRoles) room._disconnectedRoles = {};
                            room._disconnectedRoles[pdata.role] = cid;
                            try { pws.close(); } catch (e) { /* ignore */ }
                            console.log(`[重连] 清理同clientId残留连接，释放角色=${pdata.role}`);
                        }
                    }
                }

                if (room.players.size >= humanCapacity(room)) {
                    console.log(`[重连] 房间已满，拒绝重连`);
                    sendJson(ws, { type: 'error', message: '房间已满' });
                    break;
                }
                if (room.players.size === 0) clearZombieTimer(room);

                // 按 clientId 找回断线前的角色（跳过仍在线的角色，避免顶掉正常玩家）
                console.log(`[重连] 客户端ID=${cid}，_disconnectedRoles=` + JSON.stringify(room._disconnectedRoles));
                const onlineRoles = new Set([...room.players.values()].map(p => p.role));
                let role = null;
                if (cid && room._disconnectedRoles) {
                    for (const [r, id] of Object.entries(room._disconnectedRoles)) {
                        if (id === cid && !onlineRoles.has(r)) { role = r; delete room._disconnectedRoles[r]; break; }
                    }
                    if (Object.keys(room._disconnectedRoles).length === 0) delete room._disconnectedRoles;
                }
                // 兼容旧格式
                if (!role && room._disconnectedRole && !onlineRoles.has(room._disconnectedRole)) {
                    role = room._disconnectedRole;
                    room._disconnectedRole = null;
                }
                if (!role) {
                    console.log(`[重连] 无法确定角色，断开`);
                    sendJson(ws, { type: 'error', message: '无法确定你的角色，请重新创建房间' });
                    break;
                }
                console.log(`[重连] 确定角色=${role}`);

                room.players.set(ws, { role });
                ws._room = room;
                ws._ready = false;
                if (ws._clientId && clients.has(ws._clientId)) clients.get(ws._clientId).roomId = roomId;
                sendJson(ws, { type: 'reconnected', roomId, role, aiSeats: room.aiSeats || {}, factionRuleMode: room.factionRuleMode || 'none' });
                console.log(`[重连] 已发送 reconnected 给重连方`);
                // 告知所有在线对手玩家重连了，传重连者的 role 以便恢复对应阵营头像
                const others = [...room.players.keys()].filter(p => p !== ws);
                if (others.length > 0) {
                    for (const p of others) {
                        sendJson(p, { type: 'opponentReconnected', role: role });
                    }
                    console.log(`[重连] 已发送 opponentReconnected 给 ${others.length} 个对手`);
                } else {
                    console.log(`[重连] 无对手在线`);
                }
                // 向重连方 + 所有在线对手同步暂存的对局状态
                console.log(`[重连] _savedState=` + (room._savedState ? '有' : '无'));
                if (room.authority?.state || room._savedState) {
                    const state = room.authority?.state || room._savedState;
                    const syncMsg = {
                        type: 'action',
                        actionType: 'stateSync',
                        state,
                        revision: room.authority?.revision || 0
                    };
                    sendJson(ws, syncMsg);
                    for (const p of others) sendJson(p, syncMsg);
                    console.log(`[房间 ${roomId}] 重连完成，已同步暂存状态`);
                } else {
                    console.log(`[房间 ${roomId}] 无暂存状态可同步！`);
                }
                console.log(`[房间 ${roomId}] 玩家重连为 ${role}，对局恢复`);
                break;
            }

            // 正常加入流程
            if (room.gameStarted && room.players.size >= humanCapacity(room)) {
                sendJson(ws, { type: 'error', message: '房间对局已开始' });
                break;
            }
            if (isRoomFull(room)) {
                sendJson(ws, { type: 'error', message: '房间已满' });
                break;
            }
            leaveCurrentRoom(ws);
            if (room.players.size === 0) reviveRoom(room, ws);
            const role = firstFreeRole(room.maxPlayers || 2, takenRoles(room));
            if (!role) {
                sendJson(ws, { type: 'error', message: '房间已满' });
                break;
            }
            room.players.set(ws, { role });
            ws._room = room;
            ws._ready = false;
            if (ws._clientId && clients.has(ws._clientId)) clients.get(ws._clientId).roomId = roomId;
            sendJson(ws, { type: 'roomJoined', roomId, role, maxPlayers: room.maxPlayers || 2, playerCount: room.players.size, factionRuleMode: room.factionRuleMode || 'none' });
            // 通知房间内所有其他玩家（有人加入）+ 通知新玩家已有对手
            for (const [playerWs, playerData] of room.players) {
                if (playerWs !== ws && playerWs.readyState === WebSocket.OPEN) {
                    sendJson(playerWs, { type: 'opponentJoined', role: playerData.role });
                    // 告知新加入者已有对手
                    sendJson(ws, { type: 'opponentJoined', role: playerData.role });
                }
            }
            broadcastRoomUpdate(room);
            const total = room.players.size;
            const maxP = room.maxPlayers || 2;
            console.log(`[房间 ${roomId}] 玩家加入 (${total}/${maxP})`);
            break;
        }

        case 'addAi': {
            const room = ws._room;
            if (!room || room.gameStarted) break;
            if ((room.maxPlayers || 2) !== 3) break; // AI 席位仅三人房
            if (room.players.get(ws)?.role !== AI_DRIVER_ROLE) break; // 仅房主
            if (!isValidAiDifficulty(msg.difficultyId)) break;
            if (isRoomFull(room)) break;
            const role = firstFreeRole(room.maxPlayers, takenRoles(room));
            if (!role) break;
            room.aiSlots.set(role, { difficultyId: msg.difficultyId });
            broadcastRoomUpdate(room);
            console.log(`[房间 ${room.id}] 房主添加 AI 占位 ${role} (${msg.difficultyId})`);
            break;
        }

        case 'removeAi': {
            const room = ws._room;
            if (!room || room.gameStarted) break;
            if (room.players.get(ws)?.role !== AI_DRIVER_ROLE) break; // 仅房主
            if (!room.aiSlots || !room.aiSlots.has(msg.role)) break;
            room.aiSlots.delete(msg.role);
            broadcastRoomUpdate(room);
            console.log(`[房间 ${room.id}] 房主移除 AI 占位 ${msg.role}`);
            break;
        }

        case 'unready': {
            const room = ws._room;
            if (!room || room.gameStarted) break;
            ws._ready = false;
            const others = [...room.players.keys()].filter(p => p !== ws);
            for (const o of others) sendJson(o, { type: 'opponentUnready' });
            break;
        }

        case 'listRooms': {
            sendJson(ws, { type: 'roomList', rooms: roomList() });
            break;
        }

        case 'leaveRoom': {
            leaveCurrentRoom(ws);
            sendJson(ws, { type: 'roomLeft' });
            break;
        }

        case 'ready': {
            const room = ws._room;
            if (!room || !isRoomFull(room)) break; // AI 席位视为已就绪
            ws._ready = true;
            const others = [...room.players.keys()].filter(p => p !== ws);
            for (const o of others) sendJson(o, { type: 'opponentReady' });
            const allReady = ws._ready && others.every(o => o._ready);
            if (allReady) {
                room.gameStarted = true;
                room.authority = createRoomAuthority();
                const players = [...room.players.keys()];
                const setup = await createNetworkMatchSetup(room, assignAiFactionColors);
                for (let i = 0; i < players.length; i++) {
                    const role = room.players.get(players[i]).role;
                    sendJson(players[i], {
                        type: 'start',
                        protocolVersion: protocol.PROTOCOL_VERSION,
                        role,
                        isThreePlayer: room.maxPlayers === 3,
                        skirmishFog: room.skirmishFog || false,
                        doubleCommanderMode: room.doubleCommanderMode || false,
                        revision: room.authority.revision,
                        matchSeed: room.authority.matchSeed,
                        ...setup
                    });
                }
                console.log(`[房间 ${room.id}] ${room.maxPlayers}人准备完毕，游戏开始`);
            }
            break;
        }

        case 'rematch': {
            const room = ws._room;
            if (!room) break;
            ws._rematchReady = true;
            const players = [...room.players.keys()];
            for (const player of players) if (player !== ws) sendJson(player, { type: 'rematchPending' });
            if (players.length + aiSlotCount(room) === room.maxPlayers && players.every(player => player._rematchReady)) {
                for (const player of players) {
                    player._rematchReady = false;
                    player._ready = false;
                }
                room.gameStarted = true;
                room.authority = createRoomAuthority();
                const setup = await createNetworkMatchSetup(room, assignAiFactionColors);
                for (const player of players) {
                    sendJson(player, {
                        type: 'start', protocolVersion: protocol.PROTOCOL_VERSION,
                        role: room.players.get(player).role,
                        isThreePlayer: room.maxPlayers === 3,
                        skirmishFog: room.skirmishFog || false,
                        doubleCommanderMode: room.doubleCommanderMode || false,
                        revision: room.authority.revision,
                        matchSeed: room.authority.matchSeed,
                        ...setup
                    });
                }
                console.log(`[房间 ${room.id}] 再来一局`);
            }
            break;
        }

        case 'factionColor': {
            const room = ws._room;
            const role = room?.players.get(ws)?.role;
            if (!room || !role || room.authority?.state || room.confirmedCultureRoles?.has(role)) break;
            const hasColor = PLAYER_FACTION_COLORS.has(msg.colorId);
            const flagRules = await flagRulesReady;
            const { getFlagPresetColor, normalizeFactionName } = flagRules;
            const { FACTION_RULE_MODES, normalizeFactionRuleMode } = await cultureRulesReady;
            const ruleMode = normalizeFactionRuleMode(room.factionRuleMode);
            const hasEmoji = STANDARD_FLAG_EMOJIS.has(msg.flagEmoji);
            const presetColor = getFlagPresetColor(msg.flagPreset);
            const hasPreset = !!presetColor;
            const hasName = msg.factionName !== undefined;
            const factionName = hasName ? normalizeFactionName(msg.factionName) : null;
            if (hasName && factionName === null) break;
            if (ruleMode === FACTION_RULE_MODES.CULTURE) {
                if (msg.flagEmoji !== undefined || (hasName && factionName !== '') || !hasPreset) break;
            } else if (ruleMode === FACTION_RULE_MODES.SYNERGY) {
                if (msg.flagPreset !== undefined) break;
            }
            const currentPresetColor = ruleMode === FACTION_RULE_MODES.SYNERGY ? null : getFlagPresetColor(room.factionPresets?.[role]);
            const lockedColor = presetColor || (!hasEmoji && currentPresetColor);
            const invalidColor = msg.colorId !== undefined && (lockedColor ? msg.colorId !== lockedColor : !hasColor);
            const invalidEmoji = msg.flagEmoji !== undefined && !hasEmoji;
            const invalidPreset = msg.flagPreset !== undefined && !hasPreset;
            if (invalidColor || invalidEmoji || invalidPreset || (!hasColor && !hasEmoji && !hasPreset && !hasName)) break;
            const occupied = candidate => Object.entries(room.factionColors || {}).some(([otherRole, color]) =>
                otherRole !== role && color === candidate && (room.authority?.state || !room.aiSlots?.has(otherRole)))
                || (hasPreset && Object.entries(room.factionPresets || {}).some(([otherRole, preset]) =>
                    otherRole !== role && preset === msg.flagPreset && (room.authority?.state || !room.aiSlots?.has(otherRole))));
            const currentColor = room.factionColors?.[role] || DEFAULT_ROLE_COLORS[role];
            const nextColor = lockedColor || (hasColor ? msg.colorId : !PLAYER_FACTION_COLORS.has(currentColor)
                ? [...PLAYER_FACTION_COLORS].find(color => !occupied(color))
                : currentColor);
            if (occupied(nextColor)) {
                sendJson(ws, { type: 'error', message: hasPreset ? '该历史阵营已被其他玩家选择' : '该阵营色已被其他玩家选择' });
                sendJson(ws, {
                    type: 'factionColors',
                    factionColors: room.factionColors || {},
                    factionEmojis: room.factionEmojis || {},
                    factionPresets: room.factionPresets || {},
                    factionNames: room.factionNames || {}
                });
                break;
            }
            room.factionColors = { ...(room.factionColors || {}), [role]: nextColor };
            if (ruleMode !== FACTION_RULE_MODES.CULTURE && nextColor !== currentColor && room.gameStarted && !room.authority?.state && room.aiSlots?.size) {
                room.factionColors = assignAiFactionColors(room.factionColors, [...room.aiSlots.keys()].sort());
            }
            room.factionEmojis = {
                ...(room.factionEmojis || {}),
                [role]: hasEmoji ? msg.flagEmoji : (room.factionEmojis?.[role] || DEFAULT_ROLE_FLAG_EMOJIS[role])
            };
            if (ruleMode === FACTION_RULE_MODES.SYNERGY) {
                room.factionPresets = { ...(room.factionPresets || {}), [role]: null };
            } else if (hasPreset || hasEmoji) {
                room.factionPresets = { ...(room.factionPresets || {}), [role]: hasPreset ? msg.flagPreset : null };
            }
            if (ruleMode === FACTION_RULE_MODES.CULTURE) {
                room.factionNames = { ...(room.factionNames || {}), [role]: '' };
            } else if (hasName) {
                room.factionNames = { ...(room.factionNames || {}), [role]: factionName };
            }
            broadcastRoom(room, {
                type: 'factionColors',
                factionColors: room.factionColors,
                factionEmojis: room.factionEmojis,
                factionPresets: room.factionPresets || {},
                factionNames: room.factionNames || {}
            });
            break;
        }

        case 'saveState': {
            const room = ws._room;
            if (!room || !room.gameStarted) break;
            const { getStandardFactionName } = await flagRulesReady;
            if (protocol.isValidSnapshot(msg.state) && snapshotMatchesRoomSetup(room, msg.state, getStandardFactionName) && !room.authority.state) {
                room.authority.state = msg.state;
                room._savedState = msg.state;
            }
            break;
        }

        // 操作被规则拒绝的提示只属于操作端。旧客户端发来的横幅也不转发给房间。
        case 'toast': break;
        case 'commanderSync': {
            const room = ws._room;
            if (!room) break;
            if (msg.type === 'commanderSync' && room.confirmedCultureRoles && room.aiSlots?.size) {
                lockNetworkCultureSelection(room, room.players.get(ws)?.role, msg, await flagRulesReady);
            }
            for (const [playerWs] of room.players) {
                if (playerWs !== ws && playerWs.readyState === WebSocket.OPEN) {
                    sendJson(playerWs, msg);
                }
            }
            break;
        }

        case 'action': {
            const room = ws._room;
            if (!room || !room.gameStarted) break;
            const {createPrivateFloatFilter}=await privateFloatRulesReady;
            const validation = protocol.validateActionMessage(msg);
            if (!validation.ok) {
                sendAuthoritativeSnapshot(ws, room, validation.reason);
                break;
            }
            const authority = room.authority || (room.authority = createRoomAuthority());
            if (msg.baseRevision !== authority.revision) {
                sendAuthoritativeSnapshot(ws, room, '操作已过期，已恢复服务端状态');
                break;
            }
            const { getStandardFactionName } = await flagRulesReady;
            if (!snapshotMatchesRoomSetup(room, msg.state, getStandardFactionName)) {
                sendAuthoritativeSnapshot(ws, room, '阵营设置、席位或行动顺序与房间设置不一致');
                break;
            }
            const senderRole = room.players.get(ws)?.role;
            const expectedCamp = protocol.roleToCampKey(senderRole, authority.state || msg.state);
            if (!senderRole || !expectedCamp) {
                sendAuthoritativeSnapshot(ws, room, '无效的玩家身份');
                break;
            }
            if (authority.state && !protocol.isSetupAction(msg.actionType, authority.state)) {
                const stateCampKey = authority.state.currentCampKey;
                if (msg.actionType === 'surrender') {
                    // 投降不受回合归属限制（快照里可能同时携带 checkVictory 级联淘汰的其他阵营），
                    // 但投降快照不得顺带改写当前行动方：回合交接由后续 endTurn 单独提交。
                    if (msg.state.currentCampKey !== stateCampKey) {
                        sendAuthoritativeSnapshot(ws, room, '投降不能改变当前行动方');
                        break;
                    }
                } else if (stateCampKey === 'neutral') {
                    // 中立回合：中立 AI 由驱动方客户端（回合序上最后一名存活玩家）代理执行，
                    // 只放行该玩家的操作，其余客户端一律拒绝，避免双驱动竞争。
                    // 驱动方落在 AI 占位席位（无真实客户端）时，由房主(player1)一并代理。
                    const neutralDriver = protocol.neutralDriverRole(authority.state);
                    const neutralDriverCamp = neutralDriver ? (room.roleAssignments?.[neutralDriver] || neutralDriver) : neutralDriver;
                    const effectiveDriver = (room.aiSeats && room.aiSeats[neutralDriverCamp]) ? AI_DRIVER_ROLE : neutralDriver;
                    if (senderRole !== effectiveDriver) {
                        sendAuthoritativeSnapshot(ws, room, '中立回合行动中，请稍候');
                        break;
                    }
                } else if (room.aiSeats && room.aiSeats[stateCampKey]) {
                    // AI 席位回合：没有真实客户端,由房主(player1)客户端代理驱动,
                    // 只放行该玩家的操作,其余客户端一律拒绝,避免双驱动竞争。
                    if (senderRole !== AI_DRIVER_ROLE) {
                        sendAuthoritativeSnapshot(ws, room, 'AI 回合行动中,请稍候');
                        break;
                    }
                } else if (stateCampKey !== expectedCamp) {
                    sendAuthoritativeSnapshot(ws, room, '当前不是你的回合');
                    break;
                }
            }
            const { normalizeFactionRuleMode } = await cultureRulesReady;
            if (msg.state.isThreePlayer !== (room.maxPlayers === 3)
                || !!msg.state.skirmishFog !== !!room.skirmishFog
                || !!msg.state.doubleCommanderMode !== !!room.doubleCommanderMode
                || normalizeFactionRuleMode(msg.state.factionRuleMode) !== normalizeFactionRuleMode(room.factionRuleMode)) {
                sendAuthoritativeSnapshot(ws, room, '对局规则与房间设置不一致');
                break;
            }
            const baseRevision = authority.revision;
            authority.state = msg.state;
            authority.revision += 1;
            room._savedState = authority.state;
            const canonicalAction = {
                type: 'action',
                protocolVersion: protocol.PROTOCOL_VERSION,
                actionType: msg.actionType,
                state: authority.state,
                effects: msg.effects || null,
                baseRevision,
                revision: authority.revision,
                originRole: senderRole
            };
            sendJson(ws, { type: 'actionAccepted', revision: authority.revision });
            const filterFloats=createPrivateFloatFilter(canonicalAction.effects,authority.state,canonicalAction.actionType);
            for (const [playerWs, playerInfo] of room.players) {
                if (playerWs !== ws && playerWs.readyState === WebSocket.OPEN) {
                    const recipient=protocol.roleToCampKey(playerInfo.role,authority.state);
                    const effects=filterFloats(recipient);
                    sendJson(playerWs,effects===canonicalAction.effects?canonicalAction:{...canonicalAction,effects});
                }
            }
            break;
        }

        // ==== 管理后台消息 ====
        case 'adminListAll': {
            if (!isAdminToken(msg.token)) break;
            const allRooms = [];
            for (const [id, room] of rooms) {
                const playerList = [];
                for (const [pws, pinfo] of room.players) {
                    playerList.push({ role: pinfo.role, ready: pws._ready || false, ip: pws._ip || 'unknown' });
                }
                allRooms.push({
                    roomId: id, playerCount: room.players.size,
                    gameStarted: room.gameStarted, players: playerList,
                    aiCount: room.aiSlots ? room.aiSlots.size : 0,
                    zombieSince: room._zombieSince || null
                });
            }
            sendJson(ws, { type: 'adminRoomList', rooms: allRooms });
            break;
        }

        case 'adminCloseRoom': {
            if (!isAdminToken(msg.token)) break;
            const roomId = msg.roomId;
            const room = rooms.get(roomId);
            if (!room) { sendJson(ws, { type: 'adminCloseResult', roomId, ok: false, reason: '房间不存在' }); break; }
            broadcastRoom(room, { type: 'roomClosed', reason: '管理员关闭了房间' });
            for (const pws of room.players.keys()) {
                pws._room = null;
                try { pws.close(); } catch(e) {}
            }
            room.players.clear();
            clearZombieTimer(room);
            releaseRoomId(roomId);
            rooms.delete(roomId);
            console.log(`[房间 ${roomId}] 已被管理员强制关闭`);
            sendJson(ws, { type: 'adminCloseResult', roomId, ok: true });
            break;
        }

        case 'adminListUsers': {
            if (!isAdminToken(msg.token)) break;
            const users = [];
            for (const [clientId, info] of clients) {
                // 管理后台自身的连接不显示
                if (adminIPs.has(info.ip) && !info.roomId) continue;
                users.push({ ip: info.ip, clientId, roomId: info.roomId, role: info.role, connectTime: info.connectTime, banned: blacklist.has(info.ip) });
            }
            sendJson(ws, { type: 'adminUserList', users, blacklist: [...blacklist] });
            break;
        }

        case 'adminBanUser': {
            if (!isAdminToken(msg.token)) break;
            const banIp = msg.ip;
            if (!banIp) break;
            blacklist.add(banIp);
            saveBlacklist();
            // 踢掉该 IP 的所有连接
            for (const [id, room] of rooms) {
                for (const pws of room.players.keys()) {
                    if (pws._ip === banIp) {
                        sendJson(pws, { type: 'banned', message: '你已被管理员封禁' });
                        pws._room = null;
                        try { pws.close(); } catch(e) {}
                    }
                }
            }
            // 清理被踢玩家的房间状态和客户端记录
            for (const [id, room] of rooms) {
                let changed = false;
                for (const pws of room.players.keys()) {
                    if (pws._ip === banIp) { room.players.delete(pws); changed = true; }
                }
                if (changed && room.players.size === 0) startZombieTimer(room);
            }
            for (const [clientId, info] of clients) {
                if (info.ip === banIp) clients.delete(clientId);
            }
            console.log(`[管理] IP ${banIp} 已被封禁`);
            sendJson(ws, { type: 'adminBanResult', ip: banIp, ok: true });
            break;
        }

        case 'adminUnbanUser': {
            if (!isAdminToken(msg.token)) break;
            const unbanIp = msg.ip;
            if (!unbanIp) break;
            blacklist.delete(unbanIp);
            saveBlacklist();
            console.log(`[管理] IP ${unbanIp} 已解除封禁`);
            sendJson(ws, { type: 'adminUnbanResult', ip: unbanIp, ok: true });
            break;
        }

        case 'adminFlushRooms': {
            if (!isAdminToken(msg.token)) break;
            let count = 0;
            for (const [id, room] of rooms) {
                broadcastRoom(room, { type: 'roomClosed', reason: '管理员清空了所有房间' });
                for (const pws of room.players.keys()) {
                    pws._room = null;
                    try { pws.close(); } catch(e) {}
                }
                room.players.clear();
                clearZombieTimer(room);
                releaseRoomId(id);
                count++;
            }
            rooms.clear();
            console.log(`[管理] 已清空所有房间（共 ${count} 个）`);
            sendJson(ws, { type: 'adminFlushResult', count, ok: true });
            break;
        }

        case 'adminPing': {
            if (!isAdminToken(msg.token)) break;
            sendJson(ws, { type: 'adminPong', uptime: process.uptime() });
            break;
        }

        case 'chat': {
            const room = ws._room;
            if (!room) break;

            const senderEntry = room.players.get(ws);
            if (!senderEntry) break;
            const senderRole = senderEntry.role;

            const text = String(msg.text || '').trim().substring(0, 500);
            if (!text) break;

            const chatMsg = {
                type: 'chat',
                channel: msg.channel,
                text: text,
                senderRole: senderRole
            };

            if (msg.channel === 'private' && msg.targetRole) {
                chatMsg.targetRole = msg.targetRole;
                const targetWs = [...room.players.keys()].find(
                    p => room.players.get(p)?.role === msg.targetRole && p.readyState === 1
                );
                if (targetWs) {
                    sendJson(targetWs, chatMsg);
                    console.log(`[房间 ${room.id}] 私聊 ${senderRole} -> ${msg.targetRole}: ${text.substring(0, 30)}`);
                }
            } else if (msg.channel === 'room') {
                broadcastRoom(room, chatMsg, ws);
                console.log(`[房间 ${room.id}] 公聊 ${senderRole}: ${text.substring(0, 30)}`);
            }
            break;
        }

        default:
            break;
    }
}

function attachWebSocket(httpServer) {
    const wss = new WebSocket.Server({ server: httpServer });

    wss.on('connection', (ws, req) => {
        const ip = (req?.socket?.remoteAddress || ws._socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
        ws._ip = ip;

        // Frost ID token verification
        const url = new URL(req.url, 'http://localhost');
        const token = url.searchParams.get('token');
        if (token) {
          const payload = verifyJWT(token);
          if (payload) {
            ws._userId = payload.sub;
            ws._username = payload.preferred_username || payload.email?.split('@')[0] || 'User';
          }
        }

        // 黑名单检查
        if (blacklist.has(ip)) {
            sendJson(ws, { type: 'banned', message: '你的IP已被管理员封禁' });
            ws.close();
            return;
        }

        ws._room = null;
        ws._ready = false;
        ws._rematchReady = false;
        ws._isAdmin = false;
        ws._clientId = null;
        ws._alive = true;
        ws._pingTimer = null;

        ws._messageQueue = Promise.resolve();
        ws.on('message', (data) => {
            ws._messageQueue = ws._messageQueue
                .then(() => handleMessage(ws, data))
                .catch((error) => console.error('[WS] message handling failed:', error));
        });

        ws.on('close', () => {
            const hadRoom = !!ws._room;
            leaveCurrentRoom(ws);
            if (ws._clientId) clients.delete(ws._clientId);
            if (hadRoom) console.log(`[连接] 玩家断线，当前房间数: ${rooms.size}`);
        });

        ws.on('pong', () => { ws._alive = true; });
        ws.on('error', () => {});
    });

    return wss;
}

// ====
//  启动服务器
// ====
const httpServer = http.createServer(staticHandler);
attachWebSocket(httpServer);
httpServer.listen(HTTP_PORT, () => {
    // 心跳检测：每 25 秒 ping 所有连接，无响应则断开
    setInterval(() => {
        for (const ws of clients.values()) {
            if (!ws._alive) { try { ws.terminate(); } catch(e) {} continue; }
            ws._alive = false;
            try { ws.ping(); } catch (e) { try { ws.terminate(); } catch(e) {} }
        }
    }, 25000);

    console.log(`HTTP  服务器已在 :${HTTP_PORT} 启动`);
});

const CERT_DIR = path.join(__dirname, 'certs');
const CERT_FILE = path.join(CERT_DIR, 'cert.pem');
const KEY_FILE = path.join(CERT_DIR, 'key.pem');

let httpsServer = null;

if (fs.existsSync(KEY_FILE) && fs.existsSync(CERT_FILE)) {
    const tlsOptions = {
        key:  fs.readFileSync(KEY_FILE),
        cert: fs.readFileSync(CERT_FILE),
    };
    httpsServer = https.createServer(tlsOptions, staticHandler);
    attachWebSocket(httpsServer);
    httpsServer.listen(HTTPS_PORT, '127.0.0.1', () => {
        console.log(`HTTPS 服务器已在 :${HTTPS_PORT} 启动`);
    });
} else {
    console.log('未检测到证书文件，仅启动 HTTP。运行 node generate-cert.js 可生成证书。');
}

// ====
//  启动提示
// ====
function getLocalIPs() {
    const nets = os.networkInterfaces();
    const ips = [];
    for (const iface of Object.values(nets)) {
        for (const n of iface) {
            if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
        }
    }
    return ips;
}

const ips = getLocalIPs();

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  Blades of Hex — 联机服务器');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('');
console.log('  本机访问:');
console.log(`    http://localhost:${HTTP_PORT}`);
if (httpsServer) console.log(`    https://localhost:${HTTPS_PORT}`);
console.log('');
console.log('  局域网地址:');
ips.forEach(ip => {
    console.log(`    http://${ip}:${HTTP_PORT}`);
    if (httpsServer) console.log(`    https://${ip}:${HTTPS_PORT}`);
});
if (ips.length === 0) console.log('    （未检测到局域网IP）');
console.log('');
console.log(`  HTTP  端口 : ${HTTP_PORT}`);
if (httpsServer) console.log(`  HTTPS 端口 : ${HTTPS_PORT}`);
console.log('  房间数 : 0');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('');
