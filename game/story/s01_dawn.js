// 3 月 3 日。七年后回到灰闸煤栈。霍尔家掌了三代的大秤已经归了维克托的运务社。
// 抉择 1：收账人斯拉特当众按住老乔的儿子——动手（brum_struck），还是替他付钱（brum_paid_joe）。

export default {
  id: 's01_dawn',
  title: '伯明翰，1924 年 3 月 3 日 · 灰闸煤栈',
  mood: 'dawn',
  spawn: 'spawn_dawn', // 3D：玩家出生点
  // 3D：谁在哪（见 js/world/npc.js 开头的说明）
  cast: {
    hero: [{ at: 'npc_hero_dock', anim: 'crouch' }]
  },
  start: 'n1',
  nodes: {
    n1: { next: 'n2' },

    // ---- 第一轮：三种语气，汇合到 n4 ----
    n2: {
      say: [
        ["hero", "霍尔？七年了。你手里那张，是你妹妹寄的吧？她在这儿写的，就一句：「他们又给空薪袋盖章了。」"]
      ],
      choices: [
        { text: '你怎么认得我？', goto: 'n3_curious' },
        { text: '我托着这角。把底下那张扣薪条抽出来。', goto: 'n3_help', set: { helped_panel: true } },
        { text: '埃尔西写完，往哪里去了？', goto: 'n3_tease' }
      ]
    },
    n3_curious: {
      say: [
        ["hero", "认得。七年前我在秤房跑腿，给你们送过一瓶蓝墨水。"],
        ["narr", "那瓶墨水，你记得。维克托把笔蘸好了递给你，说货一到就发钱，先替他签个收条。", { act: 'staged', duration: 1.25, vo: true }]
      ],
      next: 'n4'
    },
    n3_help: {
      say: [
        ["hero", "托着这一角就行。我叫{heroName}，秤房的铃和电话归我管。"],
        ["narr", "你托着松了钉的木板。他抽出那张条子，压平折角，让你自己看最底下一行。", { act: 'staged', duration: 1.55 }]
      ],
      next: 'n4'
    },
    n3_tease: {
      say: [
        ["hero", "回玛莎的店里去了。我说替她添句「回来吧」，她把笔帽扣上了。"]
      ],
      next: 'n4'
    },

    n4: {
      say: [
        ["hero", "运务社现在归维尔管。就是你叫惯了的那个维克托。三星期来，每回计时铃漏响，他就把整班人划成缺勤。"],
        ["narr", "{heroName}给你看上星期的结账条。十七个钟头，净得零先令。折缝已经起毛了。", { act: 'staged', duration: 1.1, vo: true }]
      ],
      choices: [
        { text: '翻到背面，看领讫栏', goto: 'n4_receipt' },
        { text: '收好扣薪条，去看门外的动静', goto: 'collect' }
      ]
    },
    n4_receipt: {
      say: [
        ['narr', '领讫栏空着。七年前那一张却有你的签名。埃尔西当着二十七个等工钱的人按过你的笔，你拨开她的手，说维克托的账，你来担。', { act: 'staged', duration: 1.3, vo: true }],
        ['narr', '第二天钱没了，维克托也没了。你后来穿上军装，去了法国。那张纸一直留在这里。', { vo: true }]
      ],
      next: 'collect'
    },

    // ---- 抉择 1：斯拉特 ----
    collect: {
      say: [
        ["narr", "门外一阵乱。一个穿灰大衣、不摘帽子的男人把一个年轻驳船工按在秤台上，脸贴着秤盘。", { act: 'staged', duration: 1.35 }],
        ["hero", "斯拉特。运务社收账的。底下那个……是老乔的儿子，丹。"],
        ["斯拉特", "租船费，十二先令。上秤称一称，看你这身骨头够不够数。"],
        ["narr", "报工的人都低着头。有人朝你看了一眼，又看了一眼。他认出你是霍尔家的人了。", { vo: true }]
      ],
      choices: [
        { text: '把斯拉特从他身上拉开', goto: 'struck', set: { brum_struck: true } },
        { text: '把十二先令拍在秤台上', goto: 'paid', set: { brum_paid_joe: true } }
      ]
    },
    struck: {
      say: [
        ["narr", "你揪住他的领子往后一拽。他转身就是一拳。你偏头让开，在法国学会的那一下，比你想的还快。斯拉特撞上秤杆，秤砣滚了一地。", { act: 'staged', duration: 1.05, vo: true }],
        ["斯拉特", "……霍尔。"],
        ["narr", "他捡起帽子，看了你很久，才走出去。门外的人给他让出一条路，又一齐转过来看你。", { act: 'staged', duration: 2.1, vo: true }],
        ["hero", "……你回来第一天。"],
        ["narr", "他蹲下去，把秤砣一枚一枚捡回来，挂回原处。最后一枚他没挂，在手心里掂了掂。", { act: 'staged', duration: 2.25 }]
      ],
      next: 'n5'
    },
    paid: {
      say: [
        ["narr", "你把口袋里最后十二先令拍在秤台上。斯拉特数了两遍，才松开手。", { act: 'staged', duration: 1.55, vo: true }],
        ["斯拉特", "下礼拜还是十二先令。你来付？"],
        ["narr", "丹从秤台上爬起来，没敢看你，跑了出去。", { act: 'staged', duration: 1.65 }],
        ["hero", "你妹妹会说，这样他们每礼拜都会来。"],
        ["me", "我知道。"],
        ["hero", "……老乔会记着的。"]
      ],
      next: 'n5'
    },

    // ---- 第二轮：你为什么来 ----
    n5: {
      say: [
        ["hero", "你下船之前想好的第一件事是什么？"]
      ],
      choices: [
        { text: '我回来找维克托。', goto: 'n6' },
        { text: '我想先见我妹妹。', goto: 'n6' },
        { text: '我想先听听街坊怎么说。', goto: 'n5_joke' }
      ]
    },
    n5_joke: {
      say: [
        ["hero", "那就别替他们把话说完。七年前他们就没来得及说。"]
      ],
      next: 'n6'
    },
    n6: {
      say: [
        ["hero", "明早去玛莎太太的店。埃尔西在她那儿记账。你要找维克托，先得弄清楚她这些年为什么还在替你还钱。"],
        ["narr", "他把一枚黄铜秤砣牌放在你手心。「霍尔」两个字是你爹锉的。你们家在这儿掌了三代秤，那时哪家柜台摆着这块牌，收账人就绕门走。", { act: 'staged', duration: 2.35, vo: true }],
        ["hero", "你爹的。七年，没人敢挂出去。"]
      ],
      set: { brum_has_tag: true },
      next: 'n7'
    },

    // ---- 伏笔一：背包带 ----
    n7: {
      say: [
        ["narr", "你把旧背包往肩上提。背带裂开的地方，露出来一截七年前离家时的蓝线。", { act: 'staged', duration: 1.25, vo: true }],
        ["hero", "别硬拽。烂得快的东西，初看总像还能凑合。"]
      ],
      choices: [
        { text: '嗯，路上磨的。回头再说吧。', goto: 'n8' },
        { text: '背带断了，我还知道。工钱少了，谁告诉我？', goto: 'n7_joke' }
      ]
    },
    n7_joke: {
      say: [['hero', '……这话我没法反驳。']],
      next: 'n8'
    },
    n8: {
      set: { mentioned_strap: true },
      say: [
        ['narr', '他又看了一眼那条背带，没再说什么。', { act: 'staged', duration: 0.95 }]
      ],
      next: 'n9'
    },

    // ---- 伏笔二：{smallThing}（每位朋友的专属彩蛋） ----
    n9: {
      set: { mentioned_smallthing: true },
      say: [
        ['me', '对了，来之前我一直惦记着{smallThing}。'],
        ['hero', '哦，那个啊——'],
        ['narr', '窗外有人拿硬币敲柜台，问晚班的钱往哪儿领。他朝关紧的小窗指了指。脚步在窗前停了很久。', { act: 'staged', duration: 1.15, vo: true }]
      ],
      next: 'n10'
    },

    // ---- 扣薪条随人去旧街，原始签收簿由埃尔西保管 ----
    n10: {
      say: [
        ["hero", "这张是丹的。账房说他上周六没来。明早问问你妹妹，那天下午，谁在玛莎店里卸了整船煤。"],
        ["narr", "你在柜窗外站了一会儿。窗上有张告示：「未发工资的申诉，须附已发工资之收据。」", { vo: true }]
      ],
      choices: [
        { text: '行，交给我。', goto: 'n11_ok' },
        { text: '我刚下船，你就使唤我？', if: ['helped_panel'], goto: 'n11_panel' },
        { text: '我刚下船，你就使唤我？', ifNot: ['helped_panel'], goto: 'n11_plain' }
      ]
    },
    n11_ok: {
      say: [['hero', '杂货店门口挂着风铃，很好认。']],
      end: 's02_town'
    },
    n11_panel: {
      say: [
        ['hero', '你板子扶得那么稳，不使唤可惜了。'],
        ['hero', '杂货店门口挂着风铃，很好认。']
      ],
      end: 's02_town'
    },
    n11_plain: {
      say: [
        ['hero', '换我去，她肯念钟点，不见得肯给我看签名。'],
        ['hero', '杂货店门口挂着风铃，很好认。']
      ],
      end: 's02_town'
    }
  }
};
