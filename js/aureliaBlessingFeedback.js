import { enqueueResultFloatText } from './floatTexts.js';

export function presentAureliaBlessingGain(point,{state,broadcast=true}={}) {
    if (!point) return;
    const {x,y,q,r}=point;
    for (const stat of ['attack','defense']) {
        enqueueResultFloatText({result:'statIncreased',stat,before:0,after:1,x,y,q,r},{gs:state,broadcast});
    }
}
