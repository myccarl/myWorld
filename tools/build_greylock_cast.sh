#!/bin/sh
# 灰闸旧账全部 1920 年代人物，一条命令重做：Rocketbox 底模 → 重定向动作（挺拔 / 收肩 / 驼背）→ 换衣装。
#   sh tools/build_greylock_cast.sh            # 全部 11 个
#   sh tools/build_greylock_cast.sh rb_work_joe rb_suit_hero   # 只做这几个
# 需要：Blender 5.3（build_rocketbox.sh 会自己找）、tools/.venv（numpy / scipy / Pillow）、
#       tools/rocketbox/src/ 下的底模（从 Microsoft Rocketbox 官方仓库下载，见 Codex_Rocketbox人物任务.md）。
# 中间文件（还没换衣服的 GLB）放 tools/rocketbox/raw/，不进 git。
set -e
cd "$(dirname "$0")/.."
RAW=tools/rocketbox/raw
mkdir -p "$RAW"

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
'

want="$*"
names=""
echo "$CAST" | while read out base src up sh stoop; do
  [ -z "$out" ] && continue
  if [ -n "$want" ]; then case " $want " in *" $out "*) ;; *) continue;; esac; fi
  echo "== $out ($base)"
  RB_UPRIGHT=$up RB_SHOULDERS=$sh RB_STOOP=$stoop sh tools/build_rocketbox.sh "$base" "$out" "$src" | grep -E "^DONE" || true
  mv "game/assets/characters/$out.glb" "$RAW/$out.glb"
done
if [ -n "$want" ]; then names="$want"; else names=$(echo "$CAST" | awk 'NF{print $1}'); fi
cd tools && ../tools/.venv/bin/python build_suit_wardrobe.py rocketbox/raw ../game/assets/characters $names
