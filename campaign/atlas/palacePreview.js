import { visitPalaceEdges } from '../content/irisBlood/palacePlan.js';

// A north-up miniature of the opening position. Keep this independent of the
// renderer: importing a live HexTile here would start the entire game bundle.
const radius = 10, width = Math.sqrt(3) * radius;
const x = (q, r) => width * (q + r / 2);
const y = r => 1.5 * radius * r;
const round = n => Math.round(n * 100) / 100;
const place = ({q, r}) => `translate(${round(x(q,r))} ${y(r)})`;
const colors = { crown: '#fa5857', petra: '#ffcf47', guard: '#bf86ff' };
const floor = { crown: '#833a40', petra: '#95703b', guard: '#4f3a64' };
const distance = (q,r,city) => Math.max(Math.abs(q-city.q), Math.abs(r-city.r), Math.abs(q+r-city.q-city.r));

export function palacePreview({board:palaceBoard, units:palaceUnits}) {
    const {axialBounds, cities, fortifications} = palaceBoard;
    const w = Math.ceil(width * (axialBounds.q + .5 + axialBounds.r / 2)) + 3;
    const h = y(axialBounds.r) + radius + 4;
    const hex = 'M0 -10 8.66 -5 8.66 5 0 10 -8.66 5 -8.66 -5Z';
    const tiles = [];
    for (let r=-axialBounds.r; r<=axialBounds.r; r++) {
        for (let q=-axialBounds.q; q<=axialBounds.q; q++) {
            // Match mapBuilder's nearest-city rule, including first-in-order ties.
            const owner = cities.reduce((a,b) => distance(q,r,b) < distance(q,r,a) ? b : a);
            const fill = distance(q,r,owner) <= owner.radius ? '#ae8952' : floor[owner.camp];
            tiles.push(`<use href="#palace-cell" transform="${place({q,r})}" fill="${fill}"/>`);
        }
    }
    const edges = [];
    visitPalaceEdges((q,r,dq,dr,gate) => {
        if (gate) return;
        const a=x(q,r), b=y(r), dx=x(dq,dr), dy=y(dr);
        const end = side => `${round(a+dx/2-side*dy/Math.sqrt(12))} ${round(b+dy/2+side*dx/Math.sqrt(12))}`;
        edges.push(`M${end(-1)}L${end(1)}`);
    });
    const positions = palaceUnits.map(u => {
        const shape = u.storyCommander ? '<path d="M0 -7 6 0 0 7 -6 0Z"/>' : '<circle r="4.4"/>';
        return `<g transform="${place(u)}" data-troop="${u.id}" fill="${colors[u.camp]}">
            ${u.id === 'severus' ? '<circle r="9" fill="#311349" stroke="#fff1b2"/>' : ''}
            ${shape}</g>`;
    });
    return `<svg class="palace-preview" role="img" aria-label="阿克罗斯宫开局布阵，王国军在西，佩特拉盟军在西南，摄政府据守中部与东部" viewBox="${-w} ${-h} ${2*w} ${2*h}">
        <defs><path id="palace-cell" d="${hex}"/><path id="palace-edges" d="${edges.join('')}"/></defs>
        <g stroke="#eac490" stroke-opacity=".4" stroke-width=".7">${tiles.join('')}</g>
        <path stroke="#732334" stroke-width="7" d="M${round(x(cities[0].q,0))} 0H${round(x(cities.at(-1).q,0))}"/>
        <g fill="none" stroke-linecap="round">
            <use href="#palace-edges" stroke="#231824" stroke-width="5"/>
            <use href="#palace-edges" stroke="#eac99b" stroke-width="2.2"/>
            ${fortifications.map(t => `<path transform="${place(t)}" stroke="#fff1ca" stroke-width="2" d="M-5 -2h10M-5 2h10"/>`).join('')}
            ${cities.map(city => `<use href="#palace-cell" transform="${place(city)}" stroke="#ffdc83" stroke-width="2" fill="#3a2830"/>`).join('')}
        </g>
        <g stroke="#21131d" stroke-width="1.6">${positions.join('')}</g>
    </svg>`;
}
