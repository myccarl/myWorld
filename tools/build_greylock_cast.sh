#!/bin/sh
# 灰闸旧账全部 1920 年代人物，一条命令重做：Rocketbox 底模 → 重定向动作（挺拔 / 收肩 / 驼背）→ 换衣装。
#   sh tools/build_greylock_cast.sh            # 全部 15 个
#   sh tools/build_greylock_cast.sh rb_work_joe rb_suit_hero   # 只做这几个
# 需要：Blender 5.3（build_rocketbox.sh 会自己找）、tools/.venv（numpy / scipy / Pillow）、
#       tools/rocketbox/src/ 下的底模（从 Microsoft Rocketbox 官方仓库下载，见 Codex_Rocketbox人物任务.md）。
# 中间文件（还没换衣服的 GLB）放 tools/rocketbox/raw/，不进 git。
# 近景角色每 2 帧采样一次，其余每 3 帧，片段间线性插值。RB_FRAME_STEP 可覆盖。
set -e
cd "$(dirname "$0")/.."
RAW=${RB_RAW_DIR:-tools/rocketbox/raw}
FINAL=${RB_CAST_DIR:-game/assets/characters}
mkdir -p "$RAW" "$FINAL"
RAW=$(cd "$RAW" && pwd)
FINAL=$(cd "$FINAL" && pwd)

# 输出名            Rocketbox 底模        动作来源     挺拔 收肩 驼背（度）
CAST='
rb_suit_player     Business_Male_03     player_m     10   7    0
rb_suit_hero       Business_Male_01     hero         8    6    0
rb_suit_victor     Business_Male_02     player_m     8    6    0
rb_suit_elsie      Business_Female_01   player       5    4    0
rb_suit_female     Business_Female_03   player       6    4    0
rb_work_joe        Male_Adult_03        townsfolk_a  0    3    4
rb_work_slater     Business_Male_04     player_m     6    5    0
rb_work_postman    Pilot_Male_01        townsfolk_c  6    5    0
rb_work_dan        Delivery_Male_01     townsfolk_c  4    4    0
rb_work_martha     Granny_F09           granny       0    0    14
rb_work_nell       Male_Child_01        townsfolk_b  0    0    0
rb_suit_brown      Business_Female_02   player       4    3    0
rb_work_lawson     Male_Adult_02        townsfolk_a  6    4    0
rb_work_peake      Male_Adult_07        townsfolk_c  1    5    5
rb_work_carver     Gardener_Male_01        townsfolk_a  2    5    2
'

# 按首次使用的章节查找本机 FBX。重用片段只放一份，短暂登场者只带用到的动作。
EXTRA=""
for chapter in 1 2 3 4 5 6 7 8 9; do
  dir="$PWD/tools/blender/mixamo_source/ch$chapter"
  if [ -d "$dir" ]; then EXTRA="${EXTRA:+$EXTRA:}$dir"; fi
done
EXTRA="$EXTRA:$PWD/tools/blender/mixamo_source/yard"
# Keep the story dodge / get_up and the yard takes separate on the same actor.
YARD=yard_box_idle,yard_box_step,yard_box_step_back,yard_box_step_left,yard_box_step_right,yard_jab,yard_cross,yard_hook,yard_block,yard_dodge,yard_hit_head,yard_hit_body,yard_knockdown,yard_get_up,yard_taunt
COMMON=idle_breathing,talk_calm
LISTEN=$COMMON,idle_weight_shift,nod_yes,shake_no
clips_for() {
  case $1 in
    rb_suit_player|rb_suit_female)
      echo "$LISTEN,look_over_shoulder,look_nervous,grab_pull,dodge,give,receive,pick_up,put_down,kneel_work,point,chair_sit,chair_rise,seated_talk,desk_write,kneel_down,serve_drink,drink,box_hold,box_walk,stair_climb,help_up,reach_down,turn_stand,reach_out,rope_cast,rope_pull" ;;
    rb_suit_hero)
      echo "$LISTEN,look_nervous,look_over_shoulder,talk_argue,give,receive,point,kneel_work,pick_up,put_down,chair_sit,chair_rise,seated_talk,desk_write,check_drawer,kneel_down,repair_device,lid_open,lid_close,serve_drink,box_hold,box_walk,stair_climb,turn_stand,type_start,type_keys,type_stop,door_in,rub_arm,rope_pull" ;;
    rb_suit_victor) echo "$LISTEN,talk_argue,point,give,receive,chair_sit,chair_rise,seated_wait,count_fingers,desk_write,turn_stand" ;;
    rb_suit_elsie) echo "$LISTEN,talk_argue,give,receive,point,chair_sit,chair_rise,seated_talk,drawer_open,desk_write,door_exit,phone_hold,turn_stand,cabinet,reach_out" ;;
    rb_work_slater) echo "$LISTEN,talk_argue,pin_down,kneel_to_stand,punch,stumble_back,angry_walk_off,pick_up,receive,look_over_shoulder,point,count_fingers,deck_stumble" ;;
    rb_work_dan) echo "$COMMON,desk_write,pinned_struggle,get_up,kneel_to_stand,look_nervous,look_over_shoulder" ;;
    rb_work_joe) echo "$LISTEN,point,rope_pull,reach_down,lever" ;;
    rb_work_nell) echo "$COMMON,point,kite_back,nod_yes,look_over_shoulder" ;;
    rb_work_martha) echo "$LISTEN,point,receive,give,phone_hold" ;;
    rb_work_postman) echo "$COMMON,look_over_shoulder,give,receive" ;;
    rb_suit_brown) echo "$COMMON,look_nervous,shake_no,receive,folded_arms" ;;
    rb_work_lawson) echo "$LISTEN,point,turn_stand,look_over_shoulder" ;;
    rb_work_peake) echo "$COMMON,look_nervous,desk_write,seated_wait,shake_no" ;;
    rb_work_carver) echo "$COMMON,look_nervous,reach_out,deck_stumble" ;;
    *) return 1 ;;
  esac
}

want="$*"
names=""
while read -r out base src up sh stoop; do
  [ -z "$out" ] && continue
  if [ -n "$want" ]; then case " $want " in *" $out "*) ;; *) continue;; esac; fi
  clips=$(clips_for "$out")
  case $out in
    rb_suit_player|rb_suit_female|rb_work_dan) clips="$clips,$YARD" ;;
  esac
  if [ "${RB_PLAN_ONLY:-0}" = 1 ]; then
    printf '%s %s\n' "$out" "$clips"
    continue
  fi
  echo "== $out ($base)"
  # Never move an old game asset on a failed Blender run.
  # Bail out before exporting an actor if its motion sources are absent.
  for take in $(printf '%s' "$clips" | tr ',' ' '); do
    case $take in
      yard_*) set -- "tools/blender/mixamo_source/yard/${take#yard_}.fbx" ;;
      *) set -- tools/blender/mixamo_source/ch[1-9]/"$take".fbx ;;
    esac
    if [ "$#" != 1 ] || [ ! -s "$1" ]; then
      echo "$out 需要唯一的 $take.fbx，请核对本地 Mixamo 动作目录" >&2
      exit 1
    fi
  done
  step=3
  case $out in
    rb_suit_*|rb_work_slater|rb_work_dan) step=2 ;;
  esac
  base_clips=""
  case $out in
    rb_suit_brown|rb_work_lawson|rb_work_carver|rb_work_peake)
      step=3
      base_clips=idle,walk,walk_start,walk_stop,talk,sit,reach ;;
  esac
  RB_BASE_CLIPS="$base_clips" RB_OUTPUT_DIR="$RAW" RB_FRAME_STEP=${RB_FRAME_STEP:-$step} RB_EXTRA="$EXTRA" RB_CLIPS="$clips" \
    RB_UPRIGHT=$up RB_SHOULDERS=$sh RB_STOOP=$stoop \
    sh tools/build_rocketbox.sh "$base" "$out" "$src" </dev/null
  names="$names $out"
done <<CAST_END
$CAST
CAST_END
if [ "${RB_PLAN_ONLY:-0}" = 1 ]; then exit 0; fi
[ -n "$names" ] || { echo "没有匹配的角色" >&2; exit 1; }
tools/.venv/bin/python tools/build_suit_wardrobe.py "$RAW" "$FINAL" $names
