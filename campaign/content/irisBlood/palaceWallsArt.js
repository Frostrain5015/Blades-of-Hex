import { BOARD_RULES } from '../../../rules/constants.js';

const H=BOARD_RULES.hexSize;
const stroke=(c,path,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke(path);};

function edgeGeometry({a,b}) {
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    const nx=(b.x-a.x)/(Math.sqrt(3)*H),ny=(b.y-a.y)/(Math.sqrt(3)*H);
    return { x,y,tx:-ny,ty:nx,nx,ny };
}

export function createPalaceWallArt(partitions) {
    const courses=new Path2D(), mortar=new Path2D(), gates=new Path2D();
    const lintel=new Path2D(), junctions=new Map();
    for(const edge of partitions.walls) {
        const {x,y,tx,ty,nx,ny}=edgeGeometry(edge);
        const left=[x-tx*H/2,y-ty*H/2], right=[x+tx*H/2,y+ty*H/2];
        courses.moveTo(...left);courses.lineTo(...right);
        for(const point of [left,right]) {
            const key=point.map(n=>Math.round(n*10)).join(',');
            const entry=junctions.get(key);
            if(entry)entry.degree++;
            else junctions.set(key,{point,degree:1});
        }
        for(const d of [-H/4,H/5]) {
            const mx=x+d*tx,my=y+d*ty;
            mortar.moveTo(mx-nx*2.7,my-ny*2.7);mortar.lineTo(mx+nx*2.7,my+ny*2.7);
        }
    }
    for(const edge of partitions.doors) {
        const {x,y,tx,ty,nx,ny}=edgeGeometry(edge);
        // A flat pair of brass thresholds marks an opening, not a blocking
        // segment: keep the actual passage empty at the center.
        for(const side of [-1,1]) {
            const mx=x+side*tx*H*.34,my=y+side*ty*H*.34;
            gates.moveTo(mx-nx*3.4,my-ny*3.4);gates.lineTo(mx+nx*3.4,my+ny*3.4);
            lintel.moveTo(mx-tx*1.7,my-ty*1.7);lintel.lineTo(mx+tx*1.7,my+ty*1.7);
        }
    }
    const piers=new Path2D();
    for(const {point:[x,y],degree} of junctions.values()) {
        if(degree===2)continue;
        piers.moveTo(x,y-4.8);piers.lineTo(x+4.4,y);piers.lineTo(x,y+4.8);piers.lineTo(x-4.4,y);piers.closePath();
    }
    return function drawPartitions(c) {
        c.save();c.lineJoin='round';c.lineCap='round';
        c.save();c.translate(2.5,4);
        stroke(c,courses,'#100d17ba',12);
        c.restore();
        stroke(c,courses,'#120f19',10);
        stroke(c,courses,'#6c5960',7.4);
        c.save();c.translate(-.55,-1.05);stroke(c,courses,'#b3a092',3.3);c.restore();
        stroke(c,mortar,'#302631',1.2);
        c.fillStyle='#62535d';c.fill(piers);stroke(c,piers,'#c7ac87',1.05);
        stroke(c,gates,'#e1ba7d',1.55);stroke(c,lintel,'#f3d9a1',.9);
        c.restore();
    };
}
