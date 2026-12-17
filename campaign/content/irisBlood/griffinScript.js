// 第 14 关《铁花不开》。幕间剧场承载城门对峙与石阶诀别，局内短对白随护盾与战局节点触发。
export const griffinScenes = {
    opening: {
        scene: 'griffin-gate', title: '铁花不开', subtitle: '第五幕 · 阿克罗斯城外',
        beats: [
            { cut:'gate', wide:true, text:'天未破晓，狮鹫门的边门悄悄开了一道缝。两名近卫刚要跟出，被瓦罗挥手拦在门内。' },
            { cut:'cloak', text:'他独自策马出城，解下鞍前那件洗得发白的旧战袍，迎面抛给马库斯。' },
            { cut:'recognition', name:'马库斯', direction:'（接住战袍，手顿了顿）', text:'伊瑟渡那件？……我还当你早扔了。', quiet:true },
            { cut:'winter', name:'瓦罗', text:'补了三回，扔了可惜。当年雪夜合盖一床，哪回天亮我身上还剩半寸布？', quiet:true },
            { cut:'joke', name:'马库斯', direction:'（低头笑了一声）', text:'怪你睡得太死。' },
            { cut:'hope', name:'马库斯', text:'……我就知道，门里站着的是你。', quiet:true },
            { cut:'helmet', text:'（瓦罗没有接腔。他翻身下马，顺手替马库斯正了正盔沿，随即越过他，朝阵后单膝跪地。）' },
            { cut:'salute', name:'瓦罗', text:'近卫军统领瓦罗，恭迎陛下回都。' },
            { cut:'order', name:'阿德里安', direction:'（暗松了一口气）', text:'平身。起闩吧，瓦罗。' },
            { cut:'escort', name:'瓦罗', text:'边门备好了御马。请陛下随臣入宫。' },
            { cut:'army', name:'阿德里安', text:'……我的将士呢？', quiet:true },
            { cut:'outside', name:'瓦罗', text:'请诸军止步城外。' },
            { cut:'danger', name:'马库斯', direction:'（上前半步）', text:'瓦罗，宫里还坐着谁，你我心里清楚。让陛下孤身进去？' },
            { cut:'promise', name:'马库斯', text:'开门吧。近卫卸甲归乡，王国军绝不扰民——我拿项上人头作保。' },
            { cut:'petra', name:'瓦罗', direction:'（抬眼望向他）', text:'麦契门外，你对卡托，也是这么说的。', quiet:true },
            { cut:'snow', name:'马库斯', text:'……那时大雪封山，东征军断了粮。', quiet:true },
            { cut:'winter-order', name:'瓦罗', text:'换我带兵过冬，兴许也会签。' },
            { cut:'deadlock', name:'瓦罗', direction:'（目光越过他，望向远处绵延的旗海）', text:'可你回头看看——王国军、佩特拉、三年血债。' },
            { cut:'city', name:'瓦罗', text:'城门一开，刀出了鞘，你的军令还按得住吗？' },
            { cut:'old-door', name:'阿德里安', direction:'（按住剑柄，声音发冷）', text:'瓦罗。三年前那夜，寝宫外落闩的声音，我听了一整夜。' },
            { cut:'heard', name:'阿德里安', text:'关了我三年还不够——今日狮鹫门前，你还要再落一次闩？' },
            { cut:'answer', name:'瓦罗', direction:'（垂首片刻）', text:'那一道闩，臣欠陛下一命。待城中安稳，瓦罗自去御阶领死。', quiet:true },
            { cut:'line', text:'（瓦罗起身拔剑，剑尖在青石板上一划，火星四溅。）' },
            { cut:'warning', name:'瓦罗', text:'但今日这道门，开不得。老伙计——莫过此线。' },
            { cut:'bolt', wide:true, text:'他翻身上马，再未回头。铁闸轰然合拢，门内落下了重闩。' }
        ]
    },
    breach: {
        scene: 'battle', title: '狮鹫门外郭',
        beats: [
            { cut:'wounded', name:'瓦罗', text:'前排顶住！门洞里的伤兵，从边门撤进来！' },
            { cut:'passage', name:'马库斯', text:'炮兵暂歇三息，让担架过去——谁敢趁机抢门，军法处置！' },
            { cut:'soldier', text:'（最后一副担架入了门洞。边门轻合落锁，城头炮口随即缓缓压低。）' },
            { cut:'cover', name:'瓦罗', direction:'（按住剑柄）', text:'……多谢了。接下来，不必留手。' }
        ]
    },
    outerTaken: {
        scene: 'battle', title: '狮鹫门',
        beats: [
            { cut:'amnesty', name:'阿德里安', text:'传旨——卸甲的近卫一概不究，放他们回家。' },
            { cut:'retreat', name:'瓦罗', text:'还在外头的弟兄，不必白白送命，退回兵营，到我盾后来！' },
            { cut:'plea', name:'马库斯', text:'瓦罗啊瓦罗，这阿克罗斯城眼看已破，你又何苦再撑呢？' },
            { cut:'stand', name:'瓦罗', text:'我还在一步，狮鹫门便不算开。要去王宫，你只能从这儿过去。' }
        ]
    },
    boardClosing: {
        scene: 'battle', title: '狮鹫门 · 破晓',
        beats: [
            { cut:'steps', wide:true, text:'天亮了。主闸缓缓升起，几名卸甲的近卫抬着担架走出兵营，停在石阶前。' },
        ]
    },
    closing: {
        scene: 'griffin-steps', title: '门楼下', subtitle: '狮鹫门 · 破晓',
        beats: [
            { cut:'glance', text:'（马库斯走过去，在他身旁跪下。瓦罗胸甲碎裂，目光仍停在洞开的城门上。）' },
            { cut:'street', name:'瓦罗', text:'外头……怎么这么安静？', quiet:true },
            { cut:'order-kept', name:'马库斯', text:'城里没起火。我说话算话。', quiet:true },
            { cut:'relief', name:'瓦罗', direction:'（轻轻呼出一口气）', text:'……嗯。', quiet:true },
            { cut:'help', text:'（马库斯托住他的后颈，让他靠在膝上，朝阶下低声喊了一句军医。）' },
            { cut:'tell-him', name:'马库斯', text:'撑住。求你了。', quiet:true },
            { cut:'question', name:'瓦罗', text:'方才在城外，陛下问我，听见了没有。', quiet:true },
            { cut:'closed-door', name:'瓦罗', text:'三年前隔着宫门，他也这么问。……我没敢答他。', quiet:true },
            { cut:'ask-marcus', name:'瓦罗', direction:'（转过眼看着他）', text:'马库斯……若明日再来一支举着王旗的兵，要我交出你，这道门，我开不开？', quiet:true },
            { cut:'name', name:'马库斯', text:'……别说了。', quiet:true },
            { cut:'closer', name:'瓦罗', text:'低一点，老伙计。', quiet:true },
            { cut:'reach', text:'（马库斯俯下身去。瓦罗抬起沾血的手，在他盔沿摸索片刻，轻轻一推。）' },
            { cut:'crooked', name:'瓦罗', text:'又歪了。', quiet:true },
            { cut:'last', departed:['瓦罗'], text:'手从盔沿滑落下去。这一次，他没能把它扶正。' },
            { cut:'farewell', wide:true, text:'晨风穿过空荡的门洞。马库斯低头跪了很久，摘下头盔，替他合上了双眼。' }
        ]
    },
    orders: {
        scene: 'griffin-crossing', title: '入城', subtitle: '狮鹫门内',
        beats: [{ cut:'orders', text:'石阶下，卸甲的近卫降兵仍迟迟未散；南港的急骑也赶到了——十二桅船坞告急。' }],
        choices: [
            { id:'north', label:'留下安抚门楼降兵', detail:'北路 · 内城岗哨倒戈放行' },
            { id:'south', label:'分兵驰援十二桅船坞', detail:'南路 · 从海关码头的破口入城' }
        ]
    }
};

const northRaidResponse={ cut:'north-raid-2', name:'马库斯', text:'后阵有骑兵！步兵回头，护住炮队！' };

export const griffinBattleLines = {
    shieldUp: [
        { cut:'shield-up-1', name:'瓦罗', text:'近卫军，架盾！', quiet:true }
    ],
    reliefRequest: [
        { cut:'petra-relief-1', name:'卡托', text:'陛下，东岸那门岸炮一直在对南岸的河堤狂轰滥炸，我们的炮拉上不去！' },
        { cut:'petra-relief-2', name:'阿德里安', text:'王国军替你拔掉它。卡托，北岸这条路，待会儿借你的炮开。' }
    ],
    towerRestore: [
        { cut:'tower-restore-1', name:'瓦罗', text:'留下一座，便如一座未动。' },
        { cut:'tower-restore-2', name:'阿格利乌斯', text:'啧，又接上了！留好火力，同一轮把两座塔一并掀了！' }
    ],
    reprisal: [
        { cut:'varo-reprisal', name:'瓦罗', text:'马库斯老弟，别高兴得太早啊，抬头看看！' }
    ],
    towerRelocate: [
        { cut:'tower-relocate-1', name:'瓦罗', text:'原址守不住了。另择塔基，接续城防！' }
    ],
    recallCharge: [
        { cut:'recall-charge-1', name:'瓦罗', text:'各塔归位，重起城防！——罩里的人，不想被困便趁早退去。' },
        { cut:'recall-charge-2', name:'马库斯', text:'他在蓄盾。还有一轮，抢不下兵营就撤出护罩！' }
    ],
    reclosed: [
        { cut:'reclosed-1', name:'瓦罗', text:'双塔既立，铁壁重闭。' },
        { cut:'reclosed-2', name:'阿格利乌斯', text:'换地方了！分头找那两座新塔，再砸它一回！' }
    ],
    reclosedTrapped: [
        { cut:'reclosed-trapped-1', name:'瓦罗', text:'双塔既立，铁壁重闭。——我提醒过你的，马库斯。' },
        { cut:'reclosed-trapped-2', name:'马库斯', text:'前锋陷在罩里了！快拔掉新立的双塔，把人放出来！' }
    ],
    petraSalvo: [
        { cut:'petra-salvo-1', name:'卡托', text:'东岸哑火了。陛下，佩特拉的炮，一门不少，全上了堤。' },
        { cut:'petra-salvo-2', name:'阿德里安', text:'隔着这层烟，看得清北岸吗？' },
        { cut:'petra-salvo-3', name:'卡托', direction:'点选阿德里安 → 📯 呼叫炮援 → 指定区域', text:'看得清您的旗。陛下只管指方向，剩下的交给佩特拉。' }
    ],
    northRaid: [
        { cut:'north-raid-1', name:'瓦罗', text:'你的人都在往前赶，马库斯。回头看看。' },
        northRaidResponse
    ],
    northRaidFallback: [northRaidResponse],
    southRaid: [
        { cut:'south-raid-1', name:'卡托', text:'瓦罗将军挂心王都断粮，倒先派骑兵来烧我的粮市了。', quiet:true },
        { cut:'south-raid-2', name:'卡托', text:'佩特拉各部，把他们挡在河湾外。' }
    ],
    southRaidFallback: [
        { cut:'south-raid-fb-1', name:'马库斯', text:'东道有近卫轻骑扑向粮市，南岸截住他们！' }
    ],
    varoFallen: [
        { cut:'varo-fallen-1', name:'瓦罗', direction:'（单膝拄剑，盾甲尽裂）', text:'……盾碎了。近卫……守住营门……', quiet:true },
        { cut:'varo-fallen-2', name:'马库斯', text:'别补刀，抬下去止血！余部随我守住城门！' }
    ]
};
