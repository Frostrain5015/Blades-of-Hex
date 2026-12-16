// Static, local background plates. A scene loads only its own painting;
// the two throne-room interludes share a single closer view.
const plates = Object.freeze({
    'drill-dawn': '晨曦中的陆军操场，排水沟对面的中旗正在迎风招展',
    'drill-oath': '正午，操场看台上升起红色的先锋旗',
    'drill-night': '西营的军帐里，油灯照着密封的军令',
    'iris-ford-dawn': '伊瑟河北岸的辎重场在黎明余火中，旧营东面仍有退路',
    'iris-ford-departure': '伊瑟渡最后一条撤离船从货运码头离岸',
    'griffin-gate': '天将亮，狮鹫门紧闭，边门里透出一线灯光',
    'griffin-steps': '狮鹫门已经敞开，晨光落在门楼的石阶上',
    'griffin-crossing': '拱门后的街道岔向两侧，左通内城岗哨，右下南港',
    palace: '拂晓前的王座厅，御座右侧摆着一把紫绒高背椅',
    throne: '紫色王旗下的御阶与空王座',
    dawn: '晨光穿过破损的彩窗，王座右侧已空无一物',
    investiture: '雪后的宫前广场与白色纪念碑',
    tomb: '黄昏的北郊墓园，远处是阿克罗斯的城垛'
});

export function stageArt(scene) {
    if (!Object.hasOwn(plates, scene)) return null;
    const image = document.createElement('img');
    image.className = 'stage-art';
    image.src = './img/campaign/iris-blood/' + scene + '.webp';
    image.alt = plates[scene];
    image.draggable = false;
    image.fetchPriority = 'high';
    return image;
}
