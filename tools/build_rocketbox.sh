#!/bin/sh
# Rocketbox 人物一条龙：Blender 重定向 → 收尾（贴图缩小、睫毛镂空）→ meshopt 压缩
#   sh tools/build_rocketbox.sh <Rocketbox 名字> <输出名> [动作来源 glb，默认 player_m]
set -e
cd "$(dirname "$0")/.."
NAME=$1; OUT=$2; SRC=${3:-player_m}
# 中间文件：Windows 放 %LOCALAPPDATA%，Mac / Linux 放系统临时目录
if [ -n "$LOCALAPPDATA" ]; then RB="$LOCALAPPDATA/myWorld-R3/rocketbox"; else RB="${TMPDIR:-/tmp}/myWorld-R3/rocketbox"; fi
mkdir -p "$RB"
# Blender 5.3：可用环境变量 BLENDER 指定；否则按系统找默认安装位置
if [ -z "$BLENDER" ]; then
  for b in "/Applications/Blender.app/Contents/MacOS/Blender" \
           "/c/Users/yuanc/AppData/Local/Programs/Blender Foundation/blender-5.3.0-windows-x64/blender.exe" \
           "$(command -v blender)"; do
    [ -n "$b" ] && [ -x "$b" ] && BLENDER=$b && break
  done
fi
node tools/decompress_glb.mjs "game/assets/characters/$SRC.glb" "$RB/motion_$SRC.glb" < /dev/null
"$BLENDER" -b --disable-autoexec --python-exit-code 1 --python tools/blender/build_rocketbox.py -- "$NAME" "$RB/motion_$SRC.glb" "$RB/$OUT.glb" > "$RB/$OUT.log" 2>&1 || { tail -30 "$RB/$OUT.log" >&2; exit 1; }
grep -E "^FACE|^HIP|^DONE" "$RB/$OUT.log"
node tools/rocketbox_finish.mjs "$RB/$OUT.glb" "$RB/${OUT}_f.glb" < /dev/null > /dev/null
if [ "$NAME" = "Female_Adult_14" ]; then
  set -- 78 78  # 她的身体法线纹理较大；保留 1024 分辨率和头发的独立 alpha。
else
  set --
fi
node tools/compress_glb.mjs "$RB/${OUT}_f.glb" "${RB_OUTPUT_DIR:-game/assets/characters}/$OUT.glb" "$@" < /dev/null
