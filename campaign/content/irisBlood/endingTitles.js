import { animate, delay } from './sequence.js';
import { playEndingArms } from './endingArms.js';

const TITLES = [
    { text:'染血的鸢尾花', hold:1650 },
    { text:'全剧终', hold:1150 }
];

// Keep the ending black until the campaign controller replaces the document.
export async function playEndingTitles({signal,reduced=false}) {
    if (signal.aborted) return;
    const host=document.createElement('div');
    host.className='iris-theatre';
    host.dataset.scene='ending';
    host.style.cssText='position:fixed;inset:0;z-index:2147483645;background:#000';
    const root=host.attachShadow({mode:'open'});
    root.innerHTML=`<style>
      main { display:grid; place-items:center; height:100%; padding:0 16px; box-sizing:border-box }
      h1 { margin:0; text-align:center; color:#f0d398; opacity:0; letter-spacing:.16em; padding-inline-start:.16em;
           font:500 clamp(28px,6vw,72px)/1.35 var(--font-cn-serif,"Noto Serif SC","Songti SC",SimSun,serif) }
      h1[data-card="end"] { font-size:clamp(22px,4vw,44px); letter-spacing:.32em; padding-inline-start:.32em }
    </style><main><h1 aria-live="polite" aria-atomic="true"></h1></main>`;
    const title=root.querySelector('h1');
    function blockKeys(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
    signal.addEventListener('abort',()=>{
        host.remove();
        window.removeEventListener('keydown',blockKeys,true);
    },{once:true});
    window.addEventListener('keydown',blockKeys,true);
    document.body.append(host);
    const fade=async (from,to,ms)=>{
        if (reduced) { title.style.opacity=String(to); return; }
        await animate(ms,t=>{
            const p=t/ms;
            title.style.opacity=String(from+(to-from)*p*p*(3-2*p));
        },signal);
    };
    await delay(reduced ? 90 : 420,signal);
    for (const [i,card] of TITLES.entries()) {
        if (signal.aborted) return;
        title.dataset.card=i===0 ? 'title' : 'end';
        title.textContent=card.text;
        await fade(0,1,1100);
        await delay(reduced ? 750 : card.hold,signal);
        await fade(1,0,1050);
        await delay(reduced ? 100 : 460,signal);
    }
    if (signal.aborted) return;
    title.closest('main').remove();
    await playEndingArms({root,signal,reduced});
}
