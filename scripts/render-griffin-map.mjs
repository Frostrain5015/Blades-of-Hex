import { writeFile } from 'node:fs/promises';
import { griffinPreview } from '../campaign/atlas/griffinPreview.js';
import { griffinBoard, griffinUnits, GRIFFIN_TOWER_SITES }
    from '../campaign/content/irisBlood/griffinGateMap.js';

const preview=griffinPreview({
    board:griffinBoard,units:griffinUnits,sites:GRIFFIN_TOWER_SITES
});
const [left,top,width,height]=preview.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
const svg=preview.replace(
    /viewBox="[^"]+">/,
    'viewBox="'+[left-6,top-24,width+12,height+43].join(' ')+'">'+
    '<title>狮鹫门 · 舆图地形与初始布防</title><rect x="'+(left-6)+'" y="'+(top-24)+
    '" width="'+(width+12)+'" height="'+(height+43)+'" fill="#1a2026"/>'+
    '<text x="'+left+'" y="'+(top-9)+'" fill="#f1e3cc" font-size="8" font-weight="700" '+
    'font-family="Microsoft YaHei,Noto Sans CJK SC,sans-serif">狮鹫门 · 舆图地形与初始布防</text>'
).replace(
    '</svg>',
    '<text x="'+left+'" y="'+(top+height+12)+'" fill="#d4c8b6" font-size="4.6" '+
    'font-family="Microsoft YaHei,Noto Sans CJK SC,sans-serif">浅蓝线：城郭　浅青水格：浅水可渡　冷色小六角：候选塔基</text></svg>'
).replace(/[ \t]+$/gm,'');
await writeFile(new URL('../docs/figures/iris-14-griffin-gate.svg',import.meta.url),svg+'\n','utf8');
