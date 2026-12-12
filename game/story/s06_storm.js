// 6 月 12 日。复工后穿过拖船道。伤后的练习和目击证人会改变通过暴雨的方式。
// 抉择 6：运务社那条装着枪的煤驳挣断缆绳，船上困着人——先救人（brum_saved），还是先送电池（brum_let_drown）。

export default {
  id: 's06_storm',
  title: '6 月 12 日 · 暴雨中的拖船道',
  mood: 'storm',
  spawn: 'spawn_wave', // 3D：海边小路的起点
  cast: {
    hero: [{ at: 'npc_hero_wave_end', anim: 'idle', face: 'player' }] // 他先冲过去，在前面喊你
  },
  start: 'n1',
  nodes: {
    n1: {
      say: [
        ["narr", "拖船道低处已经过水。七年前你能隔着一个船帮把烟盒抛过去。现在你站在木桩边，得先转头，让右眼看一遍水面，再用鞋尖确定脚下的边。", { if: ['lost_left_eye'], act: { who: 'player', do: 'flood', shot: 'hands' }, vo: true }],
        ["narr", "拖船道低处已经过水，漫到了木桩的第二道铁箍。你的手又摸了一下大衣右边。口袋是空的。", { if: ['brum_killed'], act: { who: 'player', do: 'flood', shot: 'hands' }, vo: true }],
        ["narr", "拖船道低处已经过水，漫到了木桩的第二道铁箍。电池箱的提手只能挂在{heroName}左肩上，他的右手缠着油布。", { if: ['brum_hero_hand'], act: { who: 'hero', do: 'carryLeft', shot: 'hands' }, vo: true }],
        ["narr", "拖船道低处已经过水，漫到了木桩的第二道铁箍。", { ifNot: ['lost_left_eye', 'brum_killed', 'brum_hero_hand'], act: { who: 'player', do: 'flood', shot: 'hands' } }],
        ["hero", "听我报船号。两声是货驳过来，两声之后会涌一下。"],
        ["narr", "下游有一条空驳贴岸等着。船主抬头认人。", { vo: true }]
      ],
      choices: [
        { text: '沿拖船道亲自送电池', goto: 'w1' },
        { text: '请认得你的老乔载一程，绕过漫水段', if: ['side_net'], goto: 'jo_ferry' }
      ]
    },
    jo_ferry: {
      set: { brum_ferried: true },
      say: [
        ['老乔', '白天替我攥过网的手，我还认得。箱子搁中间，我送你们到断桥，后半截得走。'],
        ['narr', '你先用右手够稳扶杆，再把脚从岸上移过去。老乔等你站稳才松篙。', { if: ['lost_left_eye'], vo: true }],
        ['narr', '你抓稳扶杆，把脚从岸上移过去。老乔等你站稳才松篙。', { ifNot: ['lost_left_eye'], vo: true }],
        ['narr', '空驳沿墙穿过漫水段。桥头那盏灯在你身后晃了一下。', { vo: true }]
      ],
      next: 'bridge'
    },

    // ---- 第 1 段：看浪 ----
    w1: {
      system: 'storm',
      stage: 1,
      steps: 4,
      shout: ['hero', '看浪！它退的时候走——别看我，看浪！'],
      button: '走',
      fail: '浪扑了过来。他一把把你拽回了石头后面。',
      success: '你们冲过了最低的那一段。',
      // 3D：用地图里的哪些地方（见 js/world/storm3d.js 开头）
      world: { start: 'spawn_wave', area: 'zone_wave', safe: ['zone_safe_1', 'zone_safe_2', 'zone_safe_3'], end: 'zone_wave_end', hero: 'npc_hero_wave_end', from: '+z' },
      done: 'lamp'
    },

    // ---- 岔口的灯 ----
    lamp: {
      say: [
        ['narr', '小路拐弯的地方是个岔口。', { cut: true }],
        ['narr', '一盏防风灯挂在路牌上，在雨里晃。灯光正好照着往堤顶去的那条路。', { act: { who: 'player', do: 'lantern', shot: 'hands' } }]
      ],
      choices: [
        { text: '看看那盏灯', goto: 'lamp_look' },
        { text: '继续走', goto: 'barge' }
      ]
    },
    lamp_look: {
      set: { noticed_lamp: true },
      say: [
        ['narr', '灯是新挂上去的。挂钩上缠了好几圈油布条——', { act: { who: 'player', do: 'hook', shot: 'hands' }, vo: true }],
        ['narr', '一圈压着一圈，缠得很密。跟工作台桌腿上缠的一模一样。', { act: { who: 'player', do: 'hook', shot: 'hands' }, vo: true }],
        ['hero', '别愣着！']
      ],
      next: 'barge'
    },

    // ---- 抉择 6：沉船 ----
    barge: {
      say: [
        ["narr", "岔口底下，运河涨得发黄。一条煤驳挣断了缆绳，横在闸门前打转。船头漆着运务社的 V。", { act: { who: 'player', do: 'barge', shot: 'wide' }, vo: true }],
        ["narr", "篷布被风掀开一角。底舱码着长条木箱，不是煤。", { act: { who: 'player', do: 'crates', shot: 'wide' } }],
        ["narr", "有人抱着桅杆在喊。灰大衣，没帽子——帽子早被风刮走了。是斯拉特。维克托把他也保了出来。", { ifNot: ['brum_killed'], vo: true }],
        ["narr", "有人抱着桅杆在喊。是运务社那个年轻会计卡弗，平常只会拨算盘。", { if: ['brum_killed'], vo: true }],
        ["hero", "电池再晚一刻钟，闸门一开，下游那两条驳都得撞上。"],
        ["hero", "……你说。"]
      ],
      choices: [
        { text: '先救人。把岸桩上的缆绳甩过去', goto: 'barge_save', set: { brum_saved: true } },
        { text: '先送电池。不回头', goto: 'barge_leave', set: { brum_let_drown: true } }
      ]
    },
    barge_save: {
      say: [
        ["narr", "你把缆绳甩了三次。第三次，他抓住了。你们两个人一起往回拽，手掌磨开了口子。", { vo: true }],
        ["斯拉特", "……为什么？", { ifNot: ['brum_killed'] }],
        ["me", "你得活着去说话。", { ifNot: ['brum_killed'] }],
        ["卡弗", "箱子……箱子是维克托先生叫装的。我都记在账上了。", { if: ['brum_killed'] }],
        ["narr", "煤驳打着转撞上闸门，慢慢沉了下去。长条木箱一只只没进黄水里。", { act: { who: 'player', do: 'sink', shot: 'wide' } }],
        ["hero", "走。晚了。"]
      ],
      next: 'path'
    },
    barge_leave: {
      say: [
        ["narr", "你转过身。喊声在你背后又响了一阵，被雨盖住了。", { act: { who: 'player', do: 'turnAway', shot: 'two' }, vo: true }],
        ["narr", "走到下一个弯，你回头看。闸门前只剩一截桅杆。", { act: { who: 'player', do: 'mast', shot: 'wide' } }],
        ["narr", "{heroName}什么也没说。他把电池箱换到了另一边肩膀上。", { act: { who: 'hero', do: 'switchLoad', shot: 'hands' } }]
      ],
      next: 'path'
    },

    // ---- 窄路：他走在外侧 ----
    path: {
      say: [
        ["narr", "左边是煤栈挡墙，右边是泄水渠。{heroName}走到水一侧，让你用右眼同时看见他和岸边。", { if: ['lost_left_eye'], act: { who: 'hero', do: 'outside', shot: 'two' }, vo: true }],
        ["narr", "左边是煤栈挡墙，右边是泄水渠。{heroName}走到了靠水的那一侧。", { ifNot: ['lost_left_eye'], act: { who: 'hero', do: 'outside', shot: 'two' } }],
        ["hero", "要是我走快了就拉我一下。你不欠我这份逞强。"]
      ],
      choices: [
        { text: '我走外面吧。', goto: 'outer' },
        { text: '（跟着他走）', goto: 'sneeze' }
      ]
    },
    outer: {
      set: { noticed_outerside: true },
      say: [
        ['narr', '你往右边挪了挪。', { act: { who: 'player', do: 'shift', shot: 'two' } }],
        ['narr', '他没说话。脚下一错，又不动声色地换回了外侧。', { act: { who: 'hero', do: 'cross', shot: 'two' } }],
        ['hero', '看路。']
      ],
      next: 'sneeze'
    },
    sneeze: {
      set: { sneezed: true },
      say: [
        ['narr', '他打了个喷嚏。又打了一个。', { act: { who: 'hero', do: 'sneeze', shot: 'face' } }],
        ['hero', '……防水，不防风。']
      ],
      next: 'bridge'
    },

    // ---- 第 2 段：断桥握手 ----
    bridge: {
      say: [
        ["narr", "铁桥接到木栈道的地方塌了一截。你估着断口有两尺，右脚伸到一半才发现还差一截，赶紧收住。", { if: ['lost_left_eye'], act: { who: 'player', do: 'gap', shot: 'wide' }, vo: true }],
        ["narr", "铁桥接到木栈道的地方塌了一截，断口有两尺多，底下的渠水翻着白。", { ifNot: ['lost_left_eye'], act: { who: 'player', do: 'gap', shot: 'wide' }, vo: true }],
        ["narr", "{heroName}已经过去了。他把鞋尖抵在对岸边缘，让你看着那里。", { vo: true }],
        ["hero", "先叫我一声。好，现在才伸手。"]
      ],
      choices: [
        { text: '请他报出断口的位置，握住他的手', goto: 'h1' },
        { text: '用练过的扶栏刻痕找落脚点，再接他的手', if: ['brum_rail'], goto: 'feel_the_rail' }
      ]
    },
    feel_the_rail: {
      say: [
        ['narr', '拇指沿扶栏滑到最后一道刻痕。你把头转过去，等右眼里两道边线齐了才移过去一只脚。', { vo: true }],
        ['hero', '我手在这。'],
        ['narr', '你扣住他的胳膊，自己迈完这一步。左边依旧漆黑。', { vo: true }]
      ], next: 'slope'
    },
    h1: {
      system: 'storm',
      stage: 2,
      holdMs: 2000,
      shout: ['hero', '别松手。我抓得住你。'],
      prompt: '他朝你伸出手。',
      button: '握住他的手\n（按住）',
      fail: '你的手滑了一下，退回了栈道这头。',
      success: '他攥住你的手腕，把你拽了过去。',
      world: { start: 'spawn_gap', land: 'spawn_gap_far', hero: 'npc_hero_gap_far' },
      done: 'slope'
    },

    // ---- 第 3 段之前：要不要接过电池 ----
    slope: {
      say: [
        ['narr', '两个人都在喘气。他松开手，又把电池箱扛了起来。', { act: { who: 'hero', do: 'liftLoad', shot: 'hands' }, vo: true }],
        ['narr', '上山的坡很陡，泥水往下淌。', { cut: true }],
        ['narr', '他走得越来越慢。', { act: { who: 'hero', do: 'slow', shot: 'two' } }]
      ],
      choices: [
        { text: '我来扛一段。', goto: 'take', set: { battery_taken: true } },
        { text: '（跟在他后面）', goto: 'follow' }
      ]
    },

    take: {
      say: [
        ['hero', '……你行吗？'],
        ['narr', '你没回答，把箱子扛上了肩。', { act: { who: 'player', do: 'takeLoad', shot: 'hands' } }],
        ['narr', '比看起来重得多。', { vo: true }]
      ],
      next: 'climb_heavy'
    },
    climb_heavy: {
      system: 'storm',
      stage: 3,
      taps: 8,
      heavy: true,
      button: '往上走',
      lines: [
        '每一步，脚都往泥里陷。',
        '肩膀开始发麻。',
        '雨顺着领口灌进去。',
        '你听见自己在喘气。',
        '他走在旁边，一只手虚扶着箱子的另一头。',
        '原来这么沉。',
        '快到了。',
        '再一步。'
      ],
      success: '你把箱子放在了坡顶。',
      world: { start: 'spawn_slope', end: 'zone_slope_top', hero: 'npc_hero_slope' },
      done: 'top'
    },

    follow: {
      say: [['narr', '他扛着箱子走在前面。', { act: { who: 'hero', do: 'ahead', shot: 'two' } }]],
      next: 'climb_light'
    },
    climb_light: {
      system: 'storm',
      stage: 3,
      taps: 4,
      button: '往上走',
      lines: [
        '坡很陡，泥水往下淌。',
        '他越走越慢，喘气声被风吹得断断续续。',
        '他停了一下，又接着往上走。',
        '你走到了他前面。'
      ],
      world: { start: 'spawn_slope', end: 'zone_slope_top', hero: 'npc_hero_slope' },
      done: 'wait'
    },
    wait: {
      say: [['narr', '你回头看了一眼。他落在后面好几步，弯着腰。', { act: { who: 'hero', do: 'rest', shot: 'two' } }]],
      choices: [
        { text: '停下来等他', goto: 'wait_yes', set: { kind_waited: true } },
        { text: '继续往上走', goto: 'wait_no' }
      ]
    },
    wait_yes: {
      say: [
        ['narr', '你站在雨里等他。', { act: { who: 'player', do: 'wait', shot: 'two' } }],
        ['narr', '他走上来，看了你一眼，什么也没说，只是朝坡顶抬了抬下巴。', { act: { who: 'hero', do: 'catchUp', shot: 'two' } }]
      ],
      next: 'top'
    },
    wait_no: {
      say: [
        ['narr', '你先到了坡顶。', { cut: true }],
        ['narr', '过了好一会儿，他才扛着箱子上来。他把箱子放下，弯着腰喘了很久。', { act: { who: 'hero', do: 'setDown', shot: 'two' }, vo: true }]
      ],
      next: 'top'
    },

    top: {
      say: [
        ["narr", "你们赶到信号楼时，埃尔西还站在听证桌旁。她一只手按住散会铃，另一只手捏着被雨浸湿的薪袋。", { vo: true }],
        ["埃尔西", "来得正好。他们正准备把我算成两个人，好凑够散会的人数。"]
      ],
      end: 's07_station'
    }
  }
};
