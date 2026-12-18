export const fordBrief = '辎重场的火烧了半夜，南岸那段熟悉的集合号，最后还是变成了炮声。';

export const fordDawn = {
    scene: 'iris-ford-dawn', title: '伊瑟无渡', subtitle: '第三幕 · 我心如火',
    beats: [
        { wide: true, text: '天将亮未亮，辎重场的余火还在噼啪作响。提图斯满脸烟灰，咬牙把压在翻车底下的马库斯拖了出来。' },
        { name: '马库斯', direction: '（咳出一口呛烟，声音嘶哑）', text: '……刚才那段号，是维克关那段？', quiet: true },
        { name: '提图斯', direction: '（手顿了顿，没抬头）', text: '是。我回了他一声。', quiet: true },
        { name: '提图斯', text: '可雾散的时候，我看到对面阵地上立起来的全是摄政府的紫色军旗。', quiet: true },
        { name: '马库斯', direction: '（撑着车辕起身，望向河面）', text: '……桥呢？', quiet: true },
        { name: '提图斯', text: '第一轮炮就砸塌了。西边也压过来了——百夫长，退不回西岸了。' },
        { name: '阿德里安', direction: '（从残墙后走出，披风焦了一角）', text: '东北边，还有三盏灯。', enter: ['阿德里安'] },
        { name: '提图斯', direction: '（猛地抬头）', text: '三盏红灯——妮娅没走！' },
        { name: '马库斯', text: '丢车，带上伤员！往货运码头杀出去！' }
    ]
};

export const fordLines = {
    window: [{
        cut: 'ford-castoff-window', name: '妮娅', portrait: '妮娅',
        text: '退潮太快，再过十轮浅滩就露桩了！马库斯，带陛下杀过来，台阶我替你们守着！'
    }],
    fire: [
        {
            cut: 'ford-first-fire', name: '鲁弗斯', portrait: '停滞者',
            text: '听见旧号就急着回？提图斯，维克关那回下崖，我可不是白救你的。'
        },
        {
            cut: 'ford-first-fire-2', name: '马库斯',
            text: '鲁弗斯！塞维鲁究竟许了你什么？！'
        },
        {
            cut: 'ford-first-fire-3', name: '鲁弗斯', portrait: '停滞者',
            direction: '（压低声音冷笑，随即扬声传令）',
            text: '爵位，还有我这支骑兵团。——炮兵听令！对岸是盗用王旗的叛党，盯死北岸公路，一个也别放走！'
        }
    ],
    late: [{
        cut: 'ford-last-three', name: '妮娅', portrait: '妮娅',
        text: '只剩三轮！船底都在刮沙了——看见灯就拼命往东冲，别停！'
    }],
    intercept: [
        {
            cut: 'ford-cutoff', name: '鲁弗斯', portrait: '停滞者',
            text: '真以为几条破船能接走你们？东边路口的伏兵——堵死码头！'
        },
        {
            cut: 'ford-cutoff-2', name: '马库斯',
            text: '山口杀出伏兵了！撕开他们，别被截断！'
        }
    ]
};

export function fordQuayFarewell({ cutoff }) {
    return {
        title: '货运码头', scene: 'battle', beats: [
            {
                cut: 'ford-quay-arrival', name: '妮娅', portrait: '妮娅',
                text: '陛下进舱了！水太浅，就剩最后一条缆绳——马库斯，快上来！'
            },
            {
                cut: 'ford-quay-pressure', text: cutoff
                    ? '前锋虽退，西岸的紫骑仍漫过了坡顶。'
                    : '西岸的紫骑已经漫过坡顶，马蹄声震得木桩直颤。'
            },
            { cut: 'ford-quay-reach', name: '马库斯', text: '你先上！我垫后！' },
            { cut: 'ford-quay-refusal', name: '提图斯', text: '缆绳缠死了，船上砍不断！石阶得有人拦着！' },
            { cut: 'ford-quay-pull', name: '马库斯', text: '你左手都抬不起来，拦什么拦？！上来！' },
            {
                cut: 'ford-quay-stay', name: '提图斯', direction: '（笑了一下，像在操场那回一样）',
                text: '传令用腿，百夫长……可这一回，我不想跑了。', quiet: true
            },
            { cut: 'ford-quay-oath-medal', text: '（他把沾着血和江水的【鸢尾花誓章】按进马库斯掌心。第二枚朱印已被水泡淡，只剩半圈残痕。）' },
            {
                cut: 'ford-quay-goodbye', name: '提图斯',
                text: '出王都那夜，您让我走在前头。……这回换我殿后。', quiet: true
            },
            { cut: 'ford-quay-cut-rope', silent: true },
            { cut: 'ford-quay-oath', name: '提图斯', text: '带陛下回佩特拉！——「奥雷利亚亦不负于我」，这半句，您替我们讨回来！' },
            { cut: 'ford-quay-call', name: '马库斯', text: '提图斯——！！' },
            { cut: 'ford-quay-stairs', text: '提图斯没有回头，握紧残剑，迎着马队踏上了石阶。', departed: ['提图斯'] }
        ]
    };
}

export function fordDeparture() {
    return {
        scene: 'iris-ford-departure', title: '离岸', subtitle: '伊瑟渡 · 货运码头',
        beats: [
            {
                cut: 'ford-river-silence', wide: true,
                text: '撤离船滑过河弯，江水被两岸火光映得通红。马库斯低头看着掌心那枚冰凉的誓章，很久没有松开手。'
            }
        ]
    };
}
