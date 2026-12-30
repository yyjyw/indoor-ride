# 구경꾼·걷는 사람 → assets/people/crowd.{bin,json,webp}
#   bash tools/people/run.sh <일할 폴더> <node_modules 폴더(three 0.159, meshoptimizer)>
set -e; H="$(cd "$(dirname "$0")" && pwd)"; W="$1"; NM="$2"; T=2600,900,280      # T: 삼각형 수(가까이, 중간, 멀리)
python -I -X utf8 "$H/get.py" "$W"
node "$H/anim.mjs" "$NM" "$W" "$W/out"
node "$H/people.mjs" "$NM" "$W" "$W/out" $T Male_Adult_01 Female_Adult_03 Male_Adult_10 Female_Adult_05 Male_Child_01 Female_Child_01
node "$H/people.mjs" "$NM" "$W" "$W/out" $T Male_Adult_09 Male_Adult_05 Female_Adult_08 Female_Adult_12 Sports_Female_02 Sports_Male_04
python -I -X utf8 "$H/pack.py" "$W" "$H/../../assets/people"
echo "이제 python tools/make_data.py small, python build.py"
