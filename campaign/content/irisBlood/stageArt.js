// Static, local background plates. A scene loads only its own painting;
// the two throne-room interludes share a single closer view.
const plates = Object.freeze({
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
