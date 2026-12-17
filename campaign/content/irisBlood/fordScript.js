export const fordBrief = '辎重场的火烧了半夜，南岸那段熟悉的集合号，最后还是变成了炮声。';

export const fordDawn = {
    scene: 'iris-ford-dawn', title: '伊瑟无渡', subtitle: '第三幕 · 我心如火',
    beats: [
        { wide: true, text: '天将亮未亮，辎重场的余火还在噼啪作响。提图斯满脸烟灰，咬着牙把压在翻车底下的马库斯硬生生拖了出来。' },
        { name: '马库斯', direction: '（咳出一口呛烟，声音嘶哑）', text: '……刚才南岸吹的，是不是维克关那段号？', quiet: true },
        { name: '提图斯', direction: '（手顿了一下，没抬头）', text: '是。我回了他一声。', quiet: true },
        { name: '提图斯', text: '可雾散的时候，我看到对面阵地上立起来的全是摄政府的紫色军旗。', quiet: true },
        { name: '马库斯', direction: '（撑着车辕起身，望向河面）', text: '鲁弗斯……他连桥都炸了？', quiet: true },
        { name: '提图斯', text: '第一轮炮就砸在桥墩上。西边的大军也压进旧营了——百夫长，西岸回不去了。' },
        { name: '阿德里安', direction: '（从残墙后大步走来，披风焦了一角）', text: '东北面河湾里，还有三盏灯。', enter: ['阿德里安'] },
        { name: '提图斯', direction: '（猛地抬头）', text: '三盏红灯——是妮娅！她说好了撑到天亮，她没走！' },
        { name: '马库斯', text: '收拢活人，能走的扶着伤员！辎重全丢了，一个活口也不许落下——往货运码头杀出去！' }
    ]
};

export const fordLines = {
    window: [{
        cut: 'ford-castoff-window', name: '妮娅', portrait: '妮娅',
        text: '退潮太快，再过十轮浅滩就要露桩！马库斯，我把船顶在码头——带陛下杀过来，台阶我替你们守着！'
    }],
    fire: [
        {
            cut: 'ford-first-fire', name: '鲁弗斯', portrait: '停滞者',
            text: '听见那段旧号就急着回号？提图斯，维克关那回我救你下崖，可不是白救的。'
        },
        {
            cut: 'ford-first-fire-2', name: '马库斯',
            text: '鲁弗斯！你拿旧号引我们钻口袋——塞维鲁究竟许了你什么？！'
        },
        {
            cut: 'ford-first-fire-3', name: '鲁弗斯', portrait: '停滞者',
            direction: '（压低声音冷笑，随即扬声传令）',
            text: '爵位，还有我手下这支骑兵团的编制。——炮兵听令！对岸是盗用王旗的叛党，盯死北岸公路，一个也别放走！'
        }
    ],
    late: [{
        cut: 'ford-last-three', name: '妮娅', portrait: '妮娅',
        text: '只剩三轮了！船底已经在刮沙——马库斯，能看见我的灯就拼命往东冲，千万别停！'
    }],
    intercept: [
        {
            cut: 'ford-cutoff', name: '鲁弗斯', portrait: '停滞者',
            text: '真以为妮娅那几条破船能接走你们？东边路口的伏兵——给我堵死码头！'
        },
        {
            cut: 'ford-cutoff-2', name: '马库斯',
            text: '山口杀出紫旗伏兵了！别被截断，全力撕开缺口冲向码头！'
        }
    ]
};

export function fordQuayFarewell({ cutoff }) {
    return {
        title:'货运码头', scene:'battle', beats:[
            {cut:'ford-quay-arrival',name:'妮娅',portrait:'妮娅',
                text:'陛下已经进舱了！水太浅，船随时要搁浅——马库斯，最后一根缆绳在这儿，快上来！'},
            {cut:'ford-quay-pressure',text:cutoff
                ? '前锋虽已击退，西岸的紫骑仍像潮水般漫过坡顶。'
                : '西岸的紫骑已经漫过坡顶，马蹄声震得码头木桩直颤。'},
            {cut:'ford-quay-reach',name:'马库斯',text:'你先上！抓紧舷板，我垫后！'},
            {cut:'ford-quay-refusal',name:'提图斯',text:'百夫长，缆绳缠在桩上，船上砍不断——得有人留在岸上拦住石阶！'},
            {cut:'ford-quay-pull',name:'马库斯',text:'提图斯！你连左手都使不上劲，拿什么拦骑兵？！给我上来！'},
            {cut:'ford-quay-stay',name:'提图斯',direction:'（笑了一下，像在操场那回一样）',
                text:'传令用腿，百夫长……可这一回，我不想再跑了。',quiet:true},
            {cut:'ford-quay-oath-medal',text:'（他把沾着血和江水的【鸢尾花誓章】按进马库斯掌心。第二枚朱印早已被水泡淡，只剩半圈残痕。）'},
            {cut:'ford-quay-goodbye',name:'提图斯',
                text:'当初出王都那夜，您让我走在前头。……这回，换我替您守着后头。',quiet:true},
            {cut:'ford-quay-cut-rope',silent:true},
            {cut:'ford-quay-oath',name:'提图斯',text:'把陛下带去佩特拉！——「奥雷利亚亦不负于我」，这半句，您替我们讨回来！'},
            {cut:'ford-quay-call',name:'马库斯',text:'提图斯——！！'},
            {cut:'ford-quay-stairs',text:'提图斯没有回头，握紧残剑，迎着马队踏上了石阶。',departed:['提图斯']}
        ]
    };
}

export function fordDeparture() {
    return {
        scene:'iris-ford-departure', title:'离岸', subtitle:'伊瑟渡 · 货运码头',
        beats:[
            {cut:'ford-river-silence',wide:true,
                text:'撤离船滑过河弯，江水被两岸火光映得通红。马库斯低头看着掌心那枚冰凉的誓章，很久没有松开手。'}
        ]
    };
}
