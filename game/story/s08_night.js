// 6 月 13 日凌晨。复核会散了，回到修理间。全作情感核心：不解释、没有安慰选项；
// 他开不开口，取决于你愿不愿意安静地坐着。
// 他在打字机上写的东西，取决于第 5 章那三秒：
//   挡枪（lost_left_eye）  → 给二十七个工友的信，和一张给你的路图
//   拔枪（brum_killed）    → 一份口供：开枪的人写成了他自己
//   没动（brum_hero_hand） → 左手一根手指，敲给二十七个工友的信
// 三个版本的 silence 节点共用同一套动作，只有他说的话不同。

const actions = [
  { id: 'sit', text: '在他旁边坐下' },
  {
    id: 'water',
    text: '递一杯热水',
    if: ['sneezed'],
    set: { noticed_raincoat: true },
    say: [
      ['narr', '你倒了一杯热水，放在他手边。', { act: { who: 'player', do: 'tea', shot: 'hands' } }],
      ['hero', '……谢谢。'],
      ['narr', '他捧着杯子，没有喝，就那么捧着。', { act: { who: 'hero', do: 'cup', shot: 'hands' } }]
    ]
  },
  {
    id: 'cables',
    text: '把散乱的回执按工号排好',
    say: [
      ['narr', '你把二十七张回执按工号分好，缺角的那张摆在最上面。', { act: { who: 'player', do: 'sort', shot: 'hands' } }],
      ['narr', '打字机声停了一下，又响起来。', { act: { who: 'hero', do: 'restart', shot: 'hands' } }]
    ]
  },
  {
    id: 'sea',
    text: '看窗外的运河',
    say: [
      ['narr', '窗外的渠水被煤栈窗灯切成一段段。拖绳轻轻碰着砖岸。', { act: { who: 'player', do: 'reflections', shot: 'wide' } }],
      ['narr', '远处，两条窄驳的尾灯正慢慢靠进船坞。', { act: { who: 'player', do: 'sternLights', shot: 'wide' } }]
    ]
  },
  { id: 'leave', text: '回沙发上去' }
];

const silence = (speech, after, pauseLine = ['narr', '他敲键盘的手，停了下来。', { act: { who: 'hero', do: 'stopKeys', shot: 'hands' } }]) => ({
  system: 'silence',
  intro: ['narr', '他没有回头。', { act: 'staged', duration: 1.2 }],
  actions,
  pauseLine,
  speech,
  after,
  leaveLabel: '离开',
  done_leave: 'leave_end',
  done_stay: 'stay_end'
});

const ANY = ['lost_left_eye', 'brum_killed', 'brum_hero_hand'];

export default {
  id: 's08_night',
  title: '6 月 13 日凌晨 · 打字机旁',
  mood: 'night',
  music: 'night', // 声音：主旋律钢琴慢版
  indoor: true,
  spawn: 'spawn_sofa', // 3D：在沙发上醒来
  cast: {
    hero: [{ at: 'npc_hero_desk', anim: 'type' }] // 背对你坐在打字机前
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "六月十三日凌晨。{heroName}带你回修理间，给你倒了杯茶。你把杯沿贴在右嘴角，分三口才喝下一口。他等你放稳了才开口。", { if: ['lost_left_eye'], act: { who: 'player', do: 'tea', shot: 'hands' }, vo: true }],
        ["narr", "六月十三日凌晨。{heroName}带你回修理间。你把大衣挂到门后，右边的口袋空空地垂着。他看了那个口袋一眼，没说什么。", { if: ['brum_killed'], vo: true }],
        ["narr", "六月十三日凌晨。{heroName}带你回修理间。门是他用肩膀顶开的，右手还吊在胸前。", { if: ['brum_hero_hand'], vo: true }],
        ["narr", "六月十三日凌晨。{heroName}带你回修理间。", { ifNot: ANY, cut: true }],
        ["narr", "你的袖口湿了一截，一路都没干。他没问。", { if: ['brum_v_killed'], vo: true }],
        ["hero", "我有封信要写。你睡沙发，还是从前那条毯子。"]
      ],
      next: 'n2'
    },
    n2: {
      say: [
        ["narr", "你被打字机铃惊醒。起身时忘了看左边，膝盖撞上矮凳。你扶正它，转头重新量了一遍矮凳到墙的距离。", { if: ['lost_left_eye'], vo: true }],
        ["narr", "你梦见秤房。醒来的时候，右手已经伸进了空口袋。", { if: ['brum_killed'], act: { who: 'player', do: 'pocket', shot: 'hands' }, vo: true }],
        ["narr", "打字机响一下，停很久，再响一下。你是被那些停顿吵醒的。", { if: ['brum_hero_hand'], act: { who: 'hero', do: 'singleKey', shot: 'hands' }, vo: true }],
        ["narr", "你被打字机铃惊醒。", { ifNot: ANY, vo: true }],
        ["narr", "桌边一盏灯亮着。", { cut: true }]
      ],
      next: 'look'
    },

    look: {
      hub: true,
      sfx: 'typing', // 声音：打字机（沉默那一段他停手时，打字机声也停）
      say: [
        ["narr", "他把白纸卷进打字机，旁边的透光抄图板上压着两本钟簿。右手打字，左手按着七年前那张蓝联的折痕。", { if: ['lost_left_eye'], act: { who: 'hero', do: 'typeBlue', shot: 'hands' }, vo: true }],
        ["narr", "他把白纸卷进打字机。纸头印着警署的公文格子。他打得很快，像怕自己停下来。", { if: ['brum_killed'], act: { who: 'hero', do: 'typePolice', shot: 'hands' }, vo: true }],
        ["narr", "他用左手一根手指敲键。右手搁在桌上，纱布底下的手指弯不过来。修了一半的钟摆在旁边，摆锤垂着。", { if: ['brum_hero_hand'], act: { who: 'hero', do: 'singleKey', shot: 'hands' }, vo: true }],
        ["narr", "他把白纸卷进打字机，旁边压着那张蓝联。", { ifNot: ANY, act: { who: 'hero', do: 'typeBlue', shot: 'hands' } }]
      ],
      backSay: [['narr', '打字机声很轻。一下，一下。', { act: { who: 'hero', do: 'restart', shot: 'hands' } }]],
      choices: [
        { text: '走过去', goto: 'night', ifNot: ['brum_killed', 'brum_hero_hand'] },
        { text: '走过去', goto: 'night_shot', if: ['brum_killed'] },
        { text: '走过去', goto: 'night_hand', if: ['brum_hero_hand'] }
      ]
    },

    // ---- 打字机旁的纸（每个版本一张） ----
    screen: {
      set: { noticed_route: true },
      say: [
        ["narr", "第一张纸写给二十七个工友。他把当年送薪袋的那一趟路、谁收了钱、谁看见了，都用第一人称写了一遍。落款那行没有空着。", { act: { who: 'player', do: 'letter', shot: 'hands' }, vo: true }],
        ["narr", "另有一张给你的路图。沿街扶手、换侧的路沿、可以歇脚的店，都标在了纸的右半边。你没有把它折起来。", { if: ['lost_left_eye'], act: { who: 'player', do: 'map', shot: 'hands' }, vo: true }]
      ]
    },
    screen_shot: {
      set: { noticed_confession: true },
      say: [
        ["narr", "你看见第一行：「四月十一日，在灰闸秤房向斯拉特开枪的人，是我。」", { act: { who: 'player', do: 'confession', shot: 'hands' }, vo: true }],
        ["narr", "下面写着开枪的人站在哪里、隔着几步、枪从哪个口袋里拿出来。写的是你站的地方，你的口袋。", { vo: true }],
        ["narr", "签名那一栏，打的是他自己的名字。", { vo: true }]
      ]
    },
    screen_hand: {
      set: { noticed_onefinger: true },
      say: [
        ["narr", "第一张纸写给二十七个工友。错字很多。每个错字都用 x 盖掉重打，没有一处用笔改。", { act: { who: 'player', do: 'errors', shot: 'hands' }, vo: true }],
        ["narr", "底下压着一张修理单。客户一栏写着你的名字：「怀表一只。等我手好。」", { act: { who: 'player', do: 'repair', shot: 'hands' }, vo: true }]
      ]
    },

    // ---- 沉默 ----
    night: silence(
      [
        ['hero', '把那张蓝联交出来的时候，我盼你揍我一顿。', 4000],
        ['hero', '那样我就能算还了。', 4500],
        ['hero', '结果是你替我挨了那一下。', 6000],
        ['hero', '……你去睡吧。我再弄一会儿。', 4000]
      ],
      [
        ['narr', '他没再说话。你也没有。', { cut: true }],
        ['narr', '闸水声。台灯下的一叠复写纸。', { act: { who: 'player', do: 'carbonStack', shot: 'hands' } }],
        ['narr', '打字机声又响了起来，很慢。', { act: { who: 'hero', do: 'restart', shot: 'hands' } }]
      ]
    ),
    night_shot: silence(
      [
        ['hero', '验尸庭说你是自卫。我信。', 4500],
        ['hero', '可要是哪天，有人不信了——', 6000],
        ['hero', '开枪的是我。你记住。', 6500],
        ['hero', '……去睡吧。', 4000]
      ],
      [
        ['narr', '他把那张纸从打字机里抽出来，对折，再对折。', { act: { who: 'hero', do: 'fold', shot: 'hands' } }],
        ['narr', '闸水声。台灯下，打字机空着。', { act: { who: 'player', do: 'empty', shot: 'hands' } }],
        ['narr', '他就那么坐着，手按在叠好的纸上。', { act: { who: 'hero', do: 'holdPaper', shot: 'hands' } }]
      ]
    ),
    night_hand: silence(
      [
        ['hero', '别看我的手。', 4000],
        ['hero', '那一秒你要是动了，躺在秤盘边上的就是你。', 6000],
        ['hero', '我宁可是这只手。', 6500],
        ['hero', '……就是钟得慢点修了。你去睡吧。', 4500]
      ],
      [
        ['narr', '他没再说话。你也没有。', { cut: true }],
        ['narr', '闸水声。修了一半的钟，摆锤还垂着。', { act: { who: 'player', do: 'clock', shot: 'hands' } }],
        ['narr', '那根手指又落在键上。一下。很久。又一下。', { act: { who: 'hero', do: 'singleKey', shot: 'hands' } }]
      ],
      ['narr', '那根手指停在键上，没有按下去。', { act: { who: 'hero', do: 'stopKeys', shot: 'hands' } }]
    ),

    leave_end: {
      say: [
        ['hero', '嗯，晚安。'],
        ['narr', '他没有回头。打字机声又响了起来。', { act: { who: 'hero', do: 'restart', shot: 'hands' }, vo: true }],
        ['narr', '你回到沙发上，躺了很久，才又睡着。', { vo: true }]
      ],
      end: 's09_daybreak'
    },
    stay_end: {
      say: [
        ['narr', '你站起来。', { act: { who: 'player', do: 'rise', shot: 'two' } }],
        ['hero', '……晚安。'],
        ['narr', '这一次，他回头看了你一眼。', { act: { who: 'hero', do: 'lookBack', shot: 'face' } }],
        ['narr', '你回到沙发上。那盏灯又亮了很久。', { vo: true }]
      ],
      end: 's09_daybreak'
    }
  },

  hotspots: [
    { id: 'screen', anchor: 'hs_screen', label: '看看打字机旁的纸', goto: 'screen', once: true, ifNot: ['brum_killed', 'brum_hero_hand'] },
    { id: 'screen_shot', anchor: 'hs_screen', label: '看看打字机里那张纸', goto: 'screen_shot', once: true, if: ['brum_killed'] },
    { id: 'screen_hand', anchor: 'hs_screen', label: '看看打字机旁的纸', goto: 'screen_hand', once: true, if: ['brum_hero_hand'] }
  ]
};
