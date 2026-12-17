const NOTICE = '请使用PC端游玩';

// Match device identifiers, never screen width or desktop touchscreens.
const mobile = /Android|iPhone|iPad|iPod|Windows Phone|BlackBerry|BB10|Opera Mini|IEMobile|webOS|Mobile|Silk|Kindle|HarmonyOS/i;
const gamePage = /^(?:\/|\/index\.html|\/iris-blood(?:\.html|\/)?|\/irisblood\/?|\/campaign\/.*\.html)$/i;

function handlePcOnly(req, res, pathname) {
    if (!['GET', 'HEAD'].includes(req.method) || !gamePage.test(pathname)) return false;
    // Separate cached desktop/mobile responses even behind a reverse proxy.
    res.setHeader('Vary', 'User-Agent, Sec-CH-UA-Mobile, Sec-CH-UA-Platform');
    const { 'user-agent': ua, 'sec-ch-ua-mobile': hint, 'sec-ch-ua-platform': platform } = req.headers;
    if (hint !== '?1' && !mobile.test(ua || '') && !/Android|iOS/i.test(platform || '')) return false;
    res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') res.end();
    else res.end(NOTICE);
    return true;
}

module.exports = { handlePcOnly, NOTICE };
