// Lightweight north-up SVG from the same scenario data. No game or Pixi imports.
const size = 10, width = Math.sqrt(3) * size, half = width / 2;
const vertices = [[1,1],[0,2],[-1,1],[-1,-1],[0,-2],[1,-1]];
const directions = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const point = ({q,r}) => [width * (q + r / 2), size * 1.5 * r];
const round = n => Math.round(n * 100) / 100;
const key = ({q,r}) => `${q},${r}`;
const at = p => `translate(${point(p).map(round).join(' ')})`;
const dist = (a,b) => Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
const floors = { crown:'#674643', petra:'#6e5939', guard:'#54465d', regent:'#54465d' };
const terrainInk = {forest:'#3e5843', mountain:'#7c7267', hill:'#685d46'};
const guardTerrainInk = {forest:'#4b465b', mountain:'#77688a', hill:'#635574'};
const unitsInk = { crown:'#f06658', petra:'#f3c577', guard:'#c19aee', regent:'#c19aee' };
const line = (a,b) => `M${a.map(round).join(' ')}L${b.map(round).join(' ')}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function edge(a,b) {
    const [x,y] = point(a), [xx,yy] = point(b), dx=xx-x, dy=yy-y;
    const offset = side => [x + dx/2 - side*dy/Math.sqrt(12), y + dy/2 + side*dx/Math.sqrt(12)];
    return line(offset(-1),offset(1));
}

export function griffinPreview({board,units,sites,label,territoryOwners={}}) {
    const { columns, rows } = board.dimensions;
    const { cities } = board;
    const cells = [], land = new Map();
    const surfaces = new Map((board.surface || []).map(cell => [key(cell),cell.kind]));
    const ports = board.ports || [];
    for (const port of ports) surfaces.set(key(port),'shallowWater');
    const terrain = new Map((board.terrain || []).map(cell => [key(cell),cell.type]));
    const districts = new Map((board.districts || []).map(cell => [key(cell),cell.districtId]));
    const authored = new Map(cities.filter(c=>Array.isArray(c.footprint))
        .map(c=>[c,new Set([c,...c.footprint].map(key))]));
    const covers = (p,c)=>authored.has(c)?authored.get(c).has(key(p)):dist(p,c)<=c.radius;
    const urban = p => cities.find(c => c.radius > 0 && covers(p,c));
    for(let r = -Math.floor(rows/2); r < Math.ceil(rows/2); ++r) {
        for(let col = -Math.floor(columns/2); col < Math.ceil(columns/2); ++col) {
            const p = { q: col-Math.floor(r/2), r };
            const water = surfaces.get(key(p)), type = terrain.get(key(p));
            const area = districts.has(key(p))
                ? cities.find(c => c.districtId === districts.get(key(p)))
                : board.autoDistricts === false ? cities.find(c => key(c) === key(p))
                : cities.reduce((a,b) => dist(p,b) < dist(p,a) ? b : a, cities[0]);
            const occupying=territoryOwners[districts.get(key(p))];
            const fill = water ? (water==='deepWater' ? '#25475d' : '#4e8794')
                : urban(p) ? '#7b665b' : ((occupying==='guard'&&guardTerrainInk[type]) || floors[occupying] || terrainInk[type] || floors[area?.camp] || '#554c3e');
            cells.push({ p, water, fill });
            if (!water) land.set(key(p), p);
        }
    }
    const defensiveAreas = cities.filter(c => c.radius>0).map(city => cells
        .filter(({p,water}) => !water && covers(p,city))
        .flatMap(({p}) => directions.map(([dq,dr]) => ({q:p.q+dq,r:p.r+dr}))
            .filter(n => !land.has(key(n)) || !covers(n,city)).map(n=>edge(p,n))).join(''));
    const districtEdges=[...land.values()].flatMap(p=>directions.slice(0,3).map(([dq,dr])=>({q:p.q+dq,r:p.r+dr}))
        .filter(n=>land.has(key(n))&&districts.has(key(p))&&districts.has(key(n))
            &&districts.get(key(p))!==districts.get(key(n))).map(n=>edge(p,n))).join('');
    const riverVertex = p => {
        const [dx,dy] = vertices[p.vertex];
        return [half*(2*p.q+p.r+dx), size/2*(3*p.r+dy)].map(round).join(' ');
    };
    const rivers = new Map((board.rivers || []).map(river=>[river.id,river.points.map(riverVertex)]));
    const crossings = (board.crossings || []).map(c=>{
        const points=rivers.get(c.riverId), i=c.segmentIndex;
        if(!points?.[i+1]) return '';
        const [x,y]=points[i].split(' ').map(Number), [xx,yy]=points[i+1].split(' ').map(Number);
        const a=[(x+xx)/2,(y+yy)/2], dx=xx-x, dy=yy-y;
        return line([a[0]-dy*.52,a[1]+dx*.52],[a[0]+dy*.52,a[1]-dx*.52]);
    }).join('');
    const roads=(board.roads||[]).map(({kind,cells})=>{
        const points=cells.map(([q,r])=>point({q,r}).map(round).join(' '));
        const road=kind==='avenue';
        const tone=kind==='barracks'?'#c5b2d0':'#e0ba8e';
        return '<path data-approach="'+kind+'" d="M'+points.join('L')+'" stroke="'+tone+
            '" stroke-width="'+(road?2.7:1.7)+'" stroke-opacity=".85"/>';
    }).join('');
    const bridgeHead=board.bridge?.[0], bridgeEnd=board.bridge?.at(-1);
    const bridge=bridgeHead&&bridgeEnd?line(point(bridgeHead),point(bridgeEnd)):'';
    // The briefing can show the foundations, never the next active pair.
    const foundations=(sites || []).map(p=>`<path data-tower-site="${esc(p.id)}"
        transform="${at(p)}" d="M-3 -2.5 0 -4 3 -2.5 3 2.5 0 4 -3 2.5Z"
        fill="#1c2931" stroke="#9ebfce" stroke-width="1.2"/>`).join('');
    const troops=units.map(u=>{
        const shape = u.storyCommander ? '<path d="M0 -6 6 0 0 6 -6 0Z"/>'
            : u.type==='shoreBattery' ? '<path d="M-4 4v-6h2v-2h4v2h2v6Z"/>' : surfaces.has(key(u)) ? '<path d="M-6 -3H6L3 3H-3Z"/>' : '<circle r="3.1"/>';
        return `<g transform="${at(u)}" fill="${unitsInk[u.camp] || '#e5ddc8'}" data-troop="${esc(u.id)}">${shape}</g>`;
    }).join('');
    const x = cells.map(c=>point(c.p)[0]), y = cells.map(c=>point(c.p)[1]);
    const left = Math.min(...x)-half-3, top=Math.min(...y)-size-3;
    const w=Math.max(...x)+half+3-left, h=Math.max(...y)+size+3-top;
    const names=(board.placeNames||[]).map(p=>{
        const [x,y]=point(p), radius=cities.find(city=>key(city)===key(p))?.radius||0;
        return '<text data-place-label x="'+round(x)+'" y="'+round(y+10+15*radius)+'" text-anchor="middle">'+esc(p.text)+'</text>';
    }).join('');
    const riverPaths=(board.riverLabels||[]).map(({id,cells})=>{
        const path=cells.map(([q,r])=>point({q,r}).map(round).join(' ')).join('L');
        return '<path id="griffin-river-'+esc(id)+'" d="M'+path+'"/>';
    }).join('');
    const riverNames=(board.riverLabels||[]).map(({id,name})=>
        '<text data-river-label><textPath href="#griffin-river-'+esc(id)+
        '" startOffset="50%">'+esc(name)+'</textPath></text>').join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" class="palace-preview griffin-preview" role="img"
        aria-label="${esc(label || '狮鹫门开局布阵：电车桥跨过洛汀河；伊瑟河两处浅滩连接佩特拉南岸。')}"
        viewBox="${[left,top,w,h].map(round).join(' ')}">
        <defs><path id="griffin-cell" d="M0 -10 8.66 -5 8.66 5 0 10 -8.66 5 -8.66 -5Z"/>${riverPaths}</defs>
        <g stroke="#e9cfac" stroke-opacity=".23" stroke-width=".7">${cells.map(({p,water,fill}) =>
            `<use href="#griffin-cell" data-cell="${key(p)}" ${water?'data-water="true"':''} transform="${at(p)}" fill="${fill}"/>`).join('')}</g>
        <g fill="none" stroke-linecap="round">
            ${[...rivers.values()].map(points=>`<path d="M${points.join('L')}" stroke="#6ba0b9" stroke-width="2"/>`).join('')}
            <path d="${districtEdges}" stroke="#e0c7a5" stroke-opacity=".65" stroke-width="1.05" stroke-dasharray="1.6 1.8"/>
            <path d="${crossings}" stroke="#e2bc85" stroke-width="3.4"/>
            ${roads}
            <path data-tram-bridge d="${bridge}" stroke="#30231d" stroke-width="6.7"/>
            <path d="${bridge}" stroke="#cdac79" stroke-width="5.3"/>
            <path d="${bridge}" stroke="#624d3d" stroke-width="3.1" stroke-dasharray=".45 1.45"/>
            ${defensiveAreas.map(path => `<path d="${path}" stroke="#91cadc" stroke-width="1.7"/>`).join('')}
        </g>
        <g fill="#292524" stroke="#e0bd88" stroke-width="1.5">${cities.map(c=>`<g data-city="${key(c)}" transform="${at(c)}">
            <title>${esc(board.placeNames?.find(p=>key(p)===key(c))?.text || '据点')}</title>
            <path d="M-6 5v-9h3v2h2v-5h3v5h2v-2h2v9Z"/></g>`).join('')}</g>
        <g fill="none" stroke="#e0bd88" stroke-width="1.5" stroke-linecap="round">${ports.map(p=>`<g data-port="${key(p)}" transform="${at(p)}">
            <title>${esc(board.placeNames?.find(place=>key(place)===key(p))?.text || '港口')}</title>
            <circle cy="-4" r="1.5"/><path d="M0-2.5V5M-3-1h6M-5 1q0 4 5 4t5-4"/></g>`).join('')}</g>
        <g stroke="#261c25" stroke-width="1.3">${troops}</g>
        ${foundations}
        <g font-family="Noto Serif SC,Songti SC,SimSun,serif" font-size="5.6" font-weight="600" text-anchor="middle"
            fill="#aec9d9" stroke="#162532" stroke-width="1.25" paint-order="stroke fill">${riverNames}</g>
        <g font-family="Microsoft YaHei,Noto Sans CJK SC,sans-serif" font-size="5.5" font-weight="600"
            fill="#fff0d4" stroke="#161e21" stroke-width="1.5" paint-order="stroke fill">${names}</g>
    </svg>`;
}
