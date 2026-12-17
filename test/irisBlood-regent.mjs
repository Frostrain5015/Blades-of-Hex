// The palace HUD is a view of the existing regent, not a second health pool.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser, advanceIrisSurrender } from './lib/helpers.mjs';

const vite = await createServer({ cacheDir: 'node_modules/.vite-iris-regent',
    server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
    await vite.listen();
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width:1440, height:900 }, reducedMotion:'reduce' });
    page.setDefaultTimeout(45000);
    const base = vite.resolvedUrls.local[0], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
        if (r.status()>=400 && r.url().startsWith(base) && !/\/(api|auth)\//.test(r.url())) errors.push(r.url());
    });
    const hud = page.locator('#campaignInfoBar > #regentHud');
    const scene = async name => {
        await page.locator('.iris-theatre[data-scene="'+name+'"][data-cut]').waitFor();
        await page.waitForFunction(()=>!document.querySelector('.iris-theatre-curtain'));
    };
    const skip = () => page.locator('.iris-theatre .skip').click();
    const dialogue = async lines => {
        for (let i=0; i<lines; i++) await page.locator('.iris-theatre .next').click();
        await page.waitForFunction(() => !document.querySelector('.iris-sequence-lock'));
    };
    const check = async (hp, max, percent, icons) => {
        await page.waitForFunction(([hp,max,count]) => {
            const meter = document.querySelector('#regentHud [role=meter]');
            return meter && Number(meter.ariaValueNow)===hp && Number(meter.ariaValueMax)===max
                && document.querySelectorAll('.regent-effects [role=img]').length===count;
        }, [hp,max,icons.length], {timeout:5000});
        const data = await hud.evaluate(el => {
            const get = selector => el.querySelector(selector);
            const fill = get('.regent-fill');
            return [get('.regent-value').textContent, get('.regent-percent').textContent,
                [...el.querySelectorAll('.regent-effects [role=img]')].map(e=>e.getAttribute('aria-label')),
                Math.round(fill.getBoundingClientRect().width / fill.offsetWidth * 1000)];
        });
        assert.deepEqual(data.slice(0,3), [hp+' / '+max, percent, icons]);
        assert.ok(Math.abs(data[3]-Math.round(hp/max*1000))<=1,'allow subpixel rounding in the fill width');
    };
    await page.goto(base+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await scene('palace');
    await page.evaluate(async () => {
        window.s = (await import('/js/state.js')).gameState;
        window.unit = id => s.tiles.find(t=>t.unit?.id===id)?.unit;
        window.regent = unit('severus');
        window.damage = n => regent.applyDamage(n, {source:'true', attacker:unit('marcus')});
    });
    await skip();
    await dialogue(3);
    assert.equal(await hud.locator('.regent-name').innerText(),'塞维鲁');
    const flag=await page.waitForFunction(()=>{
        const image=document.querySelector('#regentHud .regent-faction-flag');
        if(!image?.complete || !image.naturalWidth)return false;
        return [new URL(image.src).pathname,image.getBoundingClientRect().right<=image.nextElementSibling.getBoundingClientRect().left];
    },{}, {timeout:8000});
    assert.deepEqual(await flag.jsonValue(),['/img/flags/aurelia-regency.svg',true]);
    assert.equal(await hud.locator('.regent-title').innerText(),'奥雷利亚王国摄政');
    assert.equal(await hud.locator('button, [title], [tabindex]').count(),0);
    assert.equal(await hud.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    await check(400,400,'100%',[]);
    await page.evaluate(()=>damage(97));
    await check(303,400,'75.8%',[]);
    await page.evaluate(()=>{ regent._poison={remainingTicks:3}; });
    await check(303,400,'75.8%',['中毒']);
    await page.evaluate(()=>{ delete regent._poison; regent.heal(31); });
    await check(334,400,'83.5%',[]);
    for (const [width,height] of [[1440,900],[1024,680],[844,390],[640,320],[568,320],[480,320]]) {
        await page.setViewportSize({width,height});
        assert.ok(await hud.evaluate(el=>{
            const rect = q => document.querySelector(q).getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const v=rect('.regent-value'), t=rect('.regent-track'), p=rect('.regent-percent');
            return r.left>=rect('#campCard1').right && r.right<=rect('.topbar-tools').left
                && r.bottom<=rect('#topBar').bottom && v.right<p.left && p.right<=t.right
                && Math.abs((v.left+v.right-t.left-t.right)/2)<1 && rect('.regent-effects').top>=t.bottom;
        }), 'Boss HUD clear of tools and player card at '+width+'×'+height);
    }
    await page.setViewportSize({width:1440,height:900});
    console.log('✓ live regent damage, healing, effects without hover, desktop and narrow landscape layout');

    // Keep an actual 1 HP survivor distinct from the transfer sentinel.
    await page.evaluate(()=>damage(333));
    await check(1,400,'0.3%',[]);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(()=>{
        window.trace = [];
        const meter = document.querySelector('#regentHud [role=meter]');
        new MutationObserver(()=>trace.push([meter.ariaValueNow,meter.ariaValueMax]))
            .observe(meter,{attributes:true,attributeFilter:['aria-valuenow']});
    });
    for (const [previous,max] of [[400,500],[500,600]]) {
        assert.equal(await page.evaluate(()=>damage(2000)),false);
        await scene('throne');
        await check(0,max,'0%',[]);
        assert.equal(await page.evaluate(old=>trace.some(([n,m])=>n==='0'&&Number(m)===old),previous),true);
        await page.evaluate(()=>{trace.length=0;});
        await skip();
        await check(max,max,'100%',[]);
        assert.equal(await page.evaluate(max=>trace.some(([n,m])=>Number(m)===max && Number(n)>0 && Number(n)<max),max),
            true,'the visible HUD must actually animate through intermediate values after the scene');
        // The opening hint still has two beats; up to two actually coerced
        // commanders can speak first, depending on the seeded P3 target roll.
        await page.locator('.iris-theatre[data-scene="battle"] .next').waitFor();
        for(let i=0;i<4&&await page.locator('.iris-theatre[data-scene="battle"]').count();i++)
            await page.locator('.iris-theatre .next').click();
        await page.waitForFunction(()=>!document.querySelector('.iris-sequence-lock'));
    }
    assert.equal(await page.evaluate(()=>{regent.hp=200;return damage(2000);}),true);
    await advanceIrisSurrender(page);
    for (const id of ['dawn','investiture','tomb']) {
        await scene(id);
        await check(0,600,'0%',[]);
        await skip();
    }
    await page.locator('.iris-theatre[data-scene=ending]').waitFor();
    assert.equal(await page.evaluate(()=>!unit('severus')),true);
    await page.waitForURL(url=>url.pathname==='/iris-blood' && !url.search);
    await page.locator('#enter').waitFor();
    await page.goto(base+'iris-blood?stage=iris-16',{waitUntil:'domcontentloaded'});
    await scene('palace');
    assert.equal(await hud.count(),1);
    await check(400,400,'100%',[]);
    await page.evaluate(async()=>{
        window.s=(await import('/js/state.js')).gameState;
        window.unit=id=>s.tiles.find(t=>t.unit?.id===id)?.unit;
        s._aureliaOathUsed={crown:99};
        unit('adrian').applyDamage(2000,{source:'true',attacker:unit('severus')});
    });
    await page.locator('#campaignResultOverlay.show').waitFor();
    // Defeating a commander boosts the surviving enemy's morale.
    await check(400,400,'100%',['士气上升']);
    console.log('✓ transfers show zero then refill; P3 death stays at zero, replay remounts one meter, allied casualty does not drain it');

    // Import the exact versioned entry that owns this page's live controller.
    // A bare /js/main.js would boot a second game loop instead of switching.
    assert.equal(await page.evaluate(async ()=>{
        const entry = document.querySelector('script[src*="js/main.js"]').src;
        return (await import(entry)).startScenario('blood-iris','bi-t1-sheath');
    }),true);
    assert.equal(await page.locator('#regentHud').count(),0,'no leftover HUD when starting another chapter in place');
    await page.goto(base+'iris-blood',{waitUntil:'domcontentloaded'});
    await page.locator('#enter').waitFor();
    assert.equal(await page.locator('#regentHud').count(),0);
    await page.goto(base,{waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('#regentHud').count(),0);
    assert.deepEqual(errors,[]);
    console.log('✓ no regent meter on another stage, atlas or home');
} finally {
    await browser?.close();
    await vite.close();
}
