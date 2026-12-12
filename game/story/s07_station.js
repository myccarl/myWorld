// 6 月 12 日夜。恢复闸灯，在工友听证上与维尔对质，兑现复核诉求。
// 抉择 7：散会后，楼梯口——让他当众签字认账（brum_v_signed）/ 交给劳森（brum_v_police）/ 自己动手（brum_v_killed）。

const settlementChoices = [
        {"text": "当众摊开蓝联，也念出我自己的签名。", "if": ["brum_public"], "goto": "public_record"},
        {"text": "请埃尔西按二十七只薪袋逐只结清。", "if": ["brum_pay"], "goto": "pay_record"},
        {"text": "按章开票。我的合伙股已经押上了。", "if": ["brum_seat"], "goto": "seat_record"},
        {"text": "把蓝联和旧薪袋交给工友，听取处置意见。", "ifNot": ["brum_public", "brum_pay", "brum_seat"], "goto": "legacy_record"}
      ];

export default {
  id: 's07_station',
  title: '6 月 12 日夜 · 灰闸信号楼',
  mood: 'storm',
  spawn: 'spawn_station', // 3D：山顶，面朝小镇
  windows: 'off', // 3D：风暴里全镇停电，等信号站修好
  cast: {
    hero: [{ at: 'npc_hero_station', anim: 'idle' }]
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "埃尔西把薪袋搁在听证桌上，让出了电池的位置。维克托的律师要书记员先记到会时间。外头传来一声船笛，律师的半句话咽了回去。", { act: { who: 'player', do: 'packets', shot: 'hands' }, vo: true }],
        ["narr", "维克托坐在长桌另一头，保释文书压在手边。劳森探长靠着门框，大衣在往下滴水。", { vo: true }],
        ["hero", "灯给你。我站你右手边。"]
      ],
      choices: [{ text: '（把手电往前凑一凑）', goto: 'n2' }]
    },
    n2: {
      say: [
        ["narr", "蓄电池接通，窗外的闸灯从红转白。守闸人的电话先响了。", { act: { who: 'player', do: 'signal', shot: 'hands' }, vo: true }],
        ["守闸人", "二号驳已系牢。五号退进支渠了。人都点过，一个不少。"],
        ["narr", "{heroName}擦了擦手，把电话的听筒递到你右边。", { if: ['lost_left_eye'], act: { who: 'hero', do: 'phoneRight', shot: 'hands' } }],
        ["narr", "{heroName}用左手把电话的听筒递给你。", { if: ['brum_hero_hand'], act: { who: 'hero', do: 'phoneLeft', shot: 'hands' } }],
        ["narr", "{heroName}擦了擦手，把电话的听筒递给你。", { ifNot: ['lost_left_eye', 'brum_hero_hand'], act: { who: 'hero', do: 'phone', shot: 'hands' } }]
      ],
      next: 'n3'
    },
    n3: {
      mood: 'night',
      fx3d: { camera: 'cam_station_overlook', windows: 'cascade' }, // 3D：镜头切到山顶俯瞰，窗户一盏一盏亮
      say: [
        ["narr", "街口、煤栈、工价处的窗户陆续亮起。律师把拖轮船契摊在桌上。维克托的枪案还等着开庭，今天只议工钱。", { act: 'staged', duration: 2.7, vo: true }],
        ["narr", "你一开口，「米勒」的头一个音就从左嘴角漏了。维克托又像从前那样抢过话：「他是想说——」", { if: ['lost_left_eye'], vo: true }],
        ["narr", "你一开口，屋里就静了。有人把椅子往后挪了挪。你念串了「米勒」的工号。维克托又像从前那样抢过话：「他是想说——」", { if: ['brum_killed'], vo: true }],
        ["narr", "你念到「米勒」，工号念串了。从前都是{heroName}在旁边打手势提醒你，今天他的右手吊在胸前。维克托又像从前那样抢过话：「他是想说——」", { if: ['brum_hero_hand'], vo: true }],
        ["narr", "你念到「米勒」，工号念串了。维克托又像从前那样抢过话：「他是想说——」", { ifNot: ['lost_left_eye', 'brum_killed', 'brum_hero_hand'], vo: true }],
        ["narr", "埃尔西按住速记员的笔。", { act: { who: 'player', do: 'stopPen', shot: 'hands' }, vo: true }],
        ["埃尔西", "等他自己说完。"],
        ["narr", "屋里响着五十多只鞋踩进来的雨水声。你咽了一下，把漏掉的那个工号重新念过。速记员这才落笔。", { act: { who: 'player', do: 'resumePen', shot: 'hands' }, vo: true }],
        ["narr", "门开了。匹克湿淋淋地站在门口，帽子攥在手里。他走到桌前，摊开那张只签了名的纸，当着所有人把正文写完。", { if: ['brum_deal'], act: { who: 'player', do: 'statement', shot: 'hands' }, vo: true }],
        ["narr", "你把匹克那份抖着手写的口供放上桌。维克托的律师只看了一眼：「证人呢？」证人在伦敦。", { if: ['brum_pressed'], act: { who: 'player', do: 'evidence', shot: 'hands' }, vo: true }],
        ["narr", "斯拉特裹着毯子坐在最后一排。他一直没说话，只在维克托开口的时候看了他一眼。", { if: ['brum_saved'], ifNot: ['brum_killed'], vo: true }],
        ["narr", "卡弗把一本泡过水的账本放在桌上：「底舱的箱子，都在这上面。」门边的劳森掏出了笔。", { if: ['brum_saved', 'brum_killed'], act: { who: 'player', do: 'ledger', shot: 'hands' }, vo: true }]
      ],
      choices: [
        { text: '拿一张空收据，当众把当年的请求还给维尔。', goto: 'mirror_receipt' },
        { text: '请当年送薪袋的人自己作证。', goto: 'dock_witness' }
      ]
    },
    mirror_receipt: {
      set: { brum_mirror: true },
      say: [
        ['narr', '你从二十七只薪袋底下抽出一张空收条，面朝上推给律师。墨水和笔都摆在七年前的位置。', { act: { who: 'player', do: 'receipt', shot: 'hands' }, vo: true }],
        ['me', '就劳您替维尔先生签个收条。数还没齐，我明天再填。我们是老朋友。'],
        ['维克托', '别签！数没写，签了他填什么都算你的！'],
        ['narr', '这句话从旧街每一只喇叭里放了出来。柜窗外，有人低低地念了一遍，像是终于把一条背了七年的算术题验清了。', { vo: true }],
        ['me', '我妹妹当年也是这么说的。书记员，这一句请照原话记。']
      ],
      choices: settlementChoices
    },
    dock_witness: {
      set: { brum_witness: true },
      say: [
        ['hero', '七年前是我把二十七只袋装进了你的拖轮。你叫我回去说，钱是这位担保人领的。维克托，你敢再叫我说一遍吗？'],
        ['维克托', '当时你才多大，能数清？'],
        ['hero', '十六岁。头一只袋子的封绳断了，是你用黑鞋带系的。'],
        ['narr', '埃尔西举起那只旧袋。二十七个人看到了那截鞋带。维克托头一次没抢着纠正谁。', { act: { who: 'player', do: 'lace', shot: 'hands' }, vo: true }]
      ],
      choices: settlementChoices
    },
    public_record: {
      set: { brum_published: true },
      say: [
        ['me', '上联写「暂存」，下联写「领讫」。下联的字是我签的。我当时没肯听我妹妹。下面这笔，是维克托亲手签收的二十七只薪袋。'],
        ['narr', '莫里斯打开通往旧街的有线喇叭。{heroName}报了自己的名字，讲出钱送进哪一道门。埃尔西只读数，读完一只就把薪袋扣过去。', { act: { who: 'player', do: 'flip', shot: 'hands' }, vo: true }],
        ['维克托', '这席上讲的每个字可都要进记录的。'],
        ['me', '你刚才那句也请记上。'],
        ['narr', '书记员在两个人名旁都蘸了墨。听证会罢了维克托的职，欠款封存候查。真相传到了旧街，今晚的薪袋仍然是空的。', { vo: true }]
      ], next: 'reckon'
    },
    pay_record: {
      set: { brum_repaid: true },
      say: [
        ['埃尔西', '拖轮作价够数。先把船契押给大伙。哪怕少一个便士，我也不写「清偿」。'],
        ['narr', '维克托点了头。律师把船钥匙放在桌上。他用那二十七份工钱保住的第一条船，从今天起由二十七个人共有。煤栈的买家交了定金，柜台终于能兑出第一批现钱。', { act: { who: 'player', do: 'keys', shot: 'hands' }, vo: true }],
        ['维克托', '总算两清？'],
        ['me', '你问的是钱。去问那二十七个人。'],
        ['narr', '他们一个个领了收条，自行签名。没有人再推一支笔让你替他们签。你那张旧嫌疑单还在档柜里。', { vo: true }]
      ], next: 'reckon'
    },
    seat_record: {
      set: { brum_elected: true },
      say: [
        ['老乔', '四只筐是我的，底下这个 J 也是。副页和正本一样算数，还是维尔先生自己定的。'],
        ['narr', '二十七张工牌在秤盘上一声声落下。第十四声落下，维克托再没要求重数。', { act: { who: 'player', do: 'vote', shot: 'hands' }, vo: true }],
        ['埃尔西', '你可以接他的席位。总账每星期五摊开，柜钥匙由三个工友轮流拿。这一条也写进去。'],
        ['me', '写。'],
        ['narr', '她在验票处签名。你把自己的合伙股作押，接下清偿的期限和那枚印。律师代他交出旧印。你转过头，才看清那只空掉的皮印匣。', { act: { who: 'player', do: 'sealCase', shot: 'hands' }, vo: true }]
      ], next: 'reckon'
    },
    legacy_record: {
      say: [
        ['narr', '埃尔西把工号从一读到二十七。听证桌收下两联记录，解除维克托对这批薪袋的经手权，议定下个发薪日再核欠款。', { vo: true }]
      ], next: 'reckon'
    },

    // ---- 抉择 7：楼梯口 ----
    reckon: {
      say: [
        ["narr", "散会铃响了。维克托站起来，扣好大衣，从你身边走过去。到了楼梯口，他停下来。", { vo: true }],
        ["维克托", "你以为今天赢了。账是清了，可灰闸总得有人管。你？还是我？"],
        ["劳森", "霍尔。礼拜五的《邮报》，第三版。我们说好的。", { if: ['brum_informer'] }],
        ["narr", "楼梯底下是涨水的闸。屋里的人在往外走，门边只剩劳森，在慢慢点一支烟。", { vo: true }]
      ],
      choices: [
        { text: '把那张空收条拍在他胸口：「签。当着他们。」', goto: 'v_sign', set: { brum_v_signed: true } },
        { text: '朝门边点点头：「探长，他是你的了。」', goto: 'v_police', set: { brum_v_police: true } },
        { text: '等劳森下楼，跟维克托一起走到楼梯口', goto: 'v_kill', set: { brum_v_killed: true } }
      ]
    },
    v_sign: {
      say: [
        ["narr", "他看着那张纸，又看着楼下还没走的那些脸。他签了。花体 V，跟七年前一样。", { act: { who: 'player', do: 'vale', shot: 'hands' }, vo: true }],
        ["维克托", "你知道这张纸在法庭上一文不值。"],
        ["me", "我知道。它是给他们看的。"],
        ["narr", "第二天，运务社的招牌摘了。维克托坐早班火车去了伦敦，再没回来。", { vo: true }]
      ],
      next: 'n4'
    },
    v_police: {
      say: [
        ["劳森", "多谢。"],
        ["narr", "他给维克托戴上手铐，动作很轻，像在帮人系领带。", { vo: true }],
        ["劳森", "底舱那批货，够他在里头待到老。", { if: ['brum_saved', 'brum_killed'] }],
        ["narr", "下楼的时候，劳森贴着你耳边说了一句：「下礼拜五，报摊。咱俩的账，才刚开始。」", { vo: true }]
      ],
      next: 'n4'
    },
    v_kill: {
      say: [
        ["narr", "劳森下楼去叫车。楼梯口只剩下你们两个。", { vo: true }],
        ["维克托", "你不会的。你从小就——"],
        ["narr", "闸灯一盏一盏地亮着，照着楼梯底下的黄水。", { cut: true }],
        ["narr", "后来没有人说得清，维克托是怎么从楼梯口掉下去的。", { vo: true }],
        ["narr", "你一个人走下楼。{heroName}在楼梯底下等着。他看了看你的袖子，把自己的外套脱下来，披在你肩上。", { vo: true }]
      ],
      next: 'n4'
    },

    n4: {
      fx3d: { camera: 'release' },
      say: [
        ["narr", "律师把维克托原先那把椅子从桌边撤走。信号楼里的人散得很慢。", { vo: true }],
        ["hero", "要我陪你出去吗？"],
        ["me", "等一下。让我把左边这半间屋子也看清。", { if: ['lost_left_eye'] }],
        ["me", "等一下。让我把这屋子看清。", { ifNot: ['lost_left_eye'] }],
        ["narr", "你慢慢转头，把二十七张脸一张张看过。", { vo: true }]
      ],
      next: 'n5'
    },
    n5: {
      say: [
        ["埃尔西", "钥匙我先收着。今天你也该回去换药了。", { if: ['lost_left_eye'] }],
        ["埃尔西", "钥匙我先收着。带他回去换药。", { if: ['brum_hero_hand'] }],
        ["埃尔西", "钥匙我先收着。明早巡警还要来补一份笔录，你别睡过头。", { if: ['brum_killed'] }],
        ["埃尔西", "钥匙我先收着。回去睡吧。", { ifNot: ['lost_left_eye', 'brum_killed', 'brum_hero_hand'] }],
        ["narr", "你没有问她是不是已经原谅了你。她忙着核最后一个工号，你替她把椅子扶了起来。", { vo: true }]
      ],
      end: 's08_night'
    }
  }
};
