// 6 月 20 日。埃尔西核账，街上兑现各自的代价，阿尔夫留下给玩家的信。
// 灰闸的结局看第 7 章楼梯口：签字 = 两清；交给劳森 = 安静的账；自己动手 = 灰闸之主（他天亮前去警署替你认了）。

export default {
  id: 's09_daybreak',
  title: '6 月 20 日 · 第二十七只薪袋',
  mood: 'daybreak',
  music: 'night',
  indoor: true,
  spawn: 'spawn_sofa',
  windows: 'off',
  lamp: true, // 天亮了，台灯还亮着
  cast: {
    elsie: [{ at: 'npc_granny_shop', offset: [-.97,0,-.47], anim: 'idle' }],
    hero: [{ ifNot: ['brum_v_killed'], at: 'npc_hero_desk', anim: 'slump' }] // 趴在桌上睡着了（灰闸之主结局里，他不在了）
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "六月二十日，又一个发薪日。你照着那张路图走了一个星期，如今不用伸脚试，也知道秤房门外的路沿有多高。", { if: ['lost_left_eye'], vo: true }],
        ["narr", "六月二十日，又一个发薪日。旧街上还是有人绕开你走，但米勒太太今早隔着街朝你点了点头。", { if: ['brum_killed'], vo: true }],
        ["narr", "六月二十日，又一个发薪日。{heroName}的右手拆了线。这一个星期，他每天早上试着拧一颗螺丝，拧得很慢。", { if: ['brum_hero_hand'], act: { who: 'player', do: 'screw', shot: 'hands' }, vo: true }],
        ["narr", "六月二十日，又一个发薪日。", { ifNot: ['lost_left_eye', 'brum_killed', 'brum_hero_hand'], cut: true }],
        ["narr", "{heroName}趴在修理台上睡着了。他给你留了一封信，写的是「{callName}」。你把它收到上衣右袋，先去赴与埃尔西的约。", { ifNot: ['brum_v_killed'], act: 'staged', duration: 1.8, vo: true }],
        ["narr", "修理台前没有人。打字机上压着一封信，写的是「{callName}」。警署的人说，他天一亮就去了，说维克托是他推下去的。", { if: ['brum_v_killed'], act: 'staged', duration: 1.8, vo: true }],
        ["narr", "你把信收到上衣右袋，先去赴与埃尔西的约。", { if: ['brum_v_killed'], act: { who: 'player', do: 'pocketLetter', shot: 'hands' }, vo: true }],
        ["narr", "太阳升到计时楼上。她在旧街店门口等着你。", { act: 'staged', duration: 1.6 }]
      ],
      choices: [
        { text: '读一读刚送来的工价处更正栏', if: ['brum_published'], goto: 'end_public' },
        { text: '陪埃尔西把最后一只薪袋交出去', if: ['brum_repaid'], goto: 'end_pay' },
        { text: '坐上新席位，摊开第一本总账', if: ['brum_elected'], goto: 'end_seat' },
        { text: '听完这星期的核账结果', ifNot: ['brum_published','brum_repaid','brum_elected'], goto: 'end_legacy' }
      ]
    },
    end_public: {
      say: [
        ['narr', '更正压在报摊最上头：维克托经手那笔工钱，你签过未经核对的收条。七年前替你写「卷逃」的人，今天也得照字号排出这两句。', { act: { who: 'player', do: 'correction', shot: 'hands' }, vo: true }],
        ['narr', '等钱的人却还得等。他们把原件留作听证证物，玛莎给赊账的柜子添了一层格子。', { vo: true }],
        ['埃尔西', '字印出来了。我替人垫出去的四年，不会从报缝里掉回来。'],
        ['me', '星期五我来守店。你去过自己的下午。']
      ], next: 'sister'
    },
    end_pay: {
      say: [
        ['narr', '拖轮的尾款送到。埃尔西当着二十七个人的面，把最后一只装足的钱袋推到桌沿。最后来取的人还带着那张从鸟笼底下揭出来的收条。', { act: { who: 'player', do: 'lastPay', shot: 'hands' }, vo: true }],
        ['narr', '告示栏上没给你登更正。路过的小孩认出了你的姓，大人把他拉走。你转过头，想解释，最后还是先替老人把钱数准。', { act: { who: 'player', do: 'coins', shot: 'hands' }, vo: true }],
        ['埃尔西', '他下星期可以买得起煤了。这件事是真的。']
      ], next: 'sister'
    },
    end_seat: {
      say: [
        ['narr', '维克托那块黄铜名牌被卸下来。你的合伙股仍抵押在柜里，清偿期还有十一个星期。第一个上门的人把一张空收条放在你面前，等你照旧签。', { act: { who: 'player', do: 'receipt', shot: 'hands' }, vo: true }],
        ['me', '把数写满再来。这一联你自己带走。'],
        ['埃尔西', '当班的人先拿钥匙。轮到你，我再交给你。'],
        ['narr', '你把印放在众人看得见的地方，亲手擦掉桌沿下维克托给自己留的那个小勾。', { act: { who: 'player', do: 'stamp', shot: 'hands' } }]
      ], next: 'sister'
    },
    end_legacy: {
      say: [['narr', '复核会把二十七个工号重新挂上墙，下一回发薪还要当面核对。埃尔西把欠下的几栏保留在账上。', { vo: true }]], next: 'sister'
    },
    sister: {
      say: [
        ['narr', '散了人，埃尔西又给你拉来那把椅子。这次她先挪走你左手边的煤筐，给你留足转身的地方。', { if: ['lost_left_eye'], act: 'staged', duration: 1.8, vo: true }],
        ['narr', '散了人，埃尔西又给你拉来那把椅子。这一回，她自己也坐下了。', { ifNot: ['lost_left_eye'], act: 'staged', duration: 1.8 }],
        ['me', '那天你叫我看底联，我还嫌你当着人不给我脸。对不起。'],
        ['埃尔西', '嗯。我听见了。'],
        ['narr', '她把钥匙放进口袋，账本合上。给你斟茶时，杯子仍放在右边，底下垫着餐巾。你说「礼拜五」，那个音还是带着漏风的轻响。她听懂了。', { if: ['lost_left_eye'], act: { who: 'player', do: 'tea', shot: 'hands' }, vo: true }],
        ['narr', '她把钥匙放进口袋，账本合上，给你斟了茶。你说「礼拜五」。她听懂了。', { ifNot: ['lost_left_eye'], act: { who: 'player', do: 'tea', shot: 'hands' }, vo: true }],
        ['埃尔西', '下礼拜你来，椅子还给你留着。']
      ], next: 'district'
    },
    district: {
      say: [
        ['narr', '秤房的大秤又挂上了霍尔家的砝码。运务社的空招牌，被埃尔西钉成了运输行的门牌。', { act: { who: 'player', do: 'tally', shot: 'hands' }, vo: true }],
        ['narr', '你走在旧街上。有人叫你的名字，也有人还是绕着走。账清了，人还在。', { ifNot: ['brum_v_killed'], vo: true }],
        ['narr', '每个礼拜五，你在报摊买一份《邮报》。劳森在第三版里夹着他想知道的事，你在第三版里夹着你愿意告诉他的事。', { if: ['brum_v_police'], act: { who: 'player', do: 'post', shot: 'hands' }, vo: true }],
        ['narr', '灰闸很安静。安静得像一笔还没算完的账。', { if: ['brum_v_police'], vo: true }],
        ['narr', '运河上的驳船现在都挂霍尔家的秤砣牌。收账的人见了你，先摘帽子。劳森每个月来喝一杯，从来不问维克托的事。', { if: ['brum_v_killed'], act: { who: 'player', do: 'tally', shot: 'hands' }, vo: true }],
        ['narr', '修理间的灯，再没在夜里亮过。', { if: ['brum_v_killed'], vo: true }]
      ],
      choices: [{ text: '坐一会儿，再拆开写给我的信', goto: 'bside' }]
    },
    bside: {
      system: 'bside',
      opening: '从三月，到六月',
      // world：3D 模式下这张卡片在哪儿回放（锚点 + 偏移）、他在做什么、什么时段；cam：镜头放在哪个锚点（室内用）
      cards: [
        { flag: 'noticed_strap', text: '上午。五金铺的柜台后面，他借来针线，把那条背带一针一针缝好。店里只有蓝色的线。' , world: { at: 'hs_shop', offset: [10, 0, 0], anim: 'crouch', time: 'day' } },
        { flag: 'noticed_radio', text: '三月。玛莎太太的收音机坏了。他拆开后盖，换了四颗螺丝，说："里头没毛病。"' , world: { at: 'npc_granny_shop', offset: [-1.2, 0, 0], anim: 'crouch', time: 'day' } },
        { flag: 'noticed_kite', text: '上午。拖船道草坡上，他蹲下来给小孩接风筝线。打了三个结，用牙咬紧。"风大，别放太高。"', world: { at: 'sit_bench_beach', offset: [-8.2, 0, -2.7], anim: 'crouch', time: 'day' } },
        { flag: 'noticed_granny', text: '每个礼拜六。他去杂货店坐一会儿，给玛莎太太念孙子的来信。那孩子走之前拜托过他。他答应了。', world: { at: 'npc_granny_shop', offset: [-1.2, 0, 0.8], anim: 'talk', time: 'day' } },
        { flag: 'noticed_boat', text: '上一次起大风的前夜。他一个人去码头，把老乔的船多绑了两道绳。第二天老乔问起，他说不知道。', world: { at: 'npc_hero_dock', anim: 'crouch', time: 'night' } },
        { flag: 'noticed_smallthing', text: '清晨，你随口提到{smallThing}。他记住了。' , world: { at: 'hs_smallthing', anim: 'idle', time: 'dawn', cam: 'spawn_sofa' } },
        { flag: 'noticed_catbowl', text: '每天中午，他往桌子底下的碗里添半碗碎鱼。"这猫不是我的。"' , world: { at: 'npc_cat_workbench', offset: [0.5, 0, -0.6], anim: 'crouch', time: 'noon', cam: 'spawn_sofa' } },
        { flag: 'noticed_lamp', text: '傍晚。他说去拿个东西，冒着雨走到岔口，把一盏灯挂在路牌上。油布条缠了一圈又一圈。' , world: { at: 'npc_hero_wave_end', anim: 'reach', time: 'storm' } },
        { flag: 'noticed_raincoat', text: '傍晚。门后只有一件雨衣。他扔给了你。' , world: { at: 'npc_hero_workbench', anim: 'reach', time: 'dusk', cam: 'spawn_sofa' } },
        { flag: 'noticed_outerside', text: '风暴里。他一直走在靠渠的那一侧。' , world: { at: 'spawn_gap', anim: 'carry', time: 'storm' } },
        { flag: 'noticed_confession', text: '深夜。他把那份口供叠了两折，放进大衣内袋。从那天起一直带着，万一哪天有人来问。', world: { at: 'npc_hero_desk', anim: 'type', time: 'night', cam: 'spawn_sofa' } },
        { flag: 'noticed_onefinger', text: '深夜。二十七封信，他用一根手指敲完了。每个错字都盖掉重打，没有一封用笔改过。', world: { at: 'npc_hero_desk', anim: 'type', time: 'night', cam: 'spawn_sofa' } },
        { flag: 'hero_sent_pick', text: '那天深夜。他把匹克送上了去伦敦的夜班火车，往他口袋里塞了一个月的工钱。', world: { at: 'npc_hero_street_end', anim: 'idle', time: 'night' } },
        { flag: 'brum_v_killed', text: '信号楼底下。他把外套披在你肩上，把你湿了的袖口卷进去，卷得看不见。', world: { at: 'npc_hero_station', anim: 'reach', time: 'storm' } },
        { flag: 'noticed_route', text: '深夜。他一点一点画着你明天要走的路：哪里有坡，哪里能歇脚，哪里要绕开。' , world: { at: 'npc_hero_desk', anim: 'type', time: 'night', cam: 'spawn_sofa' } }
      ],
      notesTitle: '灰闸街记事',
      notes: [
        { flag: 'brum_mirror', text: '那张空收据留在桌上。没再让任何人替别人签了。' },
        { flag: 'brum_witness', text: '让我当众把当年见过的事说完了。那截鞋带我一眼就认得。' },
        { flag: 'brum_names', text: '在店里念二十七个工号，念到我也会背了。有些音记在纸上，一样算数。' },
        { flag: 'brum_rail', text: '第十二次走完那段阶梯，搁在岸上的那只手，终于能腾出来跟我打个招呼。' },
        { flag: 'brum_struck', text: '回来头一天就在秤房打了架。秤砣是我捡的。最后一枚我留着。' },
        { flag: 'brum_paid_joe', text: '替丹付的十二先令，老乔后来还给我了。他叫我别告诉你。' },
        { flag: 'brum_claimed', text: '面包铺那块牌子，布朗太太每天都擦。' },
        { flag: 'brum_deal', text: '匹克来了。你说过他会来。' },
        { flag: 'brum_refused', text: '劳森那杯酒，你一口没喝。挺好。' },
        { flag: 'brum_saved', text: '你回头去拉了那根缆绳。手上的口子，我替你上的药。' },
        { flag: 'brum_unarmed', text: '那把枪沉下去的地方，我后来去看过。水很深。挺好。' },
        { flag: 'brum_visits', text: '二十七扇门，你一扇一扇敲过去了。米勒太太后来跟我说，你那天说了「怕」。' },
        { flag: 'brum_hands', text: '第六只钟是你修好的。它现在比我修的那些走得都准。' },
        { flag: 'brum_writes', text: '那些证词是你一个字一个字记下来的。念给我听的时候，你的声音比我稳。' },
        { flag: 'brum_ferried', text: '老乔还了你帮他扯网的那个人情。船到断桥，他等你找稳脚下才松手。' },
        { flag: 'helped_panel', text: '帮我扶了面板。扶得很稳。' },
        { flag: 'kind_sign', text: '扶了招牌。' },
        { flag: 'kind_boxes', text: '帮玛莎太太搬了箱子。' },
        { flag: 'kind_catwater', text: '给{catName}加了水。' },
        { flag: 'side_letter', text: '替玛莎太太念了信。玛莎太太说，念得比我好。' },
        { flag: 'side_net', text: '陪老乔补了网。老乔的话，你都听完了。' },
        { flag: 'side_kite', text: '帮小孩把风筝放起来了。没放太高。' },
        { flag: 'kind_persist', text: '猜错了，没走。接着猜。' },
        { flag: 'kind_screwdriver', text: '螺丝刀还回来了。' },
        { flag: 'battery_taken', text: '抢我的电池。' },
        { flag: 'kind_waited', text: '风里停下来等我。' },
        { flag: 'night_stayed', text: '那天晚上，没走。' },
        { flag: 'night_left', text: '知道我需要一个人待会儿。' }
      ],
      emptyNote: '来了。',
      lastPage: '最后一页是空白的。夹着一个信封。',
      done: 'letter'
    },

    letter: {
      music: 'full', // 声音：主旋律完整版（读信和片尾）
      complete: true,
      system: 'letter',
      credits: [
        '那天早上，你沿着他画的路，再一次走过灰闸码头。',
        '到拐角时，你回头看了一眼。那扇窗还在。',
        '工作台的灯，灭了。',
        '',
        '灰闸旧账',
        '',
        '给 {callName}'
      ],
      done: 'fin'
    },

    fin: { end: '@end' }
  }
};
