#!/bin/zsh
set -eu
task_dir="${0:A:h:h}"
fridge_blender="${FRIDGE_BLENDER:-$task_dir/tools/Blender.app/Contents/MacOS/Blender}"
if [[ ! -x "$fridge_blender" ]]; then
  fridge_blender="/Applications/Blender.app/Contents/MacOS/Blender"
fi
"$fridge_blender" --background --python "$task_dir/blender/build_fridge.py" "$@"
