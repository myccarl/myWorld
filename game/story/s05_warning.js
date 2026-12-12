// 4 月 11 日。发薪日，秤房对峙。维克托的收账人斯拉特把枪对准了他——
// 三秒内你决定：拔枪 / 扑过去挡 / （时间到）没动。三条路的代价各不相同，一直带到最后：
//   拔枪  → brum_killed      你杀了人；验尸庭判自卫，街上的人从此绕开你
//   挡枪  → lost_left_eye + facial_gunshot  你失去左眼，半边脸留下枪伤
//   没动  → brum_hero_hand   子弹穿过他的右手，他再也修不了细的东西
// 之后六个星期不跳过：每条路各有一段后果和一个选择，再汇合到复核会的准备（n4）。

export default {
  id: 's05_warning',
  title: '4 月 11 日 · 秤房发薪日',
  mood: 'dusk',
  indoor: true,
  spawn: 'spawn_workbench',
  cast: {
    hero: [{ at: 'npc_hero_workbench', anim: 'idle', face: 'player' }]
  },
  start: 'n1',
  nodes: {
    n1: {
      fx3d: { weigh: 'entry' },
      say: [
        ["narr", "四月十一日，发薪日。二十来个人从柜台边一直站到门口，鞋底的煤泥把地板踩成一片黑。", { cut: true }],
        ["narr", "你大衣右边的口袋往下坠。那把从法国带回来的左轮，你答应过埃尔西今天不带。", { vo: true }],
        ["narr", "维克托坐在你们小时候分面包的那把椅子上。看见你，他先站起来，伸出手。", { beat: 'greet', act: 'staged', duration: 1.25, vo: true }],
        ["维克托", "瘦了。前线的伙食还是那么糟？我托人给你寄过两回烟，听说一包也没到。"],
        ["维克托", "坐。今天大家来领钱，我们来谈钱。分清楚了，就不伤和气。"]
      ],
      choices: [
        { text: '「我不坐。钱在哪？」', goto: 'n1_stand' },
        { text: '（坐下，听他说）', goto: 'n1_sit' }
      ]
    },
    n1_stand: {
      fx3d: { weigh: 'stand' },
      say: [
        ['维克托', '还是这个脾气。好，站着谈。站着的人，一般谈得快。']
      ],
      next: 'n2'
    },
    n1_sit: {
      fx3d: { weigh: 'sit' },
      say: [
        ['narr', '你坐下。椅子腿还是短一截，垫的还是那块木楔。', { act: 'staged', duration: 1.05, vo: true }],
        ['维克托', '你看，有些东西七年也没变。']
      ],
      next: 'n2'
    },

    n2: {
      fx3d: { weigh: 'ledger' },
      say: [
        ["埃尔西", "上联「暂存」，下联「领讫」。下联是你的字。二十七只袋，一只没到。"],
        ["维克托", "那年银行要收拖轮。我把工钱先垫进去，本来只借一个礼拜。煤价再也没涨回来。"],
        ["维克托", "我不是贼，我是倒霉。这两样东西，在灰闸常常长得一个样。"],
        ["维克托", "我给一半。今天，现钱。剩下的，等拖轮再跑满两年。"],
        ["维克托", "你妹妹上个月来过我办公室。她那天可没这么大声。"]
      ],
      choices: [
        { text: '「一半，就是把另一半再欠七年。」', goto: 'n2_refuse' },
        { text: '转身问屋里的人：「一半，要不要？」', goto: 'n2_ask' },
        { text: '看着埃尔西：「你什么时候去的？」', goto: 'n2_elsie' }
      ]
    },
    n2_refuse: {
      fx3d: { weigh: 'ledger' },
      say: [
        ['me', '一半，就是把另一半再欠七年。'],
        ['维克托', '那就连一半也没有了。'],
        ['narr', '他说这句话的时候，还在笑。', { act: 'staged', duration: 1.15 }]
      ],
      next: 'turn'
    },
    n2_ask: {
      fx3d: { weigh: 'ledger' },
      say: [
        ['narr', '屋里静了一下。老乔先开的口。', { act: 'staged', duration: 0.9 }],
        ['老乔', '一半是他给。另一半谁给？他儿子？'],
        ['narr', '有人笑出了声。笑完，没人再说话。', { vo: true }],
        ['维克托', '你看。跟他们讲道理，最后总得有人来讲规矩。']
      ],
      next: 'turn'
    },
    n2_elsie: {
      fx3d: { weigh: 'ledger' },
      say: [
        ['埃尔西', '三月十九号。下午四点。你在修理间睡觉。'],
        ['me', '你没告诉我。'],
        ['埃尔西', '那时候你还在替他说话。我要的是全数。他给我倒了茶。']
      ],
      next: 'turn'
    },

    turn: {
      fx3d: { weigh: 'door' },
      say: [
        ["narr", "维克托看了一眼门边。一个穿灰大衣的男人从人后面走出来，没摘帽子。", { act: 'staged', duration: 2.45 }],
        ["维克托", "斯拉特，把账念给大家听。"],
        ["斯拉特", "二十七只。每只三镑四先令。合计八十六镑八先令。今天发：零。"],
        ["维克托", "下班，清场。"],
        ["narr", "书记员低下头，把在场的人全记作早退。", { vo: true }],
        ["hero", "等一下。", { beat: 'paper' }],
        ["narr", "{heroName}举起那张蓝联，往人前走了一步。他很少走到人前面。", { act: 'staged', duration: 1.24, vo: true }],
        ["hero", "这些袋子是我装的。头一只的封绳——"],
        ["narr", "斯拉特的手从大衣里出来。枪口抬起来，对着{heroName}的胸口。", { beat: 'threat', act: 'staged', duration: 1.05 }]
      ],
      next: 'draw'
    },

    // ---- 三秒 ----
    draw: {
      fx3d: { weigh: 'threat' },
      system: 'quickdraw',
      seconds: 3.5,
      prompt: ['narr', '你的右手已经在口袋里，摸到了枪柄。', { vo: true }],
      actions: [
        { id: 'shoot', text: '拔枪', to: 'done_shoot' },
        { id: 'shield', text: '扑过去，挡在他前面', to: 'done_shield' }
      ],
      done_shoot: 'shot',
      done_shield: 'gunshot',
      done: 'froze' // 时间到：你没动
    },

    // ==== 拔枪 ====
    shot: {
      fx3d: { weigh: 'shot' },
      sfx: 'pistolReport',
      set: { brum_killed: true },
      say: [
        ["narr", "你比他快。", { cut: true }],
        ["narr", "斯拉特往后坐倒在秤台上。秤杆翘起来，指针一下打到了头。他那一枪打进了房梁。", { act: 'staged', duration: 1.5, vo: true }],
        ["narr", "秤房里没有一个人出声。靠前的几个工友一起退了一步，离你远了些。", { act: 'staged', duration: 1.1 }],
        ["hero", "……把枪给我。"],
        ["narr", "他伸着手。你没给。他就一直伸着。", { act: 'staged', duration: 1.45 }],
        ["narr", "最后是埃尔西走过来，从你手里把枪拿走，用餐巾包好，放在秤台上。巡警进门的时候，维克托还坐在那把椅子上，帽子拿在手里。", { act: 'staged', duration: 1.65, vo: true }]
      ],
      next: 'weeks_shot'
    },
    weeks_shot: {
      say: [
        ["narr", "验尸庭开了两次。证人说法一致：斯拉特先拔的枪。结论是自卫。维克托以私带枪手另案收押。", { vo: true }],
        ["narr", "那六个星期，受伤的不是你。可你走在旧街上，门一扇一扇在你前面关上。小孩不再叫你的名字，叫你「开枪的那个」。", { vo: true }],
        ["narr", "运务社的管账员照维克托先前留下的吩咐，抽走了七年前的计时簿第七页。灰闸的喇叭上天天念「原件不足」。", { vo: true }],
        ["narr", "埃尔西挨家挨户敲门，收回二十七张旧薪袋。她出门的时候不叫你。", { vo: true }],
        ["narr", "修理间里，{heroName}把秤房房梁上那个弹孔描在纸上，描了很多遍。你问他画这个做什么，他说：「记着。」", { act: { who: 'hero', do: 'write', shot: 'hands' }, vo: true }]
      ],
      choices: [
        { text: '把枪沉进运河，每晚空着手走一遍拖船道', goto: 'learn_unarmed' },
        { text: '去敲那二十七扇门，一家一家说清楚', goto: 'learn_visits' }
      ]
    },
    learn_unarmed: {
      set: { brum_unarmed: true },
      say: [
        ['narr', '验尸庭把枪还给你的那天，你在闸口把它扔了下去。水面合上的声音，比你想的小。', { vo: true }],
        ['narr', '第一个晚上，拖船道上的人都躲着你。第九个晚上，老乔在船头朝你点了一下头。他没说话。', { vo: true }]
      ],
      next: 'n4'
    },
    learn_visits: {
      set: { brum_visits: true },
      say: [
        ['narr', '第一扇门没开。第七扇开了一条缝，递出来一张旧薪袋，又关上了。', { vo: true }],
        ['narr', '第二十七户是米勒家。他太太让你进了屋，倒了茶，问你那天怕不怕。', { vo: true }],
        ['me', '怕。'],
        ['narr', '她点点头：「那就好。」', { vo: true }]
      ],
      next: 'n4'
    },

    // ==== 挡枪 ====
    gunshot: {
      fx3d: { weigh: 'gunshot' },
      sfx: 'pistolReport',
      set: { facial_gunshot: true, lost_left_eye: true },
      say: [
        ["narr", "你扑过去的时候，听见了枪响。", { act: 'staged', duration: 1.65 }],
        ["narr", "那一枪打烂了你左半边脸。你跌在秤盘旁，看不见左边的门。你想喊「带他走」，气从破掉的嘴角漏出去，没有喊成一个字。", { act: 'staged', duration: 1.25, vo: true }],
        ["埃尔西", "我在你右边。捏我一下。"],
        ["narr", "你捏住了她的两根手指。老乔和莫里斯把{heroName}拖到柜台后面。巡警押走了斯拉特和维克托。书记员仍坐在那里，手里的笔不停地滴墨。", { act: 'staged', duration: 1.2, vo: true }]
      ],
      next: 'n3'
    },
    n3: {
      say: [
        ["narr", "第三次拆绷带，大夫把椅子移到你右边。左眼不会再复明。左侧嘴角也合不拢了：往后喝水要分小口，有些音得慢慢试，有些要改用别的词。", { vo: true }],
        ["narr", "养伤的六个星期，运务社的管账员照维克托先前留下的吩咐，抽走了七年前的计时簿第七页。灰闸的喇叭上天天念「原件不足」。", { vo: true }],
        ["narr", "埃尔西挨家挨户敲门，收回二十七张旧薪袋。最后一张是从一只鸟笼底下揭下来的。", { vo: true }],
        ["narr", "五月底你第一次走回店里。左手去够杯子，摸了个空。埃尔西把杯子移到你右边，又递来一块折好的餐巾。", { vo: true }]
      ],
      choices: [
        { text: '在岸边练习下一级台阶，直到能自己估准', goto: 'learn_rail' },
        { text: '和埃尔西练着念工号，念不清的写下来', goto: 'learn_names' }
      ]
    },
    learn_rail: {
      set: { brum_rail: true },
      say: [
        ['narr', '你第一回下台阶，脚伸早了。第五回，你用右手摸清扶栏的尽头。第十二回，{heroName}站在远处，没有再上来扶。', { vo: true }],
        ['narr', '你回店里喝汤时，餐巾照样湿。今天自己走回来的这段路却是真的。', { vo: true }]
      ], next: 'n4'
    },
    learn_names: {
      set: { brum_names: true },
      say: [
        ['narr', '你从第一个工号读起。「莫里斯」的第一个音总发不全。埃尔西说，她可以等，也可以把铅笔递给你。', { vo: true }],
        ['narr', '第三个下午，你顺利读出了第二十七个名字。门外收摊声都停了，她还坐在那里。她没有催过一次。', { vo: true }]
      ], next: 'n4'
    },

    // ==== 没动 ====
    froze: {
      fx3d: { weigh: 'froze' },
      sfx: 'pistolReport',
      set: { brum_hero_hand: true },
      say: [
        ["narr", "你没动。", { act: 'staged', duration: 0.7 }],
        ["narr", "后来你想过很多次那一秒。手在口袋里，枪柄是凉的，脚像钉在了秤房的地板上。", { vo: true }],
        ["narr", "枪响了。{heroName}举着蓝联的那只手往后一甩。纸飘下来，正中一个洞，洞边是血。", { act: 'staged', duration: 1.6, vo: true }],
        ["narr", "他用左手把蓝联捡起来，看了看，递给埃尔西。", { act: 'staged', duration: 2.75 }],
        ["hero", "字还看得清。"],
        ["narr", "说完他才坐到地上。巡警押走了斯拉特和维克托。{heroName}一直没看你。不是在怪你——他在看那张纸上有没有溅到别的字。", { act: 'staged', duration: 1.05, vo: true }]
      ],
      next: 'weeks_hand'
    },
    weeks_hand: {
      say: [
        ["narr", "子弹穿过了右手掌。大夫说骨头接得上，细的活儿，以后难说。", { vo: true }],
        ["narr", "那六个星期，运务社的管账员照维克托先前留下的吩咐，抽走了七年前的计时簿第七页。灰闸的喇叭上天天念「原件不足」。", { vo: true }],
        ["narr", "埃尔西挨家挨户敲门，收回二十七张旧薪袋。", { vo: true }],
        ["narr", "修理间的架子上，等着修的钟越堆越多。他每天早上照样来，坐在台前，把右手摊在桌上看一会儿，再收回去。", { act: { who: 'hero', do: 'palm', shot: 'hands' }, vo: true }],
        ["hero", "没事。左手也是手。"]
      ],
      choices: [
        { text: '跟他学修钟：他说，你动手', goto: 'learn_hands' },
        { text: '替他写：他念那年的证词，你一个字一个字记下来', goto: 'learn_writes' }
      ]
    },
    learn_hands: {
      set: { brum_hands: true },
      say: [
        ['narr', '他报零件，你找。他说「轻一点」，你就再轻一点。第一只钟，你把擒纵轮装反了。第六只，它走了。', { act: { who: 'hero', do: 'talk', shot: 'face', face: 'player', hold: 1.2 }, vo: true }],
        ['hero', '……比我慢。准。']
      ],
      next: 'n4'
    },
    learn_writes: {
      set: { brum_writes: true },
      say: [
        ['narr', '他念得很慢，像在搬一件重东西。念到「鞋带」那一句，他停了很久。', { act: { who: 'hero', do: 'talk', shot: 'face', face: 'player', hold: 1.2 }, vo: true }],
        ['narr', '你没催。你写下来，念给他听。', { act: { who: 'player', do: 'write', shot: 'hands' }, vo: true }],
        ['hero', '对。就是这样。']
      ],
      next: 'n4'
    },

    // ==== 汇合：复核会之前 ====
    n4: {
      say: [
        ['莫里斯', '六月的复核会认带编号的正联，有驳船工见证的副本也算。运务社可以当场退钱结案，也可以请大家选人接管。你想怎样？我好替你跑。'],
        ['埃尔西', '你想要我作证，就先说清楚你自己的那一笔。往哪条路走，你自己担。']
      ],
      choices: [
        { text: '公开整张旧薪单，包括我的签名。', goto: 'prepare_public' },
        { text: '先拿回钱。让维尔把拖轮押给工友。', goto: 'prepare_pay' },
        { text: '用副账和证人提改选，我接账房席位。', if: ['brum_copy','side_net'], goto: 'prepare_seat' },
        { text: '我想先问妹妹愿不愿意出面。', goto: 'n4_wind' }
      ]
    },
    prepare_public: {
      set: { brum_public: true },
      say: [
        ['narr', '你给莫里斯一份署名证词。头一行是你自己七年前说过的话。等他封好信，你没再要回来。', { vo: true }],
        ['埃尔西', '我可以讲我看过什么。我不会讲你是清白的人。那天不是这么回事。'],
        ['me', '照你看见的讲。']
      ],
      next: 'n5'
    },
    prepare_pay: {
      set: { brum_pay: true },
      say: [
        ['narr', '你在清偿提案上写明：以维尔的拖轮作抵，全数补回二十七份旧欠；薪单上的署名纠纷另议。', { act: { who: 'player', do: 'write', shot: 'hands' }, vo: true }],
        ['莫里斯', '钱要是到了，人家散了场，你再要他们回来给你正名就难了。'],
        ['me', '我知道。他们已经等过七个冬天。']
      ],
      next: 'n5'
    },
    prepare_seat: {
      set: { brum_seat: true },
      say: [
        ['narr', '你把那张蓝副页和老乔的签名钉在一起，填上竞选账房席位的姓名。', { act: { who: 'player', do: 'write', shot: 'hands' }, vo: true }],
        ['埃尔西', '你可以站出来。我的票，你得跟别人一样来要。'],
        ['narr', '你把自己那份合伙股押作履职担保。第一回签下去时，妹妹还是没替你握笔。', { act: { who: 'player', do: 'write', shot: 'hands' }, vo: true }]
      ],
      next: 'n5'
    },
    n4_wind: {
      say: [
        ["埃尔西", "我已经出过面。那天是我把人一个个叫回来的，不是等你回来救我。"],
        ["埃尔西", "下回开会我还去。我替那二十七个人读数。你要替谁说话，自己拿主意。"]
      ],
      next: 'n4'
    },
    n5: {
      say: [
        ["narr", "六月十二日，复核会设在东闸的信号楼。维克托上礼拜交了保，运务社放出话来：今晚，他亲自到场。", { vo: true }],
        ["narr", "领钱的人陆续到了，雨也来了。闸房的水警钟却一声没响。", { vo: true }],
        ["hero", "两条空驳正在下闸。要是书证都在这儿，人却给扣在桥下，那张纸可没法伸手拉他们。"],
        ["hero", "备用电池留在修理间了。能跟我走一趟吗？"],
        ["narr", "你转头看准了他的肩，才伸手接过雨衣。上堤前你把最后一口湿面包送到右边，慢慢吞了下去。", { if: ['lost_left_eye'], act: { who: 'hero', do: 'give', shot: 'hands' }, vo: true }],
        ["narr", "他递雨衣用的是左手。右手缠着纱布，揣在背心里。", { if: ['brum_hero_hand'], act: { who: 'hero', do: 'give', shot: 'hands', side: 'l' } }],
        ["narr", "你伸手接雨衣之前，先摸了一下大衣右边。那个口袋已经空了六个星期。", { if: ['brum_killed'], act: { who: 'hero', do: 'give', shot: 'hands' }, vo: true }],
        ["narr", "他把雨衣递给你。", { ifNot: ['lost_left_eye', 'brum_hero_hand', 'brum_killed'], act: { who: 'hero', do: 'give', shot: 'hands' } }]
      ],
      choices: [
        { text: '那你呢？', goto: 'n6_ask' },
        { text: '（穿上）', goto: 'n6_wear' }
      ]
    },
    n6_ask: {
      say: [
        ["hero", "我里面有件羊毛背心。顶多回去缩水两寸，好合身。"]
      ],
      next: 'n7'
    },
    n6_wear: {
      say: [
        ["narr", "你把衣领往下一翻，好给右眼留出余地。{heroName}等你系稳了才往前迈步。", { if: ['lost_left_eye'], act: { who: 'hero', do: 'step', shot: 'two' }, vo: true }],
        ["narr", "你把衣领翻上来。{heroName}等你系稳了才往前迈步。", { ifNot: ['lost_left_eye'], act: { who: 'hero', do: 'step', shot: 'two' } }]
      ],
      next: 'n7'
    },
    n7: {
      say: [
        ["narr", "{heroName}先出去，在拖船道岔口留了盏灯。回来时他把电池扛在肩上，你把装着二十七只旧薪袋的包背好。", { act: { who: 'hero', do: 'carry', shot: 'two' }, vo: true }],
        ["埃尔西", "我先去信号楼守着。谁要散会，让他先问问我。"],
        ["narr", "这一次，走在前面的人是她。", { vo: true }]
      ],
      end: 's06_storm'
    }
  }
};
