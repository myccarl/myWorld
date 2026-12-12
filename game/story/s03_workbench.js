// 3 月 18 日。把旧泵的开机记录与工资账逐项核对，查出缺勤记录里的疑点。
// 抉择 3：内尔把动过钟簿的书记员匹克领进修理间——逼他写（brum_pressed，他连夜跑了），还是跟他交易（brum_deal，他答应到复核会上作证）。

export default {
  id: 's03_workbench',
  title: '3 月 18 日 · 修理间核账',
  mood: 'noon',
  indoor: true, // 声音：在屋里，外面的声音变闷
  spawn: 'spawn_workbench', // 3D：工作台小屋里
  cast: {
    hero: [{ at: 'npc_hero_workbench', anim: 'crouch' }], // 蹲在电源箱前查电压
    cat: [{ if: ['noticed_catbowl'], at: 'npc_cat_workbench', anim: 'idle' }] // 看过小碗之后，猫进来吃饭
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "两星期后，灰闸的修理台上晒着十八张纸。你把同样的日期排成两列，一列是泵房班表，一列是工价处的结账钟点。", { act: { who: 'player', do: 'compare', shot: 'hands' }, vo: true }],
        ["hero", "我以前只会拧螺丝。你妹妹教了我个省钱的法子，叫对账。"]
      ],
      next: 'n2'
    },
    n2: {
      sfx: 'hum', // 声音：收音机"嗡——"
      set: { clue_hum: true },
      say: [
        ['hero', '铜线和保险丝我先换上，试一下。'],
        ['narr', '他换好零件，合上电闸。墙角仪表的指针抖了抖，立了起来。', { act: { who: 'player', do: 'meterUp', shot: 'hands' } }],
        ['hero', '……好了？'],
        ['narr', '半分钟后，桌上的收音机先"嗡——"地响了一阵。', { act: { who: 'player', do: 'radio', shot: 'hands' }, vo: true }],
        ['narr', '指针"啪"地掉回了零。', { act: { who: 'player', do: 'meterDown', shot: 'hands' } }],
        ['hero', '没好。']
      ],
      next: 'n3'
    },
    n3: {
      set: { notebook_open: true },
      say: [
        ["hero", "你看这七个人。他们在泵房值班，正好是账上说他们没到的时候。"],
        ["narr", "他把本子推给你，没替你翻页。", { act: { who: 'player', do: 'ledger', shot: 'hands' } }],
        ["hero", "先找得到原因，再去找该付钱的人。不然他又会说，是钟要吞饭。"]
      ],
      next: 'hub'
    },

    hub: {
      hub: true,
      goal: '在工作台找找线索，想通了就打开笔记本',
      say: [['hero', '我再查查电源。你随便看看，有想法了跟我说。']],
      backSay: [['narr', '他在旁边拧螺丝，嘴里小声念着电压。', { act: { who: 'player', do: 'screw', shot: 'hands' }, vo: true }]],
      choices: [
        { text: '我有个想法……（打开笔记本推理）', goto: 'reason' }
      ]
    },

    // ================= 调查点 =================
    plans: {
      say: [
        ["narr", "墙上三张被划掉的估价单：换铃舌、换继电器、重买一座钟。", { act: { who: 'player', do: 'estimates', shot: 'hands' } }],
        ["hero", "我换过第一样，自掏腰包。拿去报销，人家说修好以后才能证明修过。"]
      ]
    },
    log: {
      set: { clue_log: true },
      say: [
        ["narr", "连续十四天的钟簿，上午字行齐整，傍晚的红圈扎成一串。红圈旁边贴着矿工姓名，那都是被划掉的工时。", { act: { who: 'player', do: 'hours', shot: 'hands' }, vo: true }]
      ]
    },
    tide: {
      set: { clue_tide: true },
      say: [
        ["narr", "放闸簿记着每天的交会船次。红铅笔沿着傍晚六点的横行，划到「两艘煤驳同时入闸」。", { act: { who: 'player', do: 'tide', shot: 'hands' } }],
        ["hero", "水位抬起来，旧煤栈墙上的黑线就挨到接线盒了。"]
      ]
    },
    wiring: {
      set: { clue_wiring: true },
      say: [
        ["narr", "一张折破的布图。排水泵的粗电缆和计时铃的细线，都从旧煤栈贴水的铁盒分出去。", { act: { who: 'player', do: 'diagram', shot: 'hands' }, vo: true }],
        ["hero", "现在肯拆这个盒子，只要一刻钟。要给它换位置，他们说得先等盒子本人提出申请。"]
      ]
    },
    catbowl: {
      set: { noticed_catbowl: true },
      say: [
        ['narr', '桌子底下放着一个小碗，碗里有半碗猫粮。', { act: { who: 'player', do: 'food', shot: 'hands' } }],
        ['hero', '这猫不是我的。'],
        ['narr', '话音刚落，门口探进来一个灰脑袋。是旧街上那只猫。', { act: { who: 'cat', do: 'peek', shot: 'hands' }, vo: true }],
        ['narr', '它熟门熟路地走到桌子底下，低头吃了起来。', { act: { who: 'cat', do: 'eat', shot: 'hands' } }],
        ['hero', '……它自己这么觉得。']
      ]
    },

    // 每位朋友的专属彩蛋：他记住了你清晨随口提的那件事（文字在配置的 smallThingDone 里）
    smallthing: {
      set: { noticed_smallthing: true },
      say: [
        ['narr', '{smallThingDone}', { act: { who: 'player', do: 'keepsake', shot: 'hands' }, vo: true }],
        ['hero', '哦，那个。顺路。']
      ]
    },

    // ================= 推理 =================
    reason: {
      system: 'notebook',
      done: 'solved',
      back: 'hub',
      intro: '选 2–3 条你觉得有关系的线索，然后去试试。',
      trying: [['narr', '你们照着这个想法，试了一遍。', { cut: true }]],
      rules: [
        {
          all: ['clue_freezer', 'clue_tide', 'clue_wiring'],
          correct: true,
          say: [
            ['me', '街口的排水泵一启动，电线上就会"抖"一下。'],
            ['me', '平时没事。可要是放闸，旧码头那个接线盒……'],
            ['hero', '……会进水。'],
            ['narr', '他愣了两秒，抓起外套。', { act: { who: 'hero', do: 'pause', shot: 'face' }, vo: true }],
            ['hero', '电线和信号线挤在一个盒子里，一泡水，干扰就窜过去了。'],
            ['hero', '钟机没坏。他们拿一台受潮的钟给人扣了三个礼拜的钱。'],
            ['hero', '走，去旧码头。']
          ]
        },
        {
          all: ['clue_freezer', 'clue_tide'],
          none: ['clue_wiring'],
          say: [
            ['hero', '排水泵在街区那头，闸水在码头这头。'],
            ['hero', '它们俩得在什么地方碰上才行啊……']
          ]
        },
        {
          all: ['clue_freezer'],
          none: ['clue_tide'],
          say: [
            ['hero', '早上排水泵也在转，信号好好的。'],
            ['hero', '不过……有道理。可能不是它一个人的事。']
          ]
        },
        {
          all: ['clue_tide'],
          none: ['clue_freezer'],
          say: [
            ['hero', '放闸又不会咬电线……吧？'],
            ['hero', '方向不坏。还差点什么。']
          ]
        }
      ],
      fallback: [
        [['hero', '嗯……有道理，但不对。方向不坏。']],
        [['hero', '这个我第二周就试过了。'], ['hero', '你比我那时候快。']],
        [['hero', '我也这么想过。然后它当着我的面又断了一次。']]
      ],
      hints: [
        [['hero', '（自言自语）上午好好的，一到傍晚就不行……傍晚有什么不一样？']],
        [['hero', '（自言自语）杂货店那边灯一暗，我这儿就断……线是怎么走过来的来着？']],
        [['hero', '（自言自语）排水泵、闸水……得有个地方，让它们俩挨上。']]
      ]
    },

    solved: {
      say: [
        ["narr", "你把三页证据钉在一起，递到工价处。小窗「咔」地关上。", { act: { who: 'player', do: 'evidence', shot: 'hands' }, vo: true }],
        ["narr", "其后两个礼拜，埃尔西每次交货都要一张回执。四月的头一个星期，她带来了第十三张，终于有一张上面写着「准予复验」。", { act: { who: 'player', do: 'approved', shot: 'hands' }, vo: true }]
      ],
      next: 'clerk'
    },

    // ---- 抉择 3：书记员匹克 ----
    clerk: {
      say: [
        ["narr", "复验的前一夜，内尔把一个人领进了修理间。工价处的书记员匹克，帽子攥在手里，帽檐都捏软了。", { vo: true }],
        ["内尔", "他在后巷转了三圈。我说，霍尔家的人请他喝茶。"],
        ["匹克", "钟……钟是运务社叫人动的。我只管记。七年前那本钟簿，也是我抄的。"],
        ["匹克", "我可以写下来。可写了，我就得离开伯明翰。我有个女儿。"],
        ["narr", "{heroName}没说话。他把匹克的右手轻轻按在台虎钳上，没有拧。然后他看着你。", { act: { who: 'hero', do: 'glance', shot: 'face' }, vo: true }]
      ],
      choices: [
        { text: '（点头）', goto: 'clerk_press', set: { brum_pressed: true, hero_sent_pick: true } },
        { text: '「把手松开。我们换个说法。」', goto: 'clerk_deal', set: { brum_deal: true } }
      ]
    },
    clerk_press: {
      say: [
        ["narr", "{heroName}把手柄摇了半圈。匹克叫出了声。", { vo: true }],
        ["narr", "他写了。字抖得厉害，可每一行底下都签了名。", { act: { who: 'player', do: 'statement', shot: 'hands' }, vo: true }],
        ["hero", "……够了。"],
        ["narr", "第二天一早，匹克的屋子空了。窗台上那盆天竺葵也没了。", { vo: true }]
      ],
      end: 's04_fix'
    },
    clerk_deal: {
      say: [
        ["me", "你今晚只签个名字。等复核会那天，当着所有人，把正文写完。"],
        ["匹克", "……当着维克托？"],
        ["me", "当着维克托。到那天之前，霍尔家的人看着你的门。"],
        ["narr", "他想了很久，在白纸最底下签了名字。只签了名字。", { act: { who: 'player', do: 'signature', shot: 'hands' }, vo: true }],
        ["narr", "{heroName}把台虎钳摇松，送他出门。回来的时候问你：", { vo: true }],
        ["hero", "他会来吗？"],
        ["me", "会。"]
      ],
      end: 's04_fix'
    }
  },

  hotspots: [
    { id: 'plans', anchor: 'hs_plans', label: '墙上划掉的方案', goto: 'plans' },
    { id: 'log', anchor: 'hs_log', label: '他的故障日志', goto: 'log' },
    { id: 'tide', anchor: 'hs_tide', label: '门边的放闸簿', goto: 'tide' },
    { id: 'wiring', anchor: 'hs_wiring', label: '桌上的线路图', goto: 'wiring' },
    { id: 'catbowl', anchor: 'hs_catbowl', label: '桌子底下的小碗', goto: 'catbowl' },
    { id: 'smallthing', anchor: 'hs_smallthing', label: '门口柜子上的东西', if: ['mentioned_smallthing'], goto: 'smallthing' }
  ]
};
