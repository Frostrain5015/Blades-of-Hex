// 从实机关卡导出中文剧本。按戏剧顺序排场，支线在游戏中可以交错触发。
import { writeFile } from 'node:fs/promises';
import chronicle from '../campaign/content/bloodIris/chronicle.js';

const scenes = [
    {
        muster: '领饷人',
        choose: '提图斯出列',
        stand: '在木桩左侧站定',
        strike: '第一击',
        turnabout: '两面旗倒下之后',
        visit_pay: '支线 · 饷房',
        checked: '两翼验旗',
        signed: '六个人，第七个手印'
    },
    {
        order: '驿道上',
        visit_receipt: '支线 · 北村',
        let_pass: '交涉 · 无人伤亡时出示路凭',
        too_late: '冲突 · 巡队出现伤亡',
        survivor: '冲突 · 路障失守',
        cleared: '看清旗角',
        crossing: '粮车抵岸',
        depot: '峡口易手',
        return: '回执'
    },
    {
        field: '扎营前半日',
        answer_titus: '提图斯迎上骑队',
        answer_nia: '妮娅与林边步队',
        answer_elian: '艾利安绕到南滩',
        visit_slate: '支线 · 北坡观测',
        horn: '换防号',
        raid: '西营告急',
        visit_relay: '支线 · 学员报信',
        camp: '两营都在'
    },
    {
        sealed: '佩特拉城内',
        burn_tax_register: '税库',
        burn_garrison_roll: '军籍处',
        burn_family_letters: '往来函室',
        light_north_beacon: '北烽火',
        light_south_beacon: '南烽火',
        wave_3: '第三轮',
        wave_5: '第五轮',
        wave_7: '第七轮',
        boats: '支线 · 船户离开',
        east: '三处档案与两座烽火台',
        out: '伊蕾妮进密道',
        wave_9: '第九轮',
        light: '卡托回城'
    },
    {
        breach: '第三十七天，城外',
        visit_granary: '支线 · 北坡粮仓',
        visit_payment: '支线 · 南市兑付',
        through: '西门失守',
        town_taken: '主城易手',
        sally: '东堡，卡托现身',
        last_order: '六成生命 · 最后一令',
        refusal: '两成生命 · 特使到来',
        silk: '分支 · 赶在封厅前',
        white_ash: '分支 · 封厅后'
    },
    {
        night: '凯旋当晚',
        visit_wine: '西街酒棚',
        visit_stage: '东看台',
        family: '支线 · 团聚',
        clear: '支线 · 撤棚时仍未团聚',
        posted_west: '西街口',
        posted_south: '南街口',
        posted_east: '东街口',
        surge: '两处有人值守，父女仍未团聚',
        still: '同时封住三口',
        find_stable: '马厩',
        find_postern: '侧门',
        find_mud: '泥滩',
        testimony: '三份笔记',
        statement: '裁缝的要求',
        hunt: '宫门交卷'
    },
    {
        fog: '林中旧营',
        read_west: '西路',
        read_south: '南路',
        read_east: '东路',
        visit_arrow: '支线 · 歪树',
        sound: '五队会合',
        postern: '回声 · 查过王宫侧门',
        false: '误判 · 西北号声',
        answer: '东边的值更人',
        soup: '返程甲 · 林屋',
        rush: '返程乙 · 山坳',
        roll: '点名'
    },
    {
        print: '雪线',
        find_roster: '驿站的名册',
        find_seal: '渡口的空匣',
        find_strap: '火塘的系带',
        thin: '第八轮 · 风起',
        two: '查过两处',
        hill: '哨屋集结',
        enough: '三件凭据',
        doubt: '北岗 · 改报',
        copy: '东岗 · 照抄'
    },
    {
        door: '猎宫起火',
        draw_well: '西井',
        draw_pool: '东池',
        smoke: '第五轮 · 烟',
        visit_copied_codex: '支线 · 侧厅私录',
        roof: '错过私录 · 第九轮塌顶',
        sluice: '两闸齐开',
        threshold: '正厅失守',
        silk: '回声 · 帛书与私录都在手',
        straps: '回声 · 火塘的铜环',
        fire: '阿格里乌斯反扑',
        yield: '停手',
        roster: '回声 · 旧名册',
        seal: '回声 · 半张纸',
        king: '门后的人'
    },
    {
        remember: '三年前，封宫之夜',
        blood: '泣血',
        gap: '门廊的缺口',
        visit_watch: '支线 · 值更簿',
        via_north: '北门 · 调防',
        via_south: '南门 · 救人',
        held: '正门仍在近卫手中',
        king: '交玺',
        silence: '三人离场，回到猎宫'
    },
    {
        ford: '过河以前',
        north_door: '回声 · 曾选北门',
        south_door: '回声 · 曾选南门',
        account: '回声 · 未能与巡队谈和',
        visit_north: '北岸 · 抄本',
        join_north: '北岸归队',
        visit_south: '南岸 · 联署',
        join_south: '南岸归队',
        passage: '首份承诺',
        west_bridge: '北桥过河',
        west_ford: '南滩过河',
        two_flags: '西城点名'
    },
    {
        horn: '当年秋操',
        visit_key: '支线 · 北库的钥匙',
        both: '同时控制两翼',
        forward: '前堡归我',
        place: '炮队长入壕',
        reverse: '东城易手',
        lesson: '裁判的笔记'
    },
    {
        opening_at_the_gate: '城门内外',
        north_tower_falls: '北塔倒下',
        south_tower_falls: '南塔倒下',
        take_north_powder: '北库',
        take_south_axles: '南库',
        both_towers_silent: '双塔沉默',
        forward_city_captured: '前堡',
        forward_assault_ready: '进外城',
        purple_wave_1: '第三轮',
        purple_wave_2: '第五轮',
        purple_wave_3: '第七轮',
        purple_wave_4: '第九轮',
        covered: '守住西营',
        exposed: '西营无人接车',
        purple_wave_5: '第十一轮',
        gate_breached: '城门失守',
        brothers_cross_blades: '旧友第一次交手',
        varo_counterstroke: '瓦罗反冲',
        varo_reaches_threshold: '瓦罗停手',
        badge_recovered: '接过誓章',
        spare_varo: '北内门 · 留医官',
        pursue_varo: '南旗门 · 追击'
    },
    {
        rain: '窗台的花',
        spared: '回声 · 瓦罗活着',
        chased: '回声 · 瓦罗已死',
        free_mill: '北街磨坊',
        save_mill: '磨坊主进棚',
        smoke_mill: '磨坊仍未解围',
        free_loom: '南街染坊',
        save_loom: '染坊主进棚',
        smoke_loom: '染坊仍未解围',
        both: '两户人家',
        visit_truce: '支线 · 收降',
        flower: '国王敲钟'
    },
    {
        rain: '谁来开门',
        visit_pay: '支线 · 南库发饷',
        cross: '外廷台阶',
        open_records: '北侧 · 公开',
        seal_records: '南侧 · 封存',
        visit_box: '支线 · 北书房',
        support_arrears: '合卷 · 逾期',
        hall: '王座厅',
        wages: '七成生命 · 若仍欠饷',
        final_guard: '四成生命 · 最后一班守军',
        last_word: '一成生命 · 马库斯的口供',
        council: '结局一 · 让王冠承担重量',
        threshold: '结局二 · 门前'
    }
];

const paragraphs = [
    '# 染血的鸢尾花 · 全剧本',
    '[关卡设计、人物与结局条件](../campaign/content/bloodIris/chronicle.md)　|　[实机脚本目录](../campaign/content/bloodIris/chronicle.js)',
    '本稿按场次汇集对白、旁白、战场提示和两种结局。各关支线可交错发生，互斥场次在此并列。文末附五份案卷的口述。'
];
let lines = 0;
for (const level of chronicle.scenarios) {
    const { config } = await level.load();
    const headings = scenes[level.order - 1];
    const cues = new Map(config.triggers.filter(t => t.do.some(a => a.kind === 'showStep')).map(t => [t.id, t]));
    if (level.chapter !== chronicle.scenarios[level.order - 2]?.chapter)
        paragraphs.push('## 第' + '一二三四'[level.chapter - 1] + '章　' + level.chapterTitle);
    paragraphs.push(
        '### ' + level.label + '　' + level.title,
        '*' +
            level.theme +
            '　·　约 ' +
            level.minutes +
            ' 分钟　·　' +
            (config.turnLimit ? config.turnLimit + ' 轮内' : '无回合上限') +
            '*'
    );
    const { story, mission, caution } = config.intro.briefing;
    paragraphs.push('#### 战前简报', story, '**本关任务**　' + mission, '**提醒**　' + caution);
    for (const [id, title] of Object.entries(headings)) {
        const cue = cues.get(id);
        if (!cue) throw Error(level.id + ' missing ' + id);
        cues.delete(id);
        const steps = cue.do.filter(a => a.kind === 'showStep');
        paragraphs.push('#### ' + title);
        for (const step of steps) {
            lines++;
            paragraphs.push(step.speaker?.name ? '**' + step.speaker.name + '**　' + step.text : '*' + step.text + '*');
        }
        const result = config.triggers.find(t => t.id === 'finish_' + id)?.do.find(a => a.kind === 'endScenario');
        if (result) paragraphs.push('> ' + result.ending);
    }
    if (cues.size) throw Error('未编排的场次 ' + [...cues.keys()].join(', '));
    paragraphs.push('#### 任务指引');
    for (const task of Object.values(config.objectives)) {
        paragraphs.push('**' + (task.main ? '主线' : '可选') + ' · ' + task.title + '**　' + task.detail);
    }
    const item = config.collectibles[0];
    paragraphs.push(
        '**遗物 · ' + item.name + '**　' + item.description,
        '**加星条件**　' + config.optionalObjectives.map(o => o.text).join('　／　')
    );
}
paragraphs.push('## 附录　五份口述');
for (const d of chronicle.dossiers) paragraphs.push('### ' + d.name, d.testimony);
paragraphs.push('---', '剧本与关卡共用对白。修改后运行 `node tools/export-blood-iris.mjs` 更新本文。');
await writeFile(new URL('../docs/染血的鸢尾花·全剧本.md', import.meta.url), paragraphs.join('\n\n') + '\n');
console.log(chronicle.scenarios.length + ' 关，' + lines + ' 段对白与旁白。');
