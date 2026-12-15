// Real canvas input, compositing and hit-testing on the production campaign route.
// Vite's source modules expose game state for assertions without shipping QA hooks.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './lib/helpers.mjs';

const vite = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
await vite.listen();
let browser;
try {
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1290, height: 812 }, deviceScaleFactor: 1.25 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => {
        if (r.status() >= 400 && r.url().startsWith(vite.resolvedUrls.local[0])) errors.push(r.status() + ' ' + r.url());
    });
    const view = () => page.evaluate(() => camera.view);
    const point = key => page.evaluate(key => {
        const { x, y } = tile(key);
        const pos = camera.project(x, y);
        const box = board.getBoundingClientRect();
        return [box.left + pos.x * box.width / 1000, box.top + pos.y * box.height / 750];
    }, key);
    const click = async key => page.mouse.click(...await point(key));
    const closeTo = (actual, expected) => assert.ok(Math.hypot(actual[0] - expected[0], actual[1] - expected[1]) < 2,
        'expected ' + expected + ', got ' + actual);
    const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

    await page.goto(vite.resolvedUrls.local[0] + 'iris-blood?stage=iris-16');
    await page.locator('.iris-theatre[data-scene="palace"]').waitFor();
    await page.evaluate(async () => {
        window.matchState = (await import('/js/state.js')).gameState;
        window.tile = key => matchState.tileMap.get(key);
        window.board = document.getElementById('gameCanvas');
        window.camera = matchState._campaignCamera;
        // Sample actual upper-layer pixels, not just the list of legal hexes.
        window.countInk = (x, y, w, h, color) => {
            const pos = camera.project(x, y);
            const sx = board.width / 1000, sy = board.height / 750;
            const source = board.getContext('2d').getImageData(
                Math.floor((pos.x - w * camera.view.zoom) * sx), Math.floor((pos.y - h * camera.view.zoom) * sy),
                Math.ceil(w * 2 * camera.view.zoom * sx), Math.ceil(h * 2 * camera.view.zoom * sy)
            ).data;
            let hits = 0;
            for (let i = 0; i < source.length; i += 4) {
                if (color(source[i], source[i + 1], source[i + 2])) hits++;
            }
            return hits;
        };
        window.ink = () => {
            const from = tile('-4,0'), to = tile('-3,0');
            return {
                movement: countInk((from.x + to.x) / 2, from.y, 3, 15, (r,g,b) => g > 138 && g-r > 48 && b-r > 28),
                reticle: countInk(to.x, to.y, 12, 12, (r,g,b) => r > 140 && r-g > 58 && r-b > 38)
            };
        };
    });
    const initial = await view();
    // Dispatch to the canvas below the theatre, proving the control itself
    // also respects the sequence lock if a captured pointer bypasses the cover.
    await page.evaluate(() => {
        const pointer = { pointerId: 7, isPrimary: true, clientX: 450, clientY: 400 };
        board.dispatchEvent(new WheelEvent('wheel', { ...pointer, deltaY: -400 }));
        board.dispatchEvent(new PointerEvent('pointerdown', pointer));
        board.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientX: 620 }));
        board.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: 620 }));
        board.dispatchEvent(new MouseEvent('click', pointer));
    });
    assert.deepEqual(await view(), initial);
    assert.ok(await page.evaluate(() => matchState._campaignInputLock && !matchState.selectedTile));
    await page.evaluate(() => {
        window.shots = [];
        const pan = camera.pan;
        camera.pan = (from, to, p) => {
            pan(from, to, p);
            if (p === 1) shots.push({ ...camera.view, locked: matchState._campaignInputLock });
        };
        window.stopMonitoring = () => { camera.pan = pan; };
    });
    await page.locator('.iris-theatre .skip').click();
    await page.waitForFunction(() => {
        if (!matchState._campaignInputLock) return true;
        document.querySelector('.iris-theatre')?.shadowRoot?.querySelector('.next:not([disabled])')?.click();
        return false;
    }, null, { polling: 120 });
    const tour = await page.evaluate(() => {
        stopMonitoring();
        return {
            stops: shots.map(s => [s.x, s.y, s.zoom > camera.home.zoom, !!s.locked]),
            expected: ['-2,0','-1,-4','-5,4','-7,-1','-7,0'].map(key =>
                [tile(key).x, tile(key).y + 65, true, true])
        };
    });
    assert.equal(tour.stops.length, 6);
    assert.deepEqual(tour.stops.slice(0,5), tour.expected, 'outer hall and regent, treasury, chapel, Agrius, Marcus');
    assert.deepEqual(await view(), initial, 'opening restores the initial camera framing');
    console.log('✓ Palace: five opening views locked through the tour, no extra cards and an exact camera return');

    // Render only the world-space palace pass, with no opaque canvas behind it.
    // Test all three edge directions at a fractional camera offset; separately
    // verify that both gold threads run unbroken across the contested aisle.
    const probes = await page.evaluate(() => {
        const original = { ...camera.view };
        const reports = [];
        const width = tile('1,0').x - tile('0,0').x;
        try {
            for (const [dpr, factor] of [[1, .8], [1.25, 1], [2, 1.8], [1.5, 3]]) {
                const canvas = document.createElement('canvas');
                canvas.width = 1000 * dpr; canvas.height = 750 * dpr;
                const c = canvas.getContext('2d', { willReadFrequently: true });
                c.scale(dpr, dpr);
                Object.assign(camera.view, { x: 500.41, y: 375.17, zoom: camera.home.zoom * factor });
                camera.transform(c);
                camera.floor(c);
                const w = canvas.width, h = canvas.height;
                const pixels = c.getImageData(0, 0, w, h).data;
                const at = (x, y) => {
                    const p = camera.project(x, y);
                    return [Math.floor(p.x * dpr), Math.floor(p.y * dpr)];
                };
                let samples = 0, alpha = 255, trim = 255, riser = 255;
                for (const t of matchState.tiles) {
                    for (const [dq, dr] of [[1, 0], [0, 1], [-1, 1]]) {
                        const other = tile((t.q + dq) + ',' + (t.r + dr));
                        if (!other) continue;
                        const dx = (other.x - t.x) / width, dy = (other.y - t.y) / width;
                        for (const d of [-8, 0, 8]) {
                            const [x, y] = at((t.x + other.x) / 2 - dy * d, (t.y + other.y) / 2 + dx * d);
                            if (x < 0 || y < 0 || x >= w || y >= h) continue;
                            samples++;
                            alpha = Math.min(alpha, pixels[4 * (y * w + x) + 3]);
                        }
                    }
                }
                const left = Math.max(0, at(tile('-7,0').x, 375)[0]);
                const right = at(tile('0,0').x, 375)[0];
                for (const edge of [-12.55, 12.55]) {
                    const [, y] = at(500, 375 + edge);
                    for (let x = left; x < right; x++) {
                        const k = 4 * (y * w + x) + 1;
                        trim = Math.min(trim, Math.max(pixels[k - 4 * w], pixels[k], pixels[k + 4 * w]));
                    }
                }
                // Follow the centre tread through both oblique joins.
                const t = tile('2,0');
                for (let d = -1.42 * width; d <= 1.42 * width; d += .25) {
                    const [x, y] = at(t.x + d / 2, t.y + d * Math.sqrt(3) / 2);
                    riser = Math.min(riser, pixels[4 * (y * w + x) + 1]);
                }
                reports.push({ dpr, factor, samples, alpha, trim, riser });
            }
        } finally { Object.assign(camera.view, original); }
        return reports;
    });
    for (const probe of probes) {
        const info = JSON.stringify(probe);
        assert.ok(probe.samples > 100 && probe.alpha === 255, 'opaque hex joins ' + info);
        assert.ok(probe.trim > 52, 'continuous gold edging ' + info);
        assert.ok(probe.riser > 60, 'continuous three-cell staircase ' + info);
    }
    console.log('✓ Palace: opaque tile joints, double gold borders and diagonal stairs at four DPR/zoom combinations');

    const interior = await page.evaluate(() => {
        const original = { ...camera.view };
        const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        c.canvas.width = 1000; c.canvas.height = 750;
        const treasury = tile('-1,-4'), middle = tile('2,0');
        const owner = treasury.camp, fort = middle.fortification;
        const sample = t => Array.from(c.getImageData(t.x, t.y, 1, 1).data);
        const snapshot = () => {
            c.clearRect(0, 0, 1000, 750);
            camera.floor(c);
            return [treasury, middle, tile('2,-1'), tile('2,1')].map(sample);
        };
        try {
            const opaque = [];
            for (const key of ['-9,-6', '9,6', '9,-6', '-9,6']) {
                const { x, y } = tile(key);
                Object.assign(camera.view, { x, y, zoom: camera.home.zoom * .8, dx: -4, dy: 5 });
                c.clearRect(0, 0, 1000, 750);
                c.save(); camera.transform(c); camera.backdrop(c); c.restore();
                for (const px of [0, 999]) for (const py of [0, 749]) {
                    opaque.push(c.getImageData(px, py, 1, 1).data[3]);
                }
            }
            const before = snapshot();
            treasury.camp = matchState.factions.crown;
            middle.fortification = null;
            const broken = snapshot();
            treasury.camp = owner;
            middle.fortification = fort;
            return { before, broken, restored: snapshot(), opaque };
        } finally {
            treasury.camp = owner;
            middle.fortification = fort;
            Object.assign(camera.view, original);
        }
    });
    const { before, broken, restored, opaque } = interior;
    assert.ok(opaque.every(alpha => alpha === 255), 'backdrop covers the viewport even during a corner pan and shake');
    assert.ok(broken[0][0] > before[0][0] + 25, 'the captured treasury changes marble tint');
    assert.ok(broken[1][1] < before[1][1] - 50, 'the central riser disappears when destroyed');
    assert.deepEqual(broken.slice(2), before.slice(2), 'the flanking stairs survive');
    assert.deepEqual(restored, before, 'restoring the map restores the exact original paint');
    console.log('✓ Palace: corner coverage, captured treasury and a destroyed centre trench leave no stale paint');

    await click('-7,0');
    await page.waitForFunction(() => matchState.selectedUnit?.id === 'marcus' && performance.now() - matchState.selectionTime > 650);
    assert.ok(await page.evaluate(() => matchState.movableTiles.includes(tile('-4,0'))
        && matchState.chainAttackTiles.includes(tile('-3,0')) && !tile('-3,0').unit));
    const checkInk = async () => {
        const colors = await page.evaluate(() => ink());
        assert.ok(colors.movement > 4 && colors.reticle > 4, 'camera-aligned movement and siege marks: ' + JSON.stringify(colors));
    };
    await checkInk();
    const anchor = (await point('-4,0')).map(Math.round);
    await page.mouse.move(...anchor);
    await page.mouse.wheel(0, -475);
    await page.waitForFunction(z => camera.view.zoom > z, initial.zoom);
    closeTo(await point('-4,0'), anchor);
    const destination = [anchor[0] + 137, anchor[1] + 32];
    await page.mouse.down();
    await page.mouse.move(...destination, { steps: 4 });
    await page.mouse.up();
    await frames();
    closeTo(await point('-4,0'), destination);
    assert.ok(await page.evaluate(() => matchState.selectedUnit === tile('-7,0').unit && matchState.hoveredTile === tile('-4,0')
        && !tile('-4,0').unit && !matchState.pendingChainAttack), 'dragging from a legal destination did not move the unit');
    await checkInk();
    await click('-4,0');
    await page.waitForFunction(() => tile('-4,0').unit?.id === 'marcus' && matchState.attackableTiles.includes(tile('-3,0')));
    await page.mouse.move(...await point('-3,0'));
    await page.waitForFunction(() => board.style.cursor === 'crosshair' && ink().reticle > 6);
    await click('-3,0');
    await page.waitForFunction(() => tile('-2,0').hp < 260);
    console.log('✓ Palace: opening lock, real move/attack pixels, wheel anchor, drag suppression and post-pan move + siege');

    await page.mouse.wheel(0, -9000);
    await page.waitForFunction(z => camera.view.zoom === z * 3, initial.zoom);
    await page.mouse.wheel(0, 9000);
    await page.waitForFunction(z => camera.view.zoom === z * .8, initial.zoom);
    await page.mouse.down();
    await page.mouse.move(2, 2, { steps: 3 });
    await page.mouse.up();
    const edge = await view();
    assert.ok(Math.abs(edge.y - 375) <= 270);
    assert.ok(Math.abs(edge.x - 500 - (edge.y - 375) / Math.sqrt(3)) <= 9 * 30 * Math.sqrt(3) + .001);
    await page.evaluate(() => camera.reset());
    await frames();
    for (const key of ['-9,-6', '9,6']) {
        await page.mouse.move(...await point(key));
        assert.ok(await page.evaluate(key => matchState.hoveredTile === tile(key), key), 'edge hit ' + key);
    }
    // Place two probes beyond the original 0..1000 backing surface. Unit poles
    // are separate 2D strokes: only actual crimson cloth proves WebGL coverage.
    await page.evaluate(async () => {
        const { Unit } = await import('/js/Unit.js');
        for (const key of ['-9,-6', '9,6']) new Unit('infantry', matchState.factions.crown, tile(key), false, 'probe-' + key);
        window.flankInk = key => {
            const { x, y } = tile(key);
            return countInk(x - 7, y - 23, 6, 4, (r,g,b) => r > 110 && g < 58 && b < 85 && r - g > 80);
        };
    });
    await page.waitForFunction(() => ['-9,-6', '9,6'].every(key => flankInk(key) > 5));

    // The cloth must be native-resolution just like the poles, including at a
    // fractional camera pan and maximum manual zoom. Inspect real WebGL output
    // plus its composite, so nearest-neighbor upscaling cannot pass this test.
    const clothProbes = await page.evaluate(async () => {
        const { drawBattlefieldFlags } = await import('/js/flagRenderer.js');
        const { getCanvasPixelRatio } = await import('/js/canvasRuntime.js');
        const old = { ...camera.view }, dpr = getCanvasPixelRatio();
        const selected = tile('-8,-4');
        const focus = { x: selected.x - 7, y: selected.y - 23 };
        const cases = [];
        const gl = WebGL2RenderingContext.prototype;
        const instanced = gl.drawElementsInstanced;
        let batch = 0;
        gl.drawElementsInstanced = function (...args) {
            batch++;
            return instanced.apply(this,args);
        };
        try {
            for (const factor of [1, 3]) {
                Object.assign(camera.view, { x: focus.x + .231, y: focus.y - .513, zoom: camera.home.zoom * factor });
                const canvas=document.createElement('canvas');
                canvas.width=board.width; canvas.height=board.height;
                const c=canvas.getContext('2d',{willReadFrequently:true});
                const composite=c.drawImage.bind(c), calls=[];
                c.drawImage=(surface,sx,sy,sw,sh,dx,dy,dw,dh)=>{
                    calls.push({
                        source:[surface.width,surface.height],
                        sourceRect:[sx,sy,sw,sh],
                        targetRect:[dx,dy,dw,dh],
                        matrix:c.getTransform().toString()
                    });
                    composite(surface,sx,sy,sw,sh,dx,dy,dw,dh);
                };
                c.setTransform(dpr,0,0,dpr,0,0);
                camera.transform(c);
                const prior=c.getTransform().toString(), first=batch;
                drawBattlefieldFlags(c,matchState,1440);
                const screen=camera.project(focus.x,focus.y);
                const x=Math.floor(screen.x*dpr-25),y=Math.floor(screen.y*dpr-20);
                const data=c.getImageData(x,y,50,40).data;
                let solid=0, fringe=0, gold=0;
                for(let i=0;i<data.length;i+=4) {
                    const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
                    if(a>=250) {
                        solid++;
                        if(r>110 && g>66 && g>b+22)gold++;
                    } else if(a>3) fringe++;
                }
                cases.push({factor,calls,draws:batch-first,solid,fringe,gold,
                    destination:[canvas.width,canvas.height],restored:prior===c.getTransform().toString()});
            }
        } finally {
            gl.drawElementsInstanced=instanced;
            Object.assign(camera.view,old);
        }
        return cases;
    });
    for(const {calls,draws,destination,restored,gold} of clothProbes) {
        assert.equal(draws,1);
        assert.equal(calls.length,1);
        assert.deepEqual(calls[0].source,destination,'flag buffer matches screen backing dimensions, not world extent');
        assert.deepEqual(calls[0].sourceRect,calls[0].targetRect,'copy native pixels with no raster upscaling');
        assert.equal(calls[0].matrix,'matrix(1, 0, 0, 1, 0, 0)');
        assert.ok(restored && gold>0,'preserve the camera for other layers and the original golden crest');
    }
    const zoomCloth=clothProbes.at(-1);
    assert.ok(zoomCloth.solid>500 && zoomCloth.fringe < zoomCloth.solid*.24,JSON.stringify(zoomCloth));
    console.log('✓ Palace: zoomed flags rasterize at native viewport resolution in one batch, with crisp cloth and crest');

    // Capture one real render pass of the same city/flag layering as the
    // chapel. Unique glyphs and a native-pixel flag blit are easy to identify.
    const layers = await page.evaluate(async () => {
        const { renderGame } = await import('/js/renderer.js');
        const ctx=board.getContext('2d'), order=[];
        const cato=matchState.tiles.find(t=>t.unit?.id==='cato').unit;
        const target=tile('-9,-6').unit;
        const status={id:'layer-probe',name:'Layer probe',emoji:'◈',desc:'Layer probe'};
        target._campaignEffects.push(status);
        const fillText=ctx.fillText,drawImage=ctx.drawImage,stroke=ctx.stroke;
        ctx.fillText=function(text,...rest){
            if(text==='◈')order.push('effect');
            if(text===cato._campaignNameplate || text===cato.getCommanderDisplayName?.()) order.push('commander');
            return fillText.call(this,text,...rest);
        };
        ctx.drawImage=function(...args){
            if(args.length===9 && this.getTransform().isIdentity && args[0] instanceof HTMLCanvasElement)
                order.push('flags');
            return drawImage.apply(this,args);
        };
        ctx.stroke=function(...args){
            if(this.strokeStyle==='#b49e78' || this.strokeStyle==='rgba(26, 24, 22, 0.55)')order.push('city');
            return stroke.apply(this,args);
        };
        try{renderGame();}finally{
            ctx.fillText=fillText;ctx.drawImage=drawImage;ctx.stroke=stroke;
            target._campaignEffects.pop();
        }
        return order;
    });
    const layerIndex = key => layers.indexOf(key);
    assert.ok(layerIndex('city')>=0 && layerIndex('city')<layerIndex('commander')
        && layerIndex('city')<layerIndex('flags') && layerIndex('flags')<layerIndex('effect')
        && layerIndex('effect')>=0, 'layer order: '+JSON.stringify(layers));
    console.log('✓ Palace: city health below nameplates and flags; status icons above the flag batch');

    // Sample the painted canvas, not just the camera matrix. The old renderer
    // drew these gradients around the transformed 1000x750 WORLD rectangle.
    const viewportFx = await page.evaluate(async () => {
        const { renderGame } = await import('/js/renderer.js');
        const { triggerBorderFlash, borderFlash, turnFlash, screenShake } = await import('/js/effects.js');
        const c = board.getContext('2d');
        const points = [[500,4],[996,375],[500,746],[4,375],[500,375]];
        const sample = () => points.map(([x,y]) =>
            Array.from(c.getImageData(Math.floor(x*board.width/1000),Math.floor(y*board.height/750),1,1).data));
        const original = {...camera.view};
        const weather = matchState.weather;
        const cases = [];
        try {
            for (const [zoom,corner] of [[.8,'-9,-6'],[1,'9,-6'],[1.8,'-9,6'],[3,'9,6']]) {
                const {x,y}=tile(corner);
                Object.assign(camera.view,{x,y,zoom:camera.home.zoom*zoom,dx:9,dy:-7});
                borderFlash.alpha=0;turnFlash.alpha=0;screenShake.time=0;
                matchState.weather='clear';
                renderGame();
                const before=sample();
                triggerBorderFlash('#10ff38');
                renderGame();
                const ring=sample();
                borderFlash.alpha=0;turnFlash.color='#fa20f4';turnFlash.alpha=.8;
                renderGame();
                const flash=sample();
                turnFlash.alpha=0;
                matchState.weather='bloodMoon';renderGame();
                const tint=sample();
                // Non-zero offsets also reproduce a scripted cinematic shake.
                cases.push({zoom,before,ring,flash,tint});
            }
            return cases;
        } finally {
            borderFlash.alpha=0;turnFlash.alpha=0;
            matchState.weather=weather;
            Object.assign(camera.view,original);
        }
    });
    for (const {zoom,before,ring,flash,tint} of viewportFx) {
        for (let i=0;i<4;i++) {
            assert.ok(ring[i][1] > 170 && ring[i][1] > before[i][1]+42,
                'all four border edges glow under pan/zoom '+JSON.stringify({zoom,i,before:before[i],pixel:ring[i]}));
            const distance=(p,q)=>p.slice(0,3).reduce((sum,v,j)=>sum+Math.abs(v-q[j]),0);
            const magenta=[250,32,244];
            assert.ok(distance(flash[i],magenta) < .55*distance(before[i],magenta),
                'the turn flash covers every edge: '+JSON.stringify({zoom,i,before:before[i],pixel:flash[i]}));
            assert.ok(distance(tint[i],before[i]) > 5, 'full-field tint reaches each edge at zoom '+zoom);
        }
        assert.ok(ring[4].every((v,i)=>Math.abs(v-before[4][i]) < 22),
            'the glow cannot leave an edge stranded in the middle of the viewport at zoom '+zoom);
    }
    console.log('✓ Palace: full-screen border, turn flash and tint cover all viewport edges regardless of the tactical camera');
    // Reuse the real district transfer in a live Stage 16 board. Advance the
    // actual Palace clock at subframes instead of guessing real timeout jitter.
    const palette=await page.evaluate(async()=>{
        const { updateDistrictColor }=await import('/js/gameLogic.js');
        const { settings }=await import('/js/settingsRuntime.js');
        const { renderGame }=await import('/js/renderer.js');
        const { battlefieldDelegation,setBattlefieldDelegation }=await import('/js/rendering/delegation.js');
        const { crown,guard,petra }=matchState.factions;
        const treasury=tile('-1,-4'), runner=tile('4,0'), chapel=tile('-5,4');
        const edge=matchState.districtBorderEdges.find(e =>
            tile(e.qa+','+e.ra).districtId===treasury.districtId || tile(e.qb+','+e.rb).districtId===treasury.districtId);
        const joint={x:(edge.x0+edge.x1)/2,y:(edge.y0+edge.y1)/2};
        const edgeHas=edges=>edges.some(e=>Math.hypot((e.x0+e.x1)/2-joint.x,(e.y0+e.y1)/2-joint.y)<.01);
        const makeSurface=()=>{
            const canvas=document.createElement('canvas'); canvas.width=1000; canvas.height=750;
            return canvas.getContext('2d',{willReadFrequently:true});
        };
        const c=makeSurface(), b=makeSurface();
        const original={...camera.view}, reduced=settings.reducedMotion;
        const get=(c,t,dy=0)=>[...c.getImageData(Math.round(t.x),Math.round(t.y+dy),1,1).data];
        const snap=(now)=>{
            c.clearRect(0,0,1000,750);
            camera.floor(c,now);
            b.clearRect(0,0,1000,750);
            camera.drawMovingBorders(b);
            const { camps,districts }=camera.territoryBorders();
            return { treasury:get(c,treasury,5),runner:get(c,runner,7),chapel:get(c,chapel,6),
                owner:treasury.camp.id,edge:[edgeHas(camps),edgeHas(districts)],
                fading:b.getImageData(joint.x-11,joint.y-11,22,22).data.some((v,i)=>i%4===3&&v>4) };
        };
        const timing=city=>[city.fadeStartTime,city.fadeDuration];
        const delegation={...battlefieldDelegation};
        try {
            camera.reset();
            const initial=snap(performance.now());
            updateDistrictColor(treasury,crown);
            const [start,duration]=timing(treasury);
            const first=snap(start),midAt=start+duration/2, mid=snap(midAt);
            // Change sides in the middle of an in-progress blend. The new
            // owner is ready for rules now, but retargets the painted colour.
            updateDistrictColor(treasury,petra);
            for(const t of matchState.tiles) if(t.districtId===treasury.districtId)t.fadeStartTime=midAt;
            const retarget=snap(midAt),yellow=snap(midAt+duration+10);
            settings.reducedMotion=true;
            updateDistrictColor(treasury,guard);
            const quiet=snap(treasury.fadeStartTime);
            settings.reducedMotion=false;

            // This is the exact mass setCampWithFade used when the regent
            // surrenders, including guards' purple and Petra's yellow marble.
            const wholeBefore=snap(performance.now());
            for(const t of matchState.tiles)t.setCampWithFade(crown);
            const [allAt,allDuration]=timing(chapel);
            const wholeMid=snap(allAt+allDuration/2),wholeAfter=snap(allAt+allDuration+10);
            const wholeRed=matchState.tiles.every(t=>t.camp===crown);
            // The palace palette also passes through the same actual Canvas
            // surface regardless of whether the base backend delegates terrain.
            for(const t of matchState.tiles)t.fadeStartTime=null;
            const world=tile('9,-3'), matrix=board.getContext('2d');
            const sampleBoard=()=>{
                renderGame();
                const p=camera.project(world.x,world.y+5);
                return [...matrix.getImageData(Math.floor(p.x*board.width/1000),Math.floor(p.y*board.height/750),1,1).data];
            };
            setBattlefieldDelegation({ terrain:true });
            const pixi=sampleBoard();
            setBattlefieldDelegation({ terrain:false });
            return {initial,first,mid,retarget,yellow,quiet,wholeBefore,wholeMid,wholeAfter,wholeRed,pixi,canvas:sampleBoard()};
        } finally {
            setBattlefieldDelegation(delegation);
            settings.reducedMotion=reduced;
            Object.assign(camera.view,original);
        }
    });
    const rgbDifference=(a,b)=>a.slice(0,3).reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0);
    assert.equal(palette.first.owner,'crown','city ownership is immediate');
    assert.ok(rgbDifference(palette.initial.treasury,palette.first.treasury)<3);
    assert.ok(rgbDifference(palette.first.treasury,palette.mid.treasury)>10);
    assert.deepEqual(palette.initial.edge,[false,true]);
    assert.deepEqual(palette.mid.edge,[false,false],'the boundary is on its fading pass until takeover finishes');
    assert.ok(palette.first.fading && palette.mid.fading);
    assert.ok(rgbDifference(palette.retarget.treasury,palette.mid.treasury)<3,'rapid retarget starts at the current shade');
    assert.deepEqual(palette.yellow.edge,[true,false]);
    assert.ok(rgbDifference(palette.quiet.treasury,palette.initial.treasury)<3 && !palette.quiet.fading);
    for(const key of ['runner','chapel']) {
        assert.ok(rgbDifference(palette.wholeBefore[key],palette.wholeMid[key])>10);
        assert.ok(rgbDifference(palette.wholeAfter[key],palette.wholeMid[key])>10);
        assert.ok(palette.wholeMid[key][3]===255 && palette.wholeAfter[key][3]===255);
    }
    assert.ok(palette.wholeRed && rgbDifference(palette.pixi,palette.canvas)<3);
    console.log('✓ Palace: capture and surrender blend marble, carpet and boundaries with immediate ownership, no retarget snap, and a reduced-motion cut');
    assert.deepEqual(errors, [], 'no uncaught errors or failed source requests');
    console.log('✓ Palace: bounded zoom, off-canvas release, slanted map limits and both outermost hexes + flags');
} finally {
    await browser?.close();
    await vite.close();
}
