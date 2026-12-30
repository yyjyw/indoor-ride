# 라이더와 자전거 → assets/people/rider.{bin,json}, rider_c.webp(색의 배율), rider_n.webp(요철과 그늘)
#   bash tools/rider/run.sh <일할 폴더> <node_modules 폴더(three 0.159, three-mesh-bvh 0.6, meshoptimizer)>
#   <일할 폴더>/ob/<이름>/<이름>.glb 에 모형 넷을 둔다: cyc1(사람) bikeT(자전거) wheels(바퀴) helmM(헬멧). 출처는 README 의 「가져다 쓴 것」
set -e; H="$(cd "$(dirname "$0")" && pwd)"; W="$1"; NM="$2"; P="python -I -X utf8"; mkdir -p "$W/rd/m"
for k in seg0 seg1 seg2 seg3 body; do echo "== $k"; $P "$H/$k.py" "$W"; done
$P "$H/helm.py" "$W" - 1.0,12,0.276,1.475      # 헬멧의 크기·기울기·앞뒤·높이
$P "$H/bike.py" "$W"; $P "$H/pre.py" "$W"
node --max-old-space-size=3000 "$H/m1.mjs" "$NM" "$W/rd/m" 1024 & node --max-old-space-size=2500 "$H/m3.mjs" "$NM" "$W/rd/m" & wait      # 단계별로 줄이기
$P "$H/uv.py" "$W" 1024      # 옷본처럼 펼치기
node --max-old-space-size=3000 "$H/m2.mjs" "$NM" "$W/rd/m" 1024      # 요철과 그늘 굽기
$P "$H/skin.py" "$W" "$H/../../assets/people"      # 뼈대에 붙이고 그림을 만든다
echo "이제 python tools/make_data.py small, python build.py"
