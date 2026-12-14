import { AURELIA_EMBLEM, AURELIA_EMBLEM_FONT } from '../../../js/unitBadgeRenderer.js';

// Vector scenery occupies the upstage half of the proscenium. All moving
// props are separate groups, so the script can cue them without reloading art.
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const cross = '<path fill="url(#silver)" stroke="#404556" stroke-width="2" d="M-11-34H11L7-7 34-11V11L7 7 11 34H-11L-7 7 -34 11V-11L-7-7Z"/><circle r="7" fill="#777d89" stroke="#f8f6df"/>';
const iris = `<path d="M0 0Q28 55 96 53" fill="none" stroke="#97a185" stroke-width="4"/>
    <path d="M0 0Q57-3 15-24Q-7-68-10-12Q-52-43-32-3Q-69 27 0 0Q20 46 34 21Z" fill="#fffbed" stroke="#c3bbc0" stroke-width="2"/>
    <path d="M-3 1L12-18 5-1 24 6 3 6Z" fill="#e1ae6d"/>`;

function palace() {
    return `<path fill="#161927" d="M0 0H1200V700H0Z"/>
    <g id="gallery">${repeat(9, i => `<g transform="translate(${i * 148} 0)">
        <path d="M-58 351V151Q-58 74 0 18Q58 74 58 151V351Z" fill="url(#glass)" stroke="#655d58" stroke-width="10"/>
        <path d="M-58 290L58 125M-58 125L58 290M0 18V351M-58 209H58M-58 303H58M-58 118H58" stroke="#2c3445" stroke-width="6"/>
        <path d="M0 70L31 119 0 167-31 119Z" stroke="#e0b988" stroke-width="3" fill="#96445c"/>
        <circle cy="119" r="13" fill="#ffc585"/><path d="M-64 395V104Q-39 4 0-23Q39 4 63 104V395" fill="none" stroke="#141726" stroke-width="28"/>
        <g transform="translate(74 0)"><path d="M-20 0H20L14 378H-14Z" fill="url(#bronze)"/>
        <path d="M-26 60H26V85H-26ZM-25 342H25V385H-25Z" fill="#403b41" stroke="#b69459" stroke-width="3"/></g></g>`)}</g>
    <path fill="url(#marble)" d="M0 365H1200V700H0Z"/>
    <g stroke="#c4b8aa" stroke-opacity=".27">${repeat(27,i=>`<path d="M600 325L${i*144-1270} 740"/>`)}
        ${repeat(10,i=>`<path d="M0 ${380+3*i*i}h1200"/>`)}</g>
    ${repeat(6,i=>`<path d="M${310+i*30} ${458-i*16}h${580-i*60}v17H${310+i*30}Z" fill="#31303c" stroke="#857a71" stroke-width="2"/>`)}
    <path d="M510 365H690L795 700H405Z" fill="#693453" stroke="#c09857" stroke-width="4"/>
    <g transform="translate(589 354)">
        <path d="M-75 0V-211L-52-186L-21-215L0-249L21-215L52-186L75-211V0Z" fill="url(#bronze)" stroke="#d3b370" stroke-width="5"/>
        <path d="M-54-12V-161L0-202 54-161V-12Z" fill="#653348" stroke="#af986c" stroke-width="5"/>
        <text y="-113" font-size="63" text-anchor="middle" fill="#efcf89" font-family="${AURELIA_EMBLEM_FONT}">${AURELIA_EMBLEM}</text>
        <path d="M-85-60H85V-42H-85ZM-84 0H84V20H-84Z" fill="url(#bronze)" stroke="#d3b370" stroke-width="3"/></g>
    <g id="chair"><path d="M703 386V222Q747 163 791 222V386ZM696 329H798V343H696Z" fill="#43275b" stroke="#c5a268" stroke-width="7"/>
        <path d="M713 239L781 320M781 239L713 320" stroke="#7b568b" stroke-width="4"/></g>
    <g id="banners">${[235,965].map(x=>`<g transform="translate(${x} -25)"><path d="M-59 0H59V350L0 315-59 350Z" stroke="#bda469" stroke-width="8" fill="#44205b"/><text y="235" text-anchor="middle" fill="#bf7be1" font-size="95" font-family="${AURELIA_EMBLEM_FONT}">${AURELIA_EMBLEM}</text></g>`).join('')}</g>
    <path id="ray" d="M180-10L326-10L1050 510L530 474Z" fill="url(#sun)"/>
    <g id="torches">${repeat(2,i=>repeat(50,j=>`<ellipse cx="${i*1060+12+(j%10)*12}" cy="${242+Math.floor(j/10)*23}" rx="4" ry="9" fill="#ffb041"/>`))}</g>
    <g id="brokenGlass" fill="none" stroke="#26293c" stroke-width="4">
        <path d="M296 38l4 55-16 40 28 26-51 64 42 13-38 42 4 70M305 180l32 21-10 34M259 224l-12-47"/>
        <path d="M947 155l-45 54 28 49-33 10-25 46 27 33M930 258l6 54"/>
    </g>
    <g id="letter">
        <path d="M464 138L736 128 748 374 457 382Z" fill="#ecdcba" stroke="#a57744" stroke-width="6"/>
        <path d="M476 147L725 139 735 363 470 370Z" fill="none" stroke="#a57744" stroke-width="2"/>
        <g fill="#4a2d28" font-size="21" text-anchor="middle" style="text-shadow:none">
            <text x="600" y="185" font-size="25">枢密清剿令</text>
            <text x="600" y="236">命鲁弗斯所部</text><text x="600" y="265">改隶德西穆斯，</text>
            <text x="600" y="294">封闭伊瑟渡，格杀勿论</text>
            <circle cx="681" cy="334" r="20" fill="#762624"/><text x="681" y="342" fill="#e1b990" font-family="${AURELIA_EMBLEM_FONT}">${AURELIA_EMBLEM}</text>
        </g>
    </g>
    <g id="bloodOath" transform="translate(593 317) rotate(-17)">
        <path d="M-65-57H67L84 47-68 58Z" stroke="#9e794e" stroke-width="4" fill="#d9b685"/>
        <circle r="49" fill="url(#bronze)" stroke="#d3b075" stroke-width="5"/>
        <text y="17" font-size="56" text-anchor="middle" fill="#ffe2a5" font-family="${AURELIA_EMBLEM_FONT}">${AURELIA_EMBLEM}</text>
        <path d="M-43-56L-17-33-36 11-27 53-61 63-64-17Z" fill="#632722" opacity=".8"/>
    </g>
    <g id="regentStaff"><path d="M730 140V351" stroke="url(#bronze)" stroke-width="10"/>
        <text x="730" y="155" fill="#ffd685" font-size="58" text-anchor="middle" font-family="${AURELIA_EMBLEM_FONT}">${AURELIA_EMBLEM}</text></g>
    <g id="sword"><path d="M365 432L691 213 654 253 379 447Z" fill="url(#silver)" stroke="#ebdfc9" stroke-width="3"/>
        <path d="M346 400L409 476M375 437L318 478" stroke="#ad8053" stroke-width="10" stroke-linecap="round"/></g>
    <g id="gates" fill="url(#bronze)" stroke="#231c25" stroke-width="8">
        <path d="M0 0H330V580H0Z"/><path d="M1200 0H870V580H1200Z"/>
    </g>
    <g id="runes">${repeat(15,i=>`<text x="${210+i*55}" y="426" font-size="39" fill="#e8b3ff" font-family="${AURELIA_EMBLEM_FONT}">${AURELIA_EMBLEM}</text>`)}</g>`;
}

function investiture() {
    return `<path fill="url(#winter)" d="M0 0H1200V700H0Z"/>
    ${repeat(2,i=>`<g transform="translate(${1200*i} 0) scale(${i?-1:1} 1)">${repeat(7,j=>`<path d="M${j*68} 400v-${245-j*17}l34-63 34 63V400" fill="#5a6170" stroke="#e8eeed" stroke-width="6"/>`)}</g>`)}
    <path fill="#e2e4df" d="M0 305L1200 303V700H0Z"/>
    ${repeat(12,i=>repeat(30,j=>`<g transform="translate(${j<15?16+j*29:800+(j-15)*29} ${(i<6?310:340)+i*14})"><path d="M-11 0Q0-8 11 0L14 35H-14Z" fill="${i%2?'#475069':'#343847'}"/><circle r="7" cy="-7" fill="#282d3c"/><path d="M-8-7H8" stroke="#d7bb8d" stroke-width="3"/></g>`))}
    <path d="M535 408L563 111 600 38 638 111 666 408Z" fill="#faf8ef" stroke="#b9bdbe" stroke-width="4"/>
    <path d="M600 38L638 111 666 408H600Z" fill="#c6ced2"/>
    <path d="M511 402H690V427H511Z" fill="#e7e8e1"/><path d="M472 376L677 440" stroke="#564634" stroke-width="9"/>
    <path d="M484 377L496 311 520 331 541 315 580 368 620 374 618 417Z" fill="#593547"/>
    <g id="oath" style="text-shadow:none">
        <path d="M375 114L425 119 643 111 813 115 828 410 358 411Z" fill="#5a3323" opacity=".33"/>
        <path d="M385 138L578 129 652 141 817 133 827 245 815 387 736 398 599 390 379 399 368 207Z" fill="#e1c59a" stroke="#a57c56" stroke-width="7"/>
        <path d="M386 158L561 147 604 178 702 161 814 173M374 260L489 266 517 248M735 195L739 294" stroke="#a3895c" stroke-width="2" opacity=".45" fill="none"/>
        <path d="M387 221L405 183 423 207 405 260 454 299 433 323 415 315 418 361 397 379Z" fill="#61322a" opacity=".62"/>
        <circle cx="574" cy="177" r="7" fill="#643226" opacity=".5"/>
        <text x="600" y="221" text-anchor="middle" fill="#54351f" font-size="23">我效忠奥雷利亚</text>
        <text x="600" y="257" text-anchor="middle" fill="#54351f" font-size="30">奥雷利亚亦不负于我</text>
        ${[460,600,740].map((x,i)=>`<g id="seal${i}" transform="translate(${x} 327) rotate(${i===0?18:-12})">${repeat(9,k=>`<ellipse rx="${26-k*2.7}" ry="${35-k*3.6}" fill="none" stroke="${i===2?'#b82e20':'#653329'}" stroke-width="2.1"/>`)}</g>`).join('')}
        <path id="slash" d="M550 363L656 280 593 340Z" fill="#3c2a22"/>
    </g>
    <g id="medals"><path d="M430 300H770L744 410H456Z" fill="#192d56" stroke="#bfa466" stroke-width="4"/>
        <g id="medal1" transform="translate(526 353)">${cross}</g><g id="medal2" transform="translate(674 353)">${cross}</g></g>
    <g id="petals">${repeat(52,i=>`<ellipse cx="${(i*139)%1200}" cy="${(i*103)%485}" rx="5" ry="9" transform="rotate(${i*103} ${(i*139)%1200} ${(i*103)%485})" fill="${i%3?'#fff5dc':'#e7bbc0'}"/>`)}</g>
    <g id="whiteflower" transform="translate(505 280)">${iris}</g>`;
}

function tomb() {
    return `<path fill="url(#dusk)" d="M0 0H1200V700H0Z"/><circle cx="860" cy="228" r="71" fill="#fff1ba"/>
    <path d="M0 198Q280 196 510 262T1200 212V700H0Z" fill="#886661"/>
    ${repeat(20,i=>`<path d="M${i*61} 303v-${i%4?30:70}h13v9h13v-9h13v9h13v-9h10v70" fill="#594b52"/>`)}
    <path d="M0 265Q350 292 610 330T1200 281V700H0Z" fill="#303336"/>
    ${repeat(23,i=>`<path d="M${i*56} ${337+Math.sin(i)*17}l2-48q19-16 38 0v48" fill="#605e5a"/>`)}
    ${[65,145,1020,1085,1160].map((x,i)=>`<path d="M${x} ${375+i*17}q-84-30 0-340q89 310 0 340" fill="#23262d"/>`).join('')}
    <path d="M0 338L750 365L1200 288V700H0Z" fill="#202528"/>
    <g id="grass">${repeat(190,i=>`<path d="M${(i*293)%1200} ${375+(i*29)%124}l${7+i%9}-${11+i%15}" stroke="#aa8a6c" stroke-width="2"/>`)}</g>
    <g id="stone"><path d="M529 438L543 196Q645 136 747 196L765 438Z" fill="url(#stone)" stroke="#a4987f" stroke-width="4"/>
        <path d="M489 421H796L811 456H475Z" fill="#514d4d" stroke="#897864" stroke-width="5"/>
        <text x="646" y="315" text-anchor="middle" font-size="15" fill="#ffecd0">奥雷利亚王国近卫军 · 瓦罗之墓</text>
    </g>
    <g id="flask" transform="translate(507 410) rotate(-26)">
        <path d="M-9-67H9V-47Q43-32 31 16Q3 32-31 16Q-43-32-9-47Z" fill="url(#bronze)" stroke="#cab798" stroke-width="3"/>
        <path d="M-13-67H13V-59H-13ZM-36-16H36V-7H-36Z" fill="#653b31"/>
    </g>
    <g id="cups">${[576,655].map((x,i)=>`<g id="cup${i}" transform="translate(${x} 435)"><path d="M-26-33H26L17 0H-17Z" fill="#ad7252" stroke="#d9aa79" stroke-width="3"/><ellipse rx="23" ry="6" cy="-33" fill="#713846" stroke="#e5b583" stroke-width="2"/></g>`).join('')}</g>
    <g id="flower" transform="translate(732 415) rotate(-23)">${iris}</g>`;
}

export function stageArt(scene) {
    return `<svg class="stage-art" aria-hidden="true" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
    <defs>
      ${Object.entries({
          glass: ['#6c92b6','#afa9ad','#4b537b'], bronze: ['#2b2329','#b79a68','#403340'],
          marble: ['#756f75','#424553','#1d202c'], sun: ['#fff0bb','#ffe6ab','#fffdc0'],
          silver: ['#fcfcfc','#c4c6cf','#fdfbe2'], winter: ['#829eb7','#eff0eb','#aab8ca'],
          dusk: ['#2c2748','#ea9767','#452e3a'], stone: ['#534f50','#79726b','#423e44']
      }).map(([id,colors])=>`<linearGradient id="${id}" ${['bronze','stone','silver'].includes(id)?'':'x2="0" y2="1"'}>${colors.map((c,i)=>`<stop offset="${i*.5}" stop-color="${c}" stop-opacity="${id==='sun'?1-i*.5:1}"/>`).join('')}</linearGradient>`).join('')}
    </defs>
    ${scene === 'tomb' ? tomb() : scene === 'investiture' ? investiture()
        : ['palace','throne','dawn'].includes(scene) ? palace() : ''}
    </svg>`;
}
