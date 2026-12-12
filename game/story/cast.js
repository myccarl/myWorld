// 角色表（3D 模式用）。
//   speaker：剧情里说话人的写法（'hero'、'奶奶'……），说话时镜头会转向这个角色
//   kind：human 人 / cat 猫
//   height：身高（米）
//   colors：占位角色的颜色（top 上衣 / bottom 裤子 / skin 皮肤 / hair 头发；猫是 fur / dark）
//   model：真正的模型文件（放在 game/assets/characters/ 下），有了就填，例如 'characters/hero.glb'；
//          不填就用占位角色。faceFix：模型的朝向修正（大多数模型不用改）。
//
// 每个场景里谁在哪、在干什么，写在场景文件的 cast 字段里（见 s01_dawn.js、s02_town.js）。

// 玩家自己的外形：有了模型就填 model（例如 'characters/player.glb'），不填就用占位小人
// Rocketbox Business_Male_03（MIT）改 1920 年代炭灰人字呢三件套 + 鸭舌帽，旧版：rb_dockhand_player.glb
export const playerDef = { height: 1.81, model: 'characters/rb_suit_player.glb' };
// 缺省使用货场工装男主角；专属配置可指定女版。
export const playerVariants = {
  f: { height: 1.7, model: 'characters/rb_suit_female.glb' }, // Rocketbox Business_Female_03 套裙 + 钟形帽，旧版：rb_female_14.glb
  m: playerDef
};

// Deferred roles have no open-world schedule. A story shot requests them
// before the first line and returns them when the line ends.
function guest(speaker,model,height){
  return {speaker,model:'characters/'+model+'.glb',height,kind:'human',defer:true,
    colors:{top:0x4c4941,skin:0xbd957e,hair:0x352a21}};
}
export default {
  brown:guest('布朗太太','rb_suit_brown',1.64),
  lawson:guest('劳森','rb_work_lawson',1.80),
  dan:guest('丹','rb_work_dan',1.70),
  peake:guest('匹克','rb_work_peake',1.69),
  carver:guest('卡弗','rb_work_carver',1.77),
  victor:guest('维克托','rb_suit_victor',1.76),
  slater:guest('斯拉特','rb_work_slater',1.86),
  elsie: {
    speaker:'埃尔西',kind:'human',height:1.65,model:'characters/rb_suit_elsie.glb', // Rocketbox Business_Female_01，旧版：rb_female_14.glb
   
    colors:{top:0x743c39,skin:0xe0bda8,hair:0x443026},defer:true
  },
  hero: {
    speaker: 'hero',
    kind: 'human',
    height: 1.78,
    colors: { top: 0x3d4c5e, bottom: 0x2e2b29, skin: 0xe0c3a4, hair: 0x1f1915 },
    model: 'characters/rb_suit_hero.glb' // Rocketbox Business_Male_01 棕褐粗花呢三件套（MIT），旧版：rb_hero_10.glb
  },
  granny: {
    speaker: '玛莎太太',
    kind: 'human',
    height: 1.55,
    colors: { top: 0x8a4f4b, bottom: 0x4a4242, skin: 0xe6cbb0, hair: 0xd8d3cb },
    model: 'characters/rb_work_martha.glb' // Rocketbox Female_Adult_09 花白头发 + 驼背，苔绿开衫 + 围裙（MIT），旧版：rb_granny.glb
  },
  cat: {
    speaker: null,
    kind: 'cat',
    height: 0.25,
    colors: { fur: 0x8f8f8f, dark: 0x5c5c5c },
    model: 'characters/cat.glb'
  },
  // 镇上的人（暂时没有台词，只是让小镇有人在生活；居民支线写好后再给他们对白）
  fisherman: {
    speaker: '老乔',
    kind: 'human',
    height: 1.75,
    colors: { top: 0x8d9a8e, bottom: 0x3e4648 },
    model: 'characters/rb_work_joe.glb' // Rocketbox Male_Adult_03 格纹粗花呢外套 + 鸭舌帽（MIT），旧版：rb_gardener.glb
  },
  kid: {
    speaker: '内尔',
    kind: 'human',
    height: 1.25,
    colors: { top: 0xe8c040, bottom: 0x6a88a8 },
    model: 'characters/rb_work_nell.glb' // Rocketbox Male_Child_01 旧毛线衫 + 呢裤（MIT），旧版：rb_kid.glb
  },
  postman: {
    speaker: '莫里斯',
    kind: 'human',
    height: 1.7,
    colors: { top: 0x2f7a62, bottom: 0x3e4648 },
    model: 'characters/rb_work_postman.glb' // Rocketbox Pilot_Male_01 改藏青邮政制服（MIT），旧版：rb_postman.glb
  }
};
