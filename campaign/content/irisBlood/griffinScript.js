// 第 14 关《铁花不开》。幕间剧场承载城门对峙与石阶诀别，局内短对白随护盾与战局节点触发。
export const griffinScenes = {
    opening: {
        scene: 'griffin-gate', title: '铁花不开', subtitle: '第五幕 · 阿克罗斯城外',
        beats: [
            { cut:'gate', wide:true, text:'破晓前，狮鹫门紧闭的铁闸旁开了一扇边门。两名近卫刚要跟出，被瓦罗抬手按了回去。' },
            { cut:'cloak', text:'瓦罗独自控马来到阵前，解下鞍前卷得整整齐齐的旧战袍，迎面朝马库斯抛了过去。' },
            { cut:'recognition', name:'马库斯', direction:'（接住战袍，怔了怔）', text:'伊瑟渡那件？……我还当你早拿去垫马鞍了。', quiet:true },
            { cut:'winter', name:'瓦罗', text:'缝了三回，哪舍得垫马鞍。当年东线冻死人，是谁半夜总把整张袍子往自己那边卷？', quiet:true },
            { cut:'joke', name:'马库斯', direction:'（失笑）', text:'明明是你睡得像块石头，拽都拽不动。' },
            { cut:'hope', name:'马库斯', text:'……我就知道，守狮鹫门的人是你，这仗不用打了。', quiet:true },
            { cut:'helmet', text:'（瓦罗没有接话。他翻身下马，顺手替马库斯按正歪斜的盔沿，随后越过他，朝阵后的少年单膝跪地。）' },
            { cut:'salute', name:'瓦罗', text:'近卫军统领瓦罗，恭迎陛下回都。' },
            { cut:'order', name:'阿德里安', direction:'（暗暗松了口气）', text:'起来吧，瓦罗。传令起闩，大军随我入城。' },
            { cut:'escort', name:'瓦罗', text:'边门已经备好了御马。请陛下随臣进城，臣以性命护送陛下入阿克罗斯宫。' },
            { cut:'army', name:'阿德里安', text:'……就我一个人？我的将士呢？', quiet:true },
            { cut:'outside', name:'瓦罗', text:'兵戈入城，王都必乱。请诸军在城外扎营，听候王命。' },
            { cut:'danger', name:'马库斯', direction:'（上前一步）', text:'瓦罗，塞维鲁还在宫里攥着禁军！让陛下孤身进城，和送羊入虎口有什么分别？' },
            { cut:'promise', name:'马库斯', text:'把门打开！我拿性命担保——近卫卸甲既往不咎，联军入城，绝不动百姓一分一毫！' },
            { cut:'petra', name:'瓦罗', direction:'（抬眼看着他）', text:'麦契门停战那天，你在卡托面前，也是拿性命担保的。', quiet:true },
            { cut:'snow', name:'马库斯', text:'……那时塞维鲁卡死了全军过冬的粮饷！不开仓，东征的弟兄就得冻死在山里！' },
            { cut:'winter-order', name:'瓦罗', text:'我知道。他逼你的，你没得选——换我带着那帮弟兄过冬，兴许我也签了。' },
            { cut:'deadlock', name:'瓦罗', text:'可你今天身后不只有王军，还有佩特拉人，还有憋了三年血债的旧部。' },
            { cut:'city', name:'瓦罗', text:'城门一开，街上只要见了血，你的军令还按得住几把刀？我不能拿满城人的命再赌一次！' },
            { cut:'old-door', name:'阿德里安', direction:'（按住剑柄）', text:'瓦罗！三年前先王驾崩那夜，在寝宫外落下铁闩的人就是你！' },
            { cut:'heard', name:'阿德里安', text:'那道门你关了我三年——今天在狮鹫门前，你还要抗旨挡我的路吗？！' },
            { cut:'answer', name:'瓦罗', direction:'（低头沉默片刻）', text:'三年前那道门闩，臣欠陛下一条命。等城里太平了，瓦罗自会向陛下领死。', quiet:true },
            { cut:'line', text:'（瓦罗站起身，锵然拔剑，在两人之间的青石板路上重重划出一道白痕。）' },
            { cut:'warning', name:'瓦罗', text:'但今天这道门，臣替城里的人守定了。老伙计——别过这道线。' },
            { cut:'bolt', wide:true, text:'瓦罗翻身上马，头也不回地退入边门。铁闸轰然合拢，门内落下了千斤重闩。' }
        ]
    },
    breach: {
        scene: 'battle', title: '狮鹫门外郭',
        beats: [
            { cut:'wounded', name:'瓦罗', text:'外郭的盾碎了——前排稳住阵脚！先把门洞里的伤兵从边门撤进来！' },
            { cut:'passage', name:'马库斯', text:'炮兵停火三息，给他们的担架让道！谁也不许趁机抢边门！' },
            { cut:'soldier', text:'（最后一副担架抬进了门洞。边门重新落锁，门楼上的近卫火炮随即压低了炮口。）' },
            { cut:'cover', name:'瓦罗', direction:'（按剑立于内营阵前）', text:'……谢了，马库斯。接下来，各尽其责吧！' }
        ]
    },
    outerTaken: {
        scene: 'battle', title: '狮鹫门',
        beats: [
            { cut:'amnesty', name:'阿德里安', text:'外郭拿下了！传我的旨意——卸甲投降的近卫军一概不究，准他们回家！' },
            { cut:'retreat', name:'瓦罗', text:'外门已失，还在外头的弟兄不必死战，都退回兵营，站到我盾后来！' },
            { cut:'plea', name:'马库斯', text:'瓦罗，外郭已经破了，兵营孤立无援——你已经仁至义尽，收手吧！' },
            { cut:'stand', name:'瓦罗', text:'只要我还在兵营一步，狮鹫门就没开。马库斯，过来破我的盾！' }
        ]
    },
    closing: {
        scene: 'griffin-steps', title: '门楼下', subtitle: '狮鹫门 · 破晓',
        beats: [
            { cut:'steps', wide:true, text:'天亮了。狮鹫门的主闸缓缓升起，几名卸甲的近卫抬着担架从兵营走出，在石阶前停住。' },
            { cut:'glance', text:'（马库斯快步走过去，在担架旁单膝跪下。瓦罗胸前的铁甲已经碎裂，目光还望着城门。）' },
            { cut:'street', name:'瓦罗', text:'外头……怎么这么静？', quiet:true },
            { cut:'order-kept', name:'马库斯', text:'陛下下了旨。卸甲的近卫都放回家了，进城的队列没踏进民宅一步。', quiet:true },
            { cut:'relief', name:'瓦罗', direction:'（轻轻吐出一口气）', text:'……这一回，你倒真按住了。', quiet:true },
            { cut:'help', text:'（马库斯伸手托住他的后颈，让他靠在自己膝上，转头朝阶下催促军医，声音却有些发紧。）' },
            { cut:'tell-him', name:'马库斯', text:'撑住，军医马上就到。三年前封宫那晚的事，你留着口气，自己跟陛下说清楚。' },
            { cut:'question', name:'瓦罗', text:'刚才在城外……陛下问我，听见了没有。', quiet:true },
            { cut:'closed-door', name:'瓦罗', text:'三年前那晚，隔着寝宫的门板，他也这么问……那一回，我没敢答他。', quiet:true },
            { cut:'ask-marcus', name:'瓦罗', direction:'（转过眼看着马库斯）', text:'马库斯……你说，换作明天再来一支打着王旗的兵，要我交出你，这道门我开不开？', quiet:true },
            { cut:'name', name:'马库斯', text:'……别说了，瓦罗。', quiet:true },
            { cut:'closer', name:'瓦罗', text:'低一点，老伙计。', quiet:true },
            { cut:'reach', text:'（马库斯俯下身去。瓦罗抬起沾血的手，在他盔沿上摸索了一会儿，轻轻推了一下。）' },
            { cut:'crooked', name:'瓦罗', text:'你这头盔……怎么总戴不正。', quiet:true },
            { cut:'last', departed:['瓦罗'], text:'他的手从盔沿滑落下去。这一次，他没能把它扶正。' },
            { cut:'farewell', wide:true, text:'晨风吹过敞开的门洞。马库斯低着头跪了很久，摘下头盔，伸手替瓦罗合上了双眼。' }
        ]
    },
    orders: {
        scene: 'griffin-crossing', title: '入城', subtitle: '狮鹫门内',
        beats: [{ cut:'orders', text:'门楼下，卸甲的近卫降兵仍聚在街口，等着马库斯亲口发落；南港传令兵也飞马赶到——十二桅船坞告急。' }],
        choices: [
            { id:'north', label:'留下安抚门楼降兵', detail:'北路 · 内城岗哨倒戈放行' },
            { id:'south', label:'分兵驰援十二桅船坞', detail:'南路 · 从海关码头的破口入城' }
        ]
    }
};

export const griffinBattleLines = {
    shieldUp: [
        { cut:'shield-up-1', name:'瓦罗', text:'近卫军，架盾！', quiet:true }
    ],
    reliefRequest: [
        { cut:'petra-relief-1', name:'卡托', text:'陛下，我的炮车一上河堤，东岸炮台就开火。能替我把那座炮台拔了吗？' },
        { cut:'petra-relief-2', name:'阿德里安', text:'交给王军。卡托，等那边一停火，我要借你的炮开路。' }
    ],
    towerRestore: [
        { cut:'tower-restore-1', name:'瓦罗', text:'差一座，就等于一座都没拆。狮鹫门的防线，没那么容易漏风。' },
        { cut:'tower-restore-2', name:'阿格利乌斯', text:'啧，供能又接上了！马库斯，先把火炮和战舰卡好位置，一轮之内全砸碎！' }
    ],
    reprisal: [
        { cut:'varo-reprisal', name:'瓦罗', text:'马库斯，别急着在城头升旗。抬头看看！' }
    ],
    recallCharge: [
        { cut:'recall-charge-1', name:'瓦罗', text:'各塔校准方位，准备重新起阵！——还在护区里的王军，不想被困就趁早退后！' },
        { cut:'recall-charge-2', name:'马库斯', text:'他在蓄力重开护盾！本轮结束前拿不下的地段，所有人立刻撤出护区！' }
    ],
    reclosed: [
        { cut:'reclosed-1', name:'瓦罗', text:'双塔归位，合盾！想进阿克罗斯，就再把这两座塔找出来！' },
        { cut:'reclosed-2', name:'阿格利乌斯', text:'供能塔换位置了！别在原地干瞪眼，分头把新立的两座塔拔了！' }
    ],
    reclosedTrapped: [
        { cut:'reclosed-trapped-1', name:'瓦罗', text:'双塔归位，合盾！——我提醒过你，马库斯，留在罩子里就寸步难行了。' },
        { cut:'reclosed-trapped-2', name:'马库斯', text:'前锋被护盾困在里头了！快锁定新立的两座供能塔，再次破盾救人！' }
    ],
    petraSalvo: [
        { cut:'petra-salvo-1', name:'卡托', text:'东岸哑火了。陛下，您要的炮，一门不少，都上了河堤。' },
        { cut:'petra-salvo-2', name:'阿德里安', text:'隔着这层烟，你看得清北岸吗？' },
        { cut:'petra-salvo-3', name:'卡托', direction:'点选阿德里安 → 📯 呼叫炮援 → 指定区域', text:'看得清您的旗。陛下，替我指个方向，剩下的交给佩特拉。' }
    ],
    northRaid: [
        { cut:'north-raid-1', name:'瓦罗', text:'光盯着城门可不够，马库斯。看看你的西营后方！' },
        { cut:'north-raid-2', name:'马库斯', text:'北林有近卫轻骑绕后！调兵回援西营大本营，别让他们端了后方！' }
    ],
    southRaid: [
        { cut:'south-raid-1', name:'卡托', text:'瓦罗将军口口声声怕联军断粮，倒先派骑兵来袭我的粮食市场了。', quiet:true },
        { cut:'south-raid-2', name:'卡托', text:'南岸佩特拉各部听令，把这支近卫游骑拦在河湾外！' }
    ],
    southRaidFallback: [
        { cut:'south-raid-fb-1', name:'马库斯', text:'东道有近卫轻骑南下，是冲着粮食市场去的！南岸注意拦截！' }
    ],
    varoFallen: [
        { cut:'varo-fallen-1', name:'瓦罗', direction:'（单膝拄剑，盾牌崩裂）', text:'……盾碎了。近卫军……守住最后一道营门……', quiet:true },
        { cut:'varo-fallen-2', name:'马库斯', text:'别下死手，把他抬下去止血！各队继续推进，接管狮鹫门防区！' }
    ]
};
