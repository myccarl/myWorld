// 4 月 2 日。在旧煤栈复验，请书记员亲眼看见计时铃误报。
// 抉择 4：当晚劳森探长要你当线人（维克托的驳船在运军工厂流出来的枪）——答应 / 拒绝 / 假意答应。
// 回家路上，你看见埃尔西从运务社出来（第 5 章揭开）。

export default {
  id: 's04_fix',
  title: '4 月 2 日 · 旧煤栈复验',
  mood: 'afternoon',
  spawn: 'spawn_junction', // 3D：旧码头接线盒前
  cast: {
    hero: [{ at: 'npc_hero_junction', anim: 'crouch' }]
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "四月二日。工价处的书记员守在旧煤栈，拿一只表专记你们拆盖子的时间。", { vo: true }],
        ["工价处书记员", "我只给看得见的东西签字。"],
        ["hero", "好极了。待会儿麻烦您别眨眼。"]
      ],
      choices: [{ text: '拧开盖子', goto: 'n2' }]
    },
    n2: {
      fx3d: { lid: 'open' }, // 3D：接线盒的盖子掀开
      say: [
        ['narr', '盖子一掀开，一股湿煤味。', { act: 'staged', duration: 1.4, vo: true }],
        ['narr', '盒子底部一圈水渍，已经干了，留下白白的煤泥印。', { act: { who: 'player', do: 'stain', shot: 'hands' } }],
        ['narr', '粗的电线和细的信号线挤在一起，贴得紧紧的。', { act: { who: 'player', do: 'wires', shot: 'hands' } }],
        ['narr', '他蹲下来，看了很久。', { act: { who: 'hero', do: 'kneel', shot: 'two' } }],
        ['hero', '两船放闸时，水就漫到这儿。']
      ],
      next: 'n3'
    },
    n3: {
      say: [
        ["hero", "玛莎太太，听得见吗？请泵房再开一次。"],
        ["玛莎太太", "（电话里）听得见。我来记数。"],
        ["narr", "泵轮一转，旧盒进水的细线把计时铃的针拉低一格。书记员的怀表还在走。他低头，在你的复验纸上签了名。", { act: { who: 'player', do: 'meterDip', shot: 'hands' }, vo: true }]
      ],
      next: 'fix1'
    },

    // ---- 合作修理 ----
    fix1: {
      say: [
        ["hero", "已经停电。你认认图上的夹子，把标「铃」的布签挑出来，我去接干燥的线排。"]
      ],
      choices: [
        { text: '拧左边那颗螺丝', goto: 'fix1_left' },
        { text: '拧右边那颗螺丝', goto: 'fix2' }
      ]
    },
    fix1_left: {
      say: [
        ["hero", "那是泵的布签。你看，字底下有个小叶轮。铃在哪边？"]
      ],
      next: 'fix1'
    },
    fix2: {
      say: [
        ['narr', '你拧下螺丝。他把信号线小心地挪到盒子另一边，用布扎带固定好。', { act: { who: 'player', do: 'separate', shot: 'hands' } }],
        ['hero', '封缝蜡。我包里，蓝色那盒。']
      ],
      choices: [
        { text: '（递给他蓝色那盒）', goto: 'fix3' },
        { text: '（递给他红色那盒）', goto: 'fix2_red' }
      ]
    },
    fix2_red: {
      say: [
        ['hero', '那是我的护手霜。'],
        ['hero', '……别笑。煤灰咬裂手指。']
      ],
      next: 'fix2_again'
    },
    fix2_again: {
      say: [['hero', '蓝色那盒。']],
      choices: [{ text: '（递给他蓝色那盒）', goto: 'fix3' }]
    },
    fix3: {
      fx3d: { lid: 'close' },
      say: [
        ['narr', '他把封缝蜡压入盒盖，又在底下垫高了两块砖。', { act: { who: 'player', do: 'seal', shot: 'hands' } }],
        ['hero', '盖上吧。'],
        ['narr', '你把盖子盖回去，拧紧最后一颗螺丝。', { act: { who: 'player', do: 'closeBox', shot: 'hands' } }]
      ],
      next: 'fix4'
    },
    fix4: {
      say: [
        ["hero", "请再开泵。"],
        ["玛莎太太", "（电话里）两点十分整。我记好了。"],
        ["narr", "指针稳住。十八张出勤纸都对上了。书记员把这三星期误扣的钟点逐行改回黑字。", { act: { who: 'player', do: 'steady', shot: 'hands' }, vo: true }],
        ["narr", "{heroName}却没笑。他从贴身口袋取出一张七年前的蓝联，四角都磨成了绒。", { act: { who: 'player', do: 'blue', shot: 'hands' }, vo: true }],
        ["hero", "当年那二十七只薪袋，是我给维克托送进拖轮账房的。我十六岁。我爹靠那条船吃饭，他问我想不想叫我爹失业。我闭了嘴。"],
        ["hero", "这联有他亲笔签收。你要去追他，我跟你去。"]
      ],
      next: 'ret'
    },

    // ---- 螺丝刀 ----
    ret: {
      say: [['narr', '你手里还攥着那把螺丝刀。', { act: { who: 'player', do: 'tool', shot: 'hands' } }]],
      choices: [
        { text: '把螺丝刀还给他', goto: 'ret_yes', set: { kind_screwdriver: true } },
        { text: '（先揣着）', goto: 'out' }
      ]
    },
    ret_yes: {
      say: [
        ['hero', '哦，谢了。我差点忘了。'],
        ['narr', '他接过去，在衣服上擦了擦，揣回兜里。', { act: { who: 'player', do: 'putTool', shot: 'hands' } }]
      ],
      next: 'out'
    },

    out: {
      say: [
        ["narr", "复验单回了工价处，七年前的蓝联你留下。埃尔西接连三天来核笔迹，每次都带着她自己的墨水。", { act: { who: 'player', do: 'blue', shot: 'hands' }, vo: true }]
      ],
      next: 'lawson'
    },

    // ---- 抉择 4：探长 ----
    lawson: {
      say: [
        ["narr", "那天晚上，劳森探长在警署后屋请你喝一杯。炉子很小，威士忌很次。", { act: { who: 'player', do: 'whisky', shot: 'hands' }, vo: true }],
        ["劳森", "复验的事我听说了。漂亮。可工钱是小账。"],
        ["劳森", "维克托的驳船，底舱运的不全是煤。军工厂上个月丢了一批枪，有人看见它们在灰闸下了船。"],
        ["劳森", "你在他身边转，我在你身后看。他倒了，你那笔旧账也就清了。"],
        ["劳森", "至于你回来头一天在秤房揍了谁——警署记性不好。", { if: ['brum_struck'] }],
        ["劳森", "我还有三年退休。我就想这三年安静点。"]
      ],
      choices: [
        { text: '「行。」', goto: 'lawson_yes', set: { brum_informer: true } },
        { text: '「我不替警察干活。」', goto: 'lawson_no', set: { brum_refused: true } },
        { text: '「行。」（你没打算真告诉他什么）', goto: 'lawson_feint', set: { brum_feint: true } }
      ]
    },
    lawson_yes: {
      say: [
        ["劳森", "每礼拜五，街口报摊。买一份《邮报》，要说的话折在第三版。"],
        ["narr", "你出门时，他已经在给自己倒第二杯了。", { act: { who: 'player', do: 'refill', shot: 'hands' } }]
      ],
      next: 'elsie_seen'
    },
    lawson_no: {
      say: [
        ["劳森", "你会的。只是现在还不知道。"],
        ["narr", "他把你那杯酒倒回了瓶子里，一滴也没洒。", { act: { who: 'player', do: 'returnDrink', shot: 'hands' } }]
      ],
      next: 'elsie_seen'
    },
    lawson_feint: {
      say: [
        ["narr", "你答应得很痛快。他看了你一会儿，笑了。", { vo: true }],
        ["劳森", "霍尔家的人说「行」的时候，我爹教过我别全信。没关系。我也不全说。"]
      ],
      next: 'elsie_seen'
    },
    elsie_seen: {
      say: [
        ["narr", "回家的路上，你经过运务社。楼上的灯还亮着。门开了，一个人走出来，把围巾拉到下巴。", { vo: true }],
        ["narr", "是埃尔西。她没看见你。你站在煤栈的阴影里，等她走远了才动。", { vo: true }],
        ["narr", "第二天，维克托来信，说下次发薪日愿意当众回话。落款依然是你从前替他设计的那个花体 V。", { act: { who: 'player', do: 'vale', shot: 'hands' }, vo: true }]
      ],
      end: 's05_warning'
    }
  }
};
