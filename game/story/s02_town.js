// 3 月 4 日。旧街自由探索，送信、搬货与帮忙补网可以换来听证所需的额外凭证。
// 抉择 2：面包铺门框上有运务社的粉笔圈——放下霍尔家的秤砣牌罩住它（brum_claimed），还是不管。
// 街口第一次见到劳森探长。

// 杂货店里反复出现的选项
const shopChoices = [
  { text: '借收货簿和复写纸，留一份底账。', if: ['got_parts'], ifNot: ['brum_copy'], goto: 'copy_book' },
  { text: '把丹的扣薪条同收货簿对一对。', ifNot: ['got_parts'], goto: 'buy1' },
  { text: '门口那几个箱子，要帮您搬进去吗？', ifNot: ['kind_boxes'], goto: 'boxes' },
  { text: '这收音机声音挺好。', ifNot: ['radio_talked'], goto: 'radio1' },
  { text: '玛莎太太，邮递员让我捎来一封信。', if: ['carry_letter'], ifNot: ['side_letter'], goto: 'gletter1' },
  { text: '我先出去转转。', goto: '@back' }
];

export default {
  id: 's02_town',
  title: '3 月 4 日 · 旧街收货簿',
  mood: 'day',
  music: 'light', // 声音：主旋律轻快版
  spawn: 'spawn_town', // 3D：玩家出生点
  // 3D：坐下时淡入的一句话（地图里的 sit_ 座位）
  // 可以按条件变（第一条成立的）
  sits: {
    sit_bench_beach: [
      { if: ['side_kite'], text: '红色的风筝在运河上方，一会儿高，一会儿低。线那头的小孩在喊什么，风把话吹散了。' },
      { if: ['side_net'], text: '老乔的网摊在礁石上晒着。再远一点，码头边那条船，绳子绑了一道又一道。' },
      { text: '煤栈的风吹来，带着湿麻绳的气味。远处，码头上那座铁架子还歪着。' }
    ]
  },
  // got_parts 是旧存档已有的进度键；现在表示已核实丹的签收记录。
  cast: {
    elsie: [{ at: 'npc_granny_shop', offset: [-.97,0,-.47], anim: 'idle' }],
    granny: [{ at: 'npc_granny_shop', anim: 'idle', face: 'player' }],
    cat: [{ at: 'npc_cat_street', wander: 3 }],
    hero: [
      { if: ['got_parts'], at: 'npc_hero_street_end', anim: 'lean', face: 'player' },
      // 对账之前，他在拖船道草坡上给小孩修风筝。被撞见以后，他自己走去杂货店。
      { ifNot: ['got_parts', 'saw_hero_kite'], at: 'sit_bench_beach', offset: [-8.2, 0, -2.7], anim: 'crouch' }
    ],
    // 镇上的人（S0 居民支线）
    fisherman: [{ at: 'sit_bench_beach', offset: [3.4, 0, -1.8], anim: 'idle', face: 'player' }], // 离长椅远一点，不挡"坐下"
    kid: [
      { ifNot: ['kite_fixed'], at: 'sit_bench_beach', offset: [-9, 0, -2], anim: 'idle', face: 'player' }, // 等人修风筝
      { at: 'sit_bench_beach', offset: [-9, 0, -2], wander: 5, moveAnim: 'run', speed: 2.2 }
    ],
    postman: [{ path: ['spawn_town', 'npc_granny_shop'], offset:[.35,0,1.26], wait: 4, anim: 'idle' }]
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "第二天清早，灰闸旧街上，运务社把「欠薪」改印成了「薪资寄存」。有人在后面添了一句：「利息也替我们存着吧。」", { act: { who: 'player', do: 'notice', shot: 'hands' }, vo: true }],
        ["narr", "好几家铺子的门框上画着粉笔圈。那是运务社收账人的记号：圈里的人家，这个礼拜要交钱。", { act: { who: 'player', do: 'chalk', shot: 'hands' }, vo: true }],
        ["narr", "有人在街口认出了你，压低声音说：「昨天在秤房动手的，就是霍尔家那个。」", { if: ['brum_struck'], vo: true }],
        ["narr", "老乔的儿子丹远远朝你点了一下头，又赶紧走开了。", { if: ['brum_paid_joe'], vo: true }],
        ["narr", "玛莎太太的店开了一扇门。柜台里有个熟悉的女人，耳边夹一支短得快夹不住的铅笔。", { vo: true }]
      ],
      next: 'hub'
    },

    hub: {
      hub: true,
      // 现在想做的事（3D 左上角、笔记本顶部）
      goal: [
        { ifNot: ['got_parts'], text: '去玛莎杂货店见妹妹，查丹缺勤那天的签名' },
        { if: ['got_parts'], text: '带着核过的扣薪条去街口碰头' }
      ],
      say: [['narr', '条子上写着「丹·沃德，周六晚班缺勤」。隔街那家店门一开，埃尔西抬头看了一眼。', { act: { who: 'player', do: 'absence', shot: 'hands' }, vo: true }]],
      backSay: [['narr', '旧街上，风一阵一阵地吹。', { cut: true }]],
      choices: [
        { text: '带着核过的扣薪条去街口碰头', if: ['got_parts'], goto: 'leave', zone: 'zone_street_end' }
      ]
    },

    // ================= 被风吹倒的招牌 =================
    sign: {
      say: [['narr', '一块木招牌被风刮倒了，横在路中间。上面写着"缆绳 · 斗笼 · 补网"。', { act: { who: 'player', do: 'sign', shot: 'hands' } }]],
      choices: [
        { text: '扶起来', goto: 'sign_up' },
        { text: '绕过去', goto: '@back' }
      ]
    },
    sign_up: {
      set: { kind_sign: true },
      say: [
        ['narr', '你把它扶起来靠回墙边，又找了块砖头抵住。', { act: { who: 'player', do: 'propSign', shot: 'hands' } }],
        ['narr', '风吹过来，招牌晃了晃，没倒。', { act: { who: 'player', do: 'rockSign', shot: 'hands' } }]
      ]
    },

    // ================= 抉择 2：面包铺 =================
    bakery: {
      say: [
        ['narr', '面包铺的门框上画着一个粉笔圈。老板娘看见你进门，把擀面杖握紧了。', { act: { who: 'player', do: 'chalk', shot: 'hands' }, vo: true }],
        ['布朗太太', '下午他们来收钱。上礼拜十先令，这礼拜十五。'],
        ['布朗太太', '我男人的腿是在运河上压断的。压断它的，就是运务社的驳船。'],
        ['narr', '你口袋里那枚秤砣牌，贴着大腿，沉甸甸的。', { vo: true }]
      ],
      choices: [
        { text: '把秤砣牌放在她的柜台上', if: ['brum_has_tag'], goto: 'bakery_claim', set: { brum_claimed: true, brum_bakery_done: true } },
        { text: '「我帮不了你。」', goto: 'bakery_leave', set: { brum_bakery_done: true } },
        { text: '（先不说话，退出去）', goto: '@back' }
      ]
    },
    bakery_claim: {
      say: [
        ['narr', '你把秤砣牌放在柜台正中，刻字朝外。', { act: { who: 'player', do: 'tally', shot: 'hands' } }],
        ['布朗太太', '……霍尔家又回来了？'],
        ['me', '回来了。下午谁来，让他看这个。'],
        ['narr', '她把牌子摆到称面包的小秤旁边，用围裙擦了一遍。你出门时，门框上的粉笔圈已经被人用袖子抹掉了。', { act: { who: 'player', do: 'erase', shot: 'hands' }, vo: true }]
      ]
    },
    bakery_leave: {
      say: [
        ['布朗太太', '那你回来做什么？'],
        ['narr', '她把门关上了。门框上的粉笔圈还在。', { act: { who: 'player', do: 'chalk', shot: 'hands' }, vo: true }]
      ]
    },

    // ================= 墙根下的猫 =================
    cat: {
      say: [
        ['narr', '墙根下趴着一只灰猫，眯着眼睛晒太阳。', { act: { who: 'cat', do: 'blink', shot: 'hands' } }],
        ['narr', '旁边有个水碗，已经空了。', { act: { who: 'player', do: 'bowl', shot: 'hands' } }]
      ],
      choices: [
        { text: '去旁边的水龙头接点水', ifNot: ['kind_catwater'], goto: 'cat_water' },
        { text: '蹲下来看看它', goto: 'cat_look' },
        { text: '走开', goto: '@back' }
      ]
    },
    cat_water: {
      set: { kind_catwater: true },
      say: [
        ['narr', '你接了半碗水放回去。', { act: { who: 'player', do: 'water', shot: 'hands' } }],
        ['narr', '猫睁开一只眼看了看你，起身喝起水来。', { act: { who: 'cat', do: 'lap', shot: 'hands' } }],
        ['narr', '碗底刻着两个歪歪扭扭的字：{catName}。', { act: { who: 'player', do: 'bowlName', shot: 'hands' } }]
      ]
    },
    cat_look: {
      say: [
        ['narr', '猫懒洋洋地甩了甩尾巴，没理你。', { act: { who: 'cat', do: 'tail', shot: 'hands' } }],
        ['narr', '它的毛很干净，不像是没人管的样子。', { vo: true }]
      ]
    },

    // ================= 杂货店 =================
    shop: {
      say: [
        ["narr", "埃尔西给你拉来一把椅子。椅背用棉绳捆过，是你们小时候抢过的那把。你伸手去扶账本，她先一步把它收进了抽屉。", { ifNot: ['got_parts'], act: 'staged', duration: 1.8, vo: true }],
        ["埃尔西", "椅子是给你的。账给我管。你可以坐着听。", { ifNot: ['got_parts'] }],
        ["玛莎太太", "我腾点地方给你们。要喝茶就自己倒，茶壶烫。", { ifNot: ['got_parts'] }],
        ["narr", "收音机里正放{radioSong}。你坐下。她把杯柄转到你惯用的那边。歌唱到第二遍，你们谁也还没碰茶。", { ifNot: ['got_parts'], act: 'staged', duration: 1.6, vo: true }],
        ['玛莎太太', '还要点什么？', { if: ['got_parts'] }]
      ],
      choices: [
        { text: '那天你按住了我的笔。我还是签了。对不住。', ifNot: ['got_parts'], goto: 'buy1', set: { brum_reunion_apology: true } },
        { text: '这些年，你一个人怎么过的？我想听。', ifNot: ['got_parts'], goto: 'buy1', set: { brum_reunion_listen: true } },
        ...shopChoices.filter(c=>c.goto!=='buy1').map(c=>({...c,if:[...new Set(['got_parts',...(c.if||[])])]}))
      ]
    },
    copy_book: {
      set: { brum_copy: true },
      say: [
        ['narr', '你抄下四只卸煤筐的编号和二十七个工号。蓝纸给每一笔都留了影子。', { act: { who: 'player', do: 'carbon', shot: 'hands' }, vo: true }],
        ['玛莎太太', '运务社印在页脚的小字：当班驳船工愿意作证，副页便与正页同效。律师的漂亮话，有时候也归咱们用。']
      ],
      next: 'shop_menu'
    },
    shop_menu: {
      say: [['玛莎太太', '还要点什么？']],
      choices: shopChoices
    },

    // ---- 旧节点名保留。查一名工人的在场凭证；整本副账仍须玩家另行抄取。 ----
    buy1: {
      sfx: 'click', // 声音：泵房"咔哒"
      set: { clue_freezer: true },
      say: [
        ['埃尔西', '我在车站等过你一句。那天你上了车，连头都没回。今天我听见了。', { if: ['brum_reunion_apology'] }],
        ['埃尔西', '头一年，每逢星期六，我多摆一只杯子。后来忙得顾不上了。今天这只是刚洗的。', { if: ['brum_reunion_listen'] }],
        ['narr', '她喝了第一口茶，才拉开抽屉，让你把丹的扣薪条贴在周六那页旁边。', { vo: true }],
        ['玛莎太太', '这笔煤是我收的。丹卸的最后一筐，手没擦就签了字，你看那个黑指印。'],
        ["narr", "后巷的排水泵发动，店灯一暗。埃尔西在本子上点了一个小点。收音机先嗡了一声，接着你听见计时铃少敲一记。", { vo: true }],
        ["埃尔西", "我这儿是二点零七。维克托的钟会把整分钟吃掉，最后总有人连一小时也拿不到。"]
      ],
      next: 'buy2'
    },
    buy2: {
      say: [
        ['narr', '风铃响了一下。是他。', { act: 'staged', duration: 1.2, vo: true }],
        ['hero', '周六那一行，有他的名字吗？'],
        ['me', '有。丹在这儿签了字，秤房却记他没到。'],
        ['narr', '他的目光落在你肩上那条背带上。', { act: { who: 'hero', do: 'glance', shot: 'face' } }],
        ['hero', '包借我一下。']
      ],
      choices: [
        { text: '……干嘛？', goto: 'buy3' },
        { text: '哦，给。', goto: 'buy3' }
      ]
    },
    buy3: {
      say: [
        ['hero', '看一眼。'],
        ['narr', '他拎着你的包出了门，拐进了隔壁的五金铺。', { vo: true }],
        ['narr', '你留在柜台。埃尔西念一遍日期和工号，你逐个写在扣薪条背面。', { act: { who: 'player', do: 'carbon', shot: 'hands' }, vo: true }]
      ],
      next: 'buy4'
    },
    buy4: {
      set: { got_parts: true, strap_fixed: true, kite_fixed: true }, // 他来杂货店之前，顺路把风筝修好了
      say: [
        ['玛莎太太', '谁要问这个指印哪来的，你叫他来找我。那筐底下还漏了我一地煤。'],
        ["narr", "{heroName}把背包放回椅背，先去街口等你。埃尔西捏着收货簿的页角，往前翻了四年。", { vo: true }],
        ["埃尔西", "你走以后，每逢星期六，我先从工钱里给那些人家垫一份煤和面包，再买自己的晚饭。垫了四年。我能让他们吃上饭；那二十七份工资，维克托一份都没补。"],
        ["埃尔西", "你要副本，我来念，你自己抄。账本留在我手里。"]
      ],
      next: 'shop_menu'
    },

    // ---- 帮奶奶搬箱子 ----
    boxes: {
      set: { kind_boxes: true },
      say: [
        ['玛莎太太', '那可太好了。门口那三个，搬到后屋就行。我这腰啊……'],
        ['narr', '箱子不重，就是有点多。你搬完最后一个，玛莎太太往你手里塞了一颗糖。', { act: { who: 'player', do: 'sweet', shot: 'hands' }, vo: true }],
        ['玛莎太太', '拿着。年轻人干活就是利索。']
      ],
      next: 'shop_menu'
    },

    // ---- 收音机：其实是他修好的 ----
    radio1: {
      set: { radio_talked: true },
      say: [
        ['玛莎太太', '好吧？前阵子坏了，滋啦滋啦的，一个字都听不清。'],
        ['玛莎太太', '后来我这么一拍——'],
        ['narr', '她在收音机顶上"啪"地拍了一下。歌声没有任何变化。', { act: { who: 'player', do: 'radioTap', shot: 'hands' }, vo: true }],
        ['玛莎太太', '就好了！']
      ],
      choices: [
        { text: '拍一下就好了？', goto: 'radio2' },
        { text: '您手法真好。', goto: 'radio_plain' }
      ]
    },
    radio_plain: {
      say: [['玛莎太太', '那可不！']],
      next: 'shop_menu'
    },
    radio2: {
      say: [
        ['玛莎太太', '是啊。哦，那天修铃那小伙子也在。'],
        ['玛莎太太', '他把后盖拆开看了看，说里头没毛病，又给装回去了。'],
        ['玛莎太太', '然后我一拍，就好了。'],
        ['narr', '你看了一眼收音机背面。后盖上有四颗螺丝，亮得跟别处不一样，是新换的。', { act: { who: 'player', do: 'screws', shot: 'hands' } }]
      ],
      choices: [
        { text: '玛莎太太，可能……不是您拍好的。', goto: 'radio_tell' },
        { text: '那确实是您拍好的。', goto: 'radio_along' }
      ]
    },
    radio_tell: {
      set: { noticed_radio: true },
      say: [
        ['玛莎太太', '嗯？'],
        ['玛莎太太', '……这小子！修好了也不说，害我天天拍它。'],
        ['玛莎太太', '下回见着他，我得请他吃饭。']
      ],
      next: 'shop_menu'
    },
    radio_along: {
      set: { noticed_radio: true },
      say: [
        ['玛莎太太', '那可不。'],
        ['narr', '你没说破。那四颗新螺丝在灯下闪着光。', { act: { who: 'player', do: 'screws', shot: 'hands' }, vo: true }]
      ],
      next: 'shop_menu'
    },

    // ================= 背包（他借走以后） =================
    bag: {
      set: { noticed_strap: true },
      say: [
        ['narr', '你打开背包看了看。', { act: { who: 'player', do: 'openBag', shot: 'hands' } }],
        ['narr', '那条快断的背带被缝好了。针脚很密，缝得很认真。', { act: { who: 'player', do: 'stitch', shot: 'hands' } }],
        ['narr', '线是蓝色的，跟背包的颜色不太配。', { act: { who: 'player', do: 'thread', shot: 'hands' } }]
      ]
    },

    // ================= S0 · 玛莎太太的信（邮递员 → 奶奶）=================
    post1: {
      say: [
        ["莫里斯", "我是送信的莫里斯。有人把投诉塞进运河，想着水费里大约也包邮资。"],
        ["narr", "他拍了拍邮袋，朝坡上的工人街指了指。", { act: { who: 'postman', do: 'point', shot: 'two' } }],
        ["莫里斯", "这封倒是贴过邮票。顺路给玛莎太太捎过去？"]
      ],
      choices: [
        { text: '给我吧，我带过去。', goto: 'post_take' },
        { text: '我不太顺路。', goto: 'post_no' }
      ]
    },
    post_take: {
      set: { carry_letter: true },
      say: [
        ['narr', '他把信塞给你。信封上的字很大，一笔一画，像是特意写大的。', { act: 'staged', duration: 2.7, vo: true }],
        ['莫里斯', '谢了！']
      ]
    },
    post_no: {
      say: [['莫里斯', '没事没事，我自己跑一趟。']]
    },
    post_again: {
      say: [['莫里斯', '风越来越大了。你们俩今天别往闸口跑。']]
    },
    gletter1: {
      say: [
        ['玛莎太太', '信？'],
        ['narr', '她接过去，拿得远远的，眯着眼睛看了半天。', { act: 'staged', duration: 2.8 }],
        ['玛莎太太', '……字太小了。眼镜也不知道放哪儿了。'],
        ['玛莎太太', '平常都是修铃那小子给我念。'],
        ['玛莎太太', '你给念念？']
      ],
      choices: [{ text: '（接过信，念给她听）', goto: 'gletter2' }]
    },
    gletter2: {
      set: { side_letter: true, noticed_granny: true },
      say: [
        ["narr", "「奶奶，你烤的土豆饼总有一边焦。我在外头买了好几回，两面都不焦，吃着反倒不对。圣诞前我回来。」", { vo: true }],
        ["narr", "「收音机要是再坏，找修铃的那个。我走前同他讲过了。」", { vo: true }],
        ["玛莎太太", "怪不得他礼拜六总挑下雨天来。怕我看见他绕的远路。"],
        ["narr", "她把信夹在收音机底下，露出邮戳的一角。", { act: 'staged', duration: 1.5 }]
      ],
      next: 'shop_menu'
    },

    // ================= S0 · 补货网的驳船工 =================
    fish1: {
      say: [
        ["老乔", "我叫乔·沃德。你叫老乔就行，账房念全名的时候多半是要扣钱。"],
        ["narr", "老乔膝上摊着装煤筐的货网。一道破口已经织回去一半。", { act: { who: 'player', do: 'net', shot: 'hands' } }],
        ["老乔", "捏住这只浮子。线要搓紧，等雨来就迟了。"]
      ],
      choices: [
        { text: '我帮您扯着这头。', goto: 'fish_help' },
        { text: '那我不打扰了。', goto: '@back' }
      ]
    },
    fish_help: {
      set: { side_net: true },
      say: [
        ['narr', '你扯住网的一头。他不说话了，梭子一下一下地穿。', { act: { who: 'player', do: 'weave', shot: 'hands' } }],
        ['narr', '过了好一会儿。', { cut: true }],
        ['老乔', '上回刮大风，前一天半夜，有人跑来码头，把我的船又多绑了两道绳。'],
        ['老乔', '早上我才看见。那结打的，规规矩矩。'],
        ['老乔', '街上会打那种结的年轻人，就一个。'],
        ['老乔', '我问他，他说不知道。'],
        ['narr', '他把最后一个结拉紧，用牙咬断了线。', { act: { who: 'player', do: 'knot', shot: 'hands' }, vo: true }],
        ['老乔', '行了。谢了。……你是跟他一起的吧？']
      ],
      choices: [
        { text: '嗯。', goto: 'fish_end', set: { noticed_boat: true } },
        { text: '算是吧。', goto: 'fish_end', set: { noticed_boat: true } }
      ]
    },
    fish_end: {
      say: [
        ["老乔", "你方才替我扯过一趟网，我认得你了。要是谁问昨晚的煤是谁卸的，就报我的名字。"],
        ["narr", "他在一张旧货签背面写下「乔·沃德」和当晚的四只筐号。那个 J 像只倒挂的船钩。你把签收进口袋。", { act: { who: 'player', do: 'joe', shot: 'hands' }, vo: true }]
      ]
    },
    fish_again: {
      say: [
        ["老乔", "网够结实，今晚看闸口给不给放行了。"]
      ]
    },

    // ================= S0 · 风筝（撞见他 / 小孩）=================
    kid_wait: {
      say: [
        ["内尔", "我叫内尔。这是我从面粉袋上剪的风筝，偏偏断在线最贵的地方。"],
        ["narr", "她把线头塞进围巾里。修铃的人答应过，回来时帮她接好。", { vo: true }]
      ],
      choices: [
        { text: '我帮你接上？', goto: 'kid_try' },
        { text: '那你等着他。', goto: '@back' }
      ]
    },
    kid_try: {
      say: [
        ['narr', '你试着打了个结。风一扯，就松开了。', { act: { who: 'player', do: 'loose', shot: 'hands' } }],
        ['内尔', '……还是等哥哥吧。']
      ]
    },
    // 撞见：他在做自己的事，没看见你
    kite_see: {
      say: [
        ['narr', '拖船道草坡那边，他蹲在一个小孩面前，手里捏着一截风筝线。', { act: { who: 'hero', do: 'kneel', shot: 'two' }, vo: true }],
        ['narr', '他把断开的两头搭在一起，打了一个结，用牙咬着拉紧，又打了一个。一共三个。', { act: { who: 'player', do: 'triple', shot: 'hands' }, vo: true }],
        ['hero', '好了。风大，别放太高。'],
        ['内尔', '哥哥，你明天还来吗？'],
        ['hero', '……看情况。']
      ],
      next: 'kite_see2'
    },
    kite_see2: {
      fx3d: { leave: { who: 'hero', to: 'hs_shop' } }, // 3D：他起身往杂货店走，走到就离开画面
      set: { saw_hero_kite: true, kite_fixed: true, noticed_kite: true }, // 放在这里：先让他起身走开，再改条件（不然他会当场消失）
      say: [['narr', '他拍了拍膝盖上的沙子，站起来，往杂货店那边走了。他没看见你。', { act: 'staged', duration: 2.2, vo: true }]]
    },
    kid_tell: {
      set: { noticed_kite: true },
      say: [
        ['内尔', '风筝好了！是哥哥修的。'],
        ['内尔', '他打了三个结，还用牙咬。'],
        ['内尔', '他说不许告诉别人是他修的。'],
        ['内尔', '……啊。']
      ],
      next: 'kid'
    },
    kid: {
      say: [['内尔', '你帮我举着，我一跑你就松手！']],
      choices: [
        { text: '好。', goto: 'kid_fly' },
        { text: '下次吧。', goto: '@back' }
      ]
    },
    kid_fly: {
      set: { side_kite: true },
      say: [
        ['narr', '你把风筝举过头顶。小孩倒退着跑出去，喊了一声："放！"', { act: { who: 'player', do: 'kiteUp', shot: 'wide' }, vo: true }],
        ['narr', '你松开手。风一下子把它托了起来。', { act: { who: 'player', do: 'kiteLift', shot: 'wide' } }],
        ['narr', '红色的风筝在运河上方越升越高。', { act: { who: 'player', do: 'kiteFly', shot: 'wide' } }],
        ['内尔', '别放太高——哥哥说的！']
      ]
    },
    kid_again: {
      say: [['内尔', '你看！它不往下掉！']]
    },

    // ================= 离开：去街口找他 =================
    leave: {
      say: [
        ['narr', '街口的报摊前，一个穿旧大衣、戴圆顶礼帽的男人在买报。他付钱的时候，看了你一眼。', { vo: true }],
        ['劳森', '霍尔家的。从法国回来的那个。我表弟也去了，没回来。'],
        ['劳森', '劳森，探长。欢迎回家。灰闸最近不太平，你别让它更不太平。'],
        ['劳森', '面包铺那块牌子挺亮。我路过，看见了。', { if: ['brum_claimed'] }],
        ['narr', '他把报纸夹在胳膊底下，走了。', { vo: true }],
        ['narr', '修铃的人靠在电线杆上，给你让出一块能把纸摊平的地方。', { act: { who: 'hero', do: 'lean', shot: 'two' }, vo: true }],
        ['hero', '逛完了？']
      ],
      choices: [
        { text: '包带是你缝的？', if: ['noticed_strap'], goto: 'ask_strap' },
        { text: '走吧。', goto: 'go' }
      ]
    },
    ask_strap: {
      say: [
        ['hero', '什么包带？'],
        ['narr', '他停了两秒。', { act: { who: 'hero', do: 'pause', shot: 'face' } }],
        ['hero', '……线颜色不太配，凑合用。']
      ],
      choices: [
        { text: '谢谢。', goto: 'ask_thanks' },
        { text: '颜色是不太配。', goto: 'ask_tease' }
      ]
    },
    ask_thanks: {
      say: [['hero', '顺手的事。走吧，回工作台。']],
      end: 's03_workbench'
    },
    ask_tease: {
      say: [
        ['hero', '下回你自己挑颜色。'],
        ['narr', '他说完就转身往前走了。', { act: { who: 'hero', do: 'depart', shot: 'two' } }]
      ],
      end: 's03_workbench'
    },
    go: {
      say: [
        ["hero", "泵要在闸里有货船时才开。给我两星期，把每次响铃记下来。到时咱们在修理间摊开对。"]
      ],
      end: 's03_workbench'
    }
  },

  // anchor：3D 世界里对应的交互点（Blender 里同名的空物体）。没有 anchor 的（背包）在 3D 里显示为按钮。
  hotspots: [
    { id: 'shop', label: '杂货店', goto: 'shop', anchor: 'hs_shop' },
    { id: 'sign', label: '被风吹倒的招牌', ifNot: ['kind_sign'], goto: 'sign', anchor: 'hs_sign' },
    { id: 'cat', label: '墙根下的猫', goto: 'cat', anchor: 'hs_cat' },
    { id: 'bakery', label: '门框上画着粉笔圈的面包铺', ifNot: ['brum_bakery_done'], goto: 'bakery' },
    { id: 'bag', label: '查看背包', if: ['strap_fixed'], goto: 'bag' },
    // S0：镇上的人（光点跟着人走）。撞见他：auto = 走到 7 米以内自动发生，不提示
    { id: 'kite_see', label: '拖船道草坡上，有人蹲着', actor: 'hero', auto: 7, ifNot: ['got_parts', 'kite_fixed'], goto: 'kite_see' },
    { id: 'kid_wait', label: '拿着断风筝的小孩', actor: 'kid', ifNot: ['kite_fixed'], goto: 'kid_wait' },
    { id: 'kid_tell', label: '拿着风筝的小孩', actor: 'kid', if: ['kite_fixed'], ifNot: ['noticed_kite'], goto: 'kid_tell' },
    { id: 'kid', label: '拿着风筝的小孩', actor: 'kid', if: ['kite_fixed', 'noticed_kite'], ifNot: ['side_kite'], goto: 'kid' },
    { id: 'kid_again', label: '放风筝的小孩', actor: 'kid', if: ['side_kite'], goto: 'kid_again' },
    { id: 'fish', label: '补货网的驳船工', actor: 'fisherman', ifNot: ['side_net'], goto: 'fish1' },
    { id: 'fish_again', label: '老乔', actor: 'fisherman', if: ['side_net'], goto: 'fish_again' },
    { id: 'post', label: '莫里斯', actor: 'postman', ifNot: ['carry_letter'], goto: 'post1' },
    { id: 'post_again', label: '莫里斯', actor: 'postman', if: ['carry_letter'], goto: 'post_again' }
  ]
};
