# 인도어 라이드

파워미터로 달리는 실내 자전거 게임(웹앱). 블루투스 파워미터의 와트로 가상 코스를 달린다.

## 실행

- `index.html` 을 크롬으로 연다(같은 폴더의 `three.min.js` 가 3D 화면에 쓰인다. 없으면 가벼운 화면으로 열린다. `assets/` 는 3D 화면의 사진·모형 자료이고, 출발할 때 그 코스에 필요한 것만 받아 온다. 태블릿·폰은 작게 줄인 `assets/s/` 를 쓴다. `thumbs/` 는 홈 화면의 코스 사진이다. 큰 것 `-l.jpg` 은 맨 위 대문에, 작은 것은 코스 카드에 쓴다). [시뮬레이션으로 타보기]를 누르면 센서 없이도 화면을 볼 수 있다.
- 실제 파워미터 연결은 **https 주소**에서 크롬으로 열어야 한다(Web Bluetooth 조건).

## 고치기

- `src/` 안의 파일을 고친 뒤 `python build.py` 를 실행하면 `index.html` 과 `version.txt`(앱 버전)가 다시 만들어진다. 올릴 때는 둘을 함께 올린다. `assets/` 의 그림을 바꿔도 다시 빌드해야 한다(그림마다의 버전이 앱 안에 적힌다).
- `assets/` 는 `tools/` 의 스크립트로 만든다. 그림이나 모형을 바꾼 뒤에는 `python tools/make_data.py small` 로 태블릿용 작은 그림도 다시 만든다.
- 자세한 구조, 현재 상태, 남은 일은 `CLAUDE.md` 참고(개인 작업 메모라 이 저장소에는 올리지 않는다).

## 들어 있는 것

- 3D 화면(three.js): 길이 실제로 휘고 카메라가 따라 도는 3D 를 실제 사진과 스캔한 모형으로 그린다 — 촬영한 하늘(코스마다 다른 날씨와 햇빛)이 땅과 나무에 드리우는 빛, 사진 질감의 아스팔트·풀밭·바위, 스캔한 나무·풀·바위, 실제 지형 자료로 그린 먼 산줄기, 옷 주름과 근육이 보이는 라이더와 자전거, 길가의 사람·차·배·동물·집. 밤 도심은 가로등과 간판, 안이 들여다보이는 가게. 느린 기기에서는 품질을 낮추고, 그래도 느리면 가벼운 3D → 2D 로 저절로 내려간다(일시정지 메뉴에서 직접 고를 수도 있다). 사진 자료를 못 받았을 때는(인터넷 없음) 코드로 그린 예전 풍경으로 달린다
- 사진 자료 받기: 처음 달리는 코스는 자료를 받느라 출발이 조금 늦다(태블릿 6~10 MB, PC 12~20 MB, 받은 만큼 % 로 보여 준다). 홈 화면에 머무는 동안 고른 코스의 것을 미리 받고, 한 번 받은 것은 기기에 담아 두어 다음부터는 인터넷 없이도 달린다
- 코스마다 다른 길바닥: 포장 색, 자전거길 표시와 응원 글씨, 떨어진 꽃잎·낙엽, 녹다 만 눈, 난간에 두른 행사 현수막. 비 오는 날은 빗방울이 길과 물 위에 동그라미를 그린다
- 홈 화면 대문: 고른 코스를 게임 안에서 찍은 큰 사진으로 보여 주고, 화살표나 옆으로 밀기로 코스를 넘긴다. 거리·고도·예상 시간(워크아웃이면 단계 막대)과 모드도 그 자리에서 고른다
- 카메라 시점(기본·가까이·높이·옆에서·앞에서·자동 — 앞에서는 달려오는 나와 뒤따르는 선수들이 보이고, 자동은 중계처럼 돌아가며 바뀐다): 주행 화면 오른쪽 위의 카메라 버튼, 일시정지 메뉴의 「카메라」 버튼, 키보드 C 키로 바꾼다(고급 3D 화면에서만).
- 코스마다 다른 하늘 사진과 빛, 새만금 방조제의 테트라포드, 제주의 현무암과 야자수, 나무마다 조금씩 다른 잎 색
- 시간·날씨(코스 기본·아침·한낮·노을·안개·비): 홈 화면에서 고르면 같은 코스를 다른 빛과 하늘로 달린다(고급 3D 화면에서만, 밤 코스 제외). 완주하면 색종이가 날린다. 레이스에서는 선두 앞에 진행 오토바이가 달린다.
- 코스 12개: 강변 평지, 노을 구릉, 고갯길, 도심 야간 순환, 그리고 한국 지형을 본뜬 남산 벚꽃 업힐·북악 숲길·제주 해안도로·한강 종주·경주 벚꽃 호반길·새만금 방조제(양쪽이 바다)·동부 5고개·지리산 정령치. 실제 길의 GPS 가 아니라 길이·경사를 분위기에 맞춘 근삿값이다
- 레이스: 내 평소 파워에 맞춘 상대 8명과 무리 지어 달린다. 상대의 세기는 FTP 가 아니라 최근 라이드에서 실제로 꾸준히 낸 파워의 97~105% 이고(기록이 없으면 평지 평균 속도로 어림), 달리는 동안에도 오늘 내는 힘에 조금씩 맞춰 온다. 상대도 서로 바람을 막아 주고, 겹치지 않게 비켜 달리며, 너무 벌어지면 기다린다(마지막 300 m 는 봐주지 않는다). 최고 기록 고스트, 스프린트·KOM 구간 기록
- 레이스 전개: 몇 분에 한 번씩 상대가 무리를 박차고 나간다(어택). 힘껏 따라붙으면 선두 그룹이 되어 번갈아 앞을 끌며 달아나고, 놓치면 무리와 함께 다시 잡으러 간다. 내가 혼자 달아나 볼 수도 있다. 결과 화면의 「레이스 흐름」에 내 순위가 어떻게 바뀌었고 언제 무슨 일이 있었는지 남는다
- 출발 장면: 페달을 밟기 전에는 중계처럼 한 발을 땅에 딛고 기다리는 선수들과 나, 달릴 길을 돌아가며 비추고, 밟으면 카메라가 선수들 옆을 지나 내 뒤로 온다(고급 3D 화면에서만. 화면을 누르면 건너뛴다). 기다리는 동안 파워미터에서 실제로 오는 값도 보여 줘서, 신호가 없거나 페달은 도는데 파워가 0 이면 바로 알 수 있다
- 완주 장면: 결승선을 지나면 카메라가 앞으로 돌아와 팔을 든 내 라이더와 결승선·관중을 비추고 순위를 크게 보여 준다(고급 3D 화면에서만. 화면을 누르면 바로 결과로 넘어간다). 그 장면은 완주 사진으로 남아 결과 화면·지난 라이드·저장하는 결과 사진에 들어간다
- 내 라이더 꾸미기: 저지 무늬와 색, 헬멧, 자전거 색, 등에 새길 이름을 3D 로 돌려 보며 고른다. 상대 8명도 옷·헬멧·자전거·체격·자세가 모두 다르다
- 예상 시간: 평소 파워로 달리면 얼마나 걸릴지 코스 카드와 출발 단추에 보여 준다
- 오르막 부담: 스마트로라가 아니면 오르막에서 저항은 그대로인데 속도만 뚝 떨어진다. 느려지는 정도를 실제의 40% / 70% / 100% 가운데 고른다(상대에게도 똑같이 적용, 기록은 따로 남는다)
- 한쪽 페달만 재는 파워미터: 왼발 비율을 넣으면 「왼발 ×2」 대신 「왼발 ÷ 비율」로 전체 파워를 계산한다. 고정 로라에서는 1~2분 동안 두 발 → 왼발만 → 두 발로 같은 기어·같은 회전수로 돌려 비율을 잴 수 있다(회전수·바퀴 속도가 같으면 드는 전체 파워가 같다는 것을 쓴다. 평로라에서는 재지 말 것)
- FTP 를 몰라도 된다: 평지 평균 속도와 몸무게로 어림해서 시작하고, 램프 테스트나 라이드 기록으로 고친다
- 스테이지 투어: 미니 투어(4 스테이지)·그랜드 투어(7 스테이지)를 며칠에 걸쳐 하나씩 달려 종합 순위를 겨룬다. 상대 8명은 스프린터·클라이머 성격이 있어 스테이지마다 강한 사람이 다르고, 종합 선두(옐로)·포인트(그린)·산악왕 저지가 있다. 스테이지는 완주해야 기록된다
- 살아 있는 길(고급 3D): 자유 라이드·워크아웃에서 맞은편 차로를 지나가는 차(밤·비·안개에는 전조등)와 마주 오는 자전거(가끔 인사를 건넨다. 한강 자전거길에는 차 없이 자전거만 다닌다), 길가를 걷고 뛰는 사람, 물 위를 실제로 오가는 배와 물살, 길 앞을 가로지르는 새. 레이스는 길을 통제한 것으로 보고 차가 없다
- 심박 활용(심박계를 연결했을 때): 심박 존별 시간, 분석 그래프의 심박 선, 지구력 지표(같은 심박으로 내는 파워가 뒤 절반에서 얼마나 떨어졌는지). 홈 화면 「최대 심박」에 값을 넣으면 그 기준으로, 비워 두면 기록의 최고 심박으로 나눈다
- FIT 파일 저장: 결과 화면에서 가민 형식(.fit) 활동 파일로 내려받는다(실제 센서로 탄 기록에서만, 위치 정보 없음)
- 기기 점검: 홈 화면 맨 아래. 브라우저·화면·블루투스·음성·그래픽 칩, 마지막 주행의 화면 속도(초당 프레임), 파워미터에서 받은 패킷(16진수와 해석)을 글 한 덩이로 모아 복사한다. 실제 기기에서 처음 탈 때 무엇이 안 되는지 찾는 용도
- 화질 고르기: 자동 / 선명하게 / 부드럽게 / 가볍게 (고급 3D 화면의 시작 단계)
- 주행 중 퀘스트: 레이스·자유 라이드에서 2~3분마다 하나씩 나온다 — 전력 질주, 리듬 유지, 일정하게, 고회전, 대시, 통과 속도, 추격, 스프린트 대결, 오르막 공략. 연달아 성공하면 XP 가 더 붙고(콤보), 거리 퀘스트는 길 위에 빛나는 문이 선다. 결과 화면에 성공 수와 최고 연속. 홈 화면에서 끌 수 있다
- 이번 주 챌린지: 주마다 세 가지 목표(횟수·거리·오르막·시간·퀘스트·워크아웃·kJ·구간 기록 가운데)가 바뀌어 나오고, 채우면 하나에 +150 XP
- 워크아웃 31종(지구력·템포·스윗스팟·역치·VO2·무산소·회전수 훈련)과 FTP 테스트 2가지(20분 테스트, 짧은 램프 테스트), 인터벌을 글로 적어 만드는 내 워크아웃, 즈위프트(.zwo)·ERG·MRC 워크아웃 파일 가져오기
- 무산소 배터리(W′): FTP 보다 세게 밟으면 줄고 쉬면 차는 게이지. 결과 화면에 가장 낮았던 때와 「쓴 성냥」 수
- 오늘의 추천: 컨디션(체력 − 피로)과 어제·그제 훈련량, 주간 계획을 보고 오늘 할 것을 하나 골라 준다
- 오르막 안내: 오르막 200 m 앞에서 길이와 평균 경사를, 오르는 중에는 정상까지 남은 거리와 높이를 보여 준다
- 기록 백업: 기록·설정·내 코스·내 워크아웃을 파일 하나로 저장하고 다른 기기나 브라우저에서 불러온다(서버·계정 없음)
- 이어 타기: 타는 중에 브라우저가 닫히거나 새로고침돼도 홈 화면에서 이어 타거나 거기까지 기록으로 저장할 수 있다
- 센서가 끊기면 시간과 상대가 함께 멈추고, 파워미터와 심박계를 저절로 다시 잇는다. 화면이 잠깐 가려져도 달리기가 이어진다
- 지난번에 쓴 센서: 크롬이 전에 허락한 기기를 알려 주면, 다음에 열 때 고르지 않아도 페달을 돌리는 순간 이어진다(크롬 버전·설정에 따라 없을 수 있고, 그때는 단추로 고른다)
- 라이드 기록장: 지난 라이드를 누르면 그때의 결과 화면(그래프·구간·순위)이 다시 열리고 FIT·TCX 파일도 다시 받을 수 있다. 같은 코스의 지난번 기록과 비교해 준다. 모두 이 기기 안에만 저장한다
- 영점 조정: 타기 전에 파워미터의 영점을 앱에서 바로 맞춘다(표준 블루투스 명령. 지원하지 않는 기기면 알려 준다)
- 처음 타기 안내: 연결 → 숫자 확인 → 왼발 비율 → 10분 라이드 → 점검 글 복사를 한 단계씩 알려 준다. PC 로 열면 태블릿·폰에서 열 주소를 QR 로 보여 준다
- 태블릿·폰: 출발하면 전체 화면, 달리는 동안 화면 방향을 붙잡아 둠(일시정지하면 풀린다), 두 손가락 확대·길게 누르기 막기, 충전기 없이 배터리가 20% 아래로 내려가면 초당 30장으로 낮추고 알린다. 3D 를 그릴 힘이 모자란 기기는 저절로 가벼운 화면으로 바뀐다
- 주변 소리: 속도에 따른 바람·바퀴 소리, 페달을 멈췄을 때 프리휠 소리, 아치 근처의 박수 (전부 코드로 만든 소리)
- 주간 훈련 계획(기초 체력 / FTP 올리기 / 오르막 강해지기, 주 3~5회, 4주마다 회복 주)
- 레벨·업적·오늘의 미션·주간 목표
- 결과 화면(파워·고도·무산소 배터리 그래프, 파워 존별 시간, 파워 커브, 워크아웃 단계별 목표·실제 표)과 TCX 내보내기, 결과를 한 장으로 담은 사진(PNG) 저장
- 음성 안내: 워크아웃 단계·오르막 기어·구간 기록·순위를 말로 알려 준다
- GPX 내 코스: 스트라바·가민에서 내보낸 GPX 파일을 코스로 만든다
- 훈련 부하: 라이드마다 IF·TSS, 체력(CTL)·피로(ATL)·컨디션 추이, FTP 올리기 제안
- 오르막 코치: 스마트로라가 아니어도 오르막에서 기어·회전수를 안내해 오르는 느낌을 만든다
- 홈 화면에 설치하면 앱처럼 전체 화면으로 열리고 오프라인에서도 실행된다
- 지금 열린 앱의 버전은 홈 화면 맨 아래에 나온다. 앱을 켜 둔 사이 새 버전이 올라오면 홈 화면에 한 줄로 알려 준다

실제 기기 연결은 아직 검증되지 않았다.

## 가져다 쓴 것

`assets/` 안의 그림과 모형은 아래의 공개 자료를 내려받아 이 게임에 맞게 **고친** 것이다(삼각형 줄이기, 여러 그림을 한 장에 모으기, 색·크기·자세 바꾸기, 멀리서 볼 때의 사진 만들기). 만드는 스크립트는 `tools/` 에 있다. 모두 내려받아 담아 두었으므로 앱이 다른 사이트에 접속하는 일은 없다.

- [three.js](https://threejs.org/) r159 — MIT, © three.js authors. `three.min.js`, 3D 화면을 그리는 라이브러리.
- 길가의 구경꾼·걷는 사람과 그 움직임: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) — MIT, © 2020 Microsoft. 라이선스 글: [assets/people/LICENSE.txt](assets/people/LICENSE.txt)
- 아래의 모형은 Sketchfab 에 올라온 것으로 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 이다.
  - 라이더의 몸과 체인 부품: [Cyclist - racing position - free 3d printable](https://sketchfab.com/3d-models/cyclist-racing-position-free-3d-printable-f97acacd76be484dbf0243d82f6a1c44) — Andy woodhead
  - 자전거 차체: [Road Bike](https://sketchfab.com/3d-models/road-bike-cb03b0657fbc4693b59194124ba713db) — tanity
  - 자전거 바퀴: [Generic Carbon Fibre Road Bike Wheels](https://sketchfab.com/3d-models/generic-carbon-fibre-road-bike-wheels-67ed0b95b5fc44c9ae02af17506b8331) — rhcreations
  - 자전거 헬멧: [Cycle Helmet](https://sketchfab.com/3d-models/cycle-helmet-f46c25c369f547a8aac0a2907fd12ca2) — markchester
  - 승용차: [Generic sedan 2010 - Low poly model](https://sketchfab.com/3d-models/generic-sedan-2010-low-poly-model-7fd6e15785fa4aa9bfd6e31eb7c97ba6) — Daniel Zhabotinsky
  - 승용차(SUV): [Generic SUV - Low poly model](https://sketchfab.com/3d-models/generic-suv-low-poly-model-2866efdfa943484391ef8313768e074d) — Daniel Zhabotinsky
  - 승용차(해치백): [Modern Hatchback - Low Poly model](https://sketchfab.com/3d-models/modern-hatchback-low-poly-model-055ff8a21b8d4d279debca089e2fafcd) — Daniel Zhabotinsky
  - 트럭: [Light Commercial Truck '07- Low poly model](https://sketchfab.com/3d-models/light-commercial-truck-07-low-poly-model-3be03b6a43aa41898c9ca806b8787052) — Daniel Zhabotinsky
  - 승합차: [Mitsubishi Minicab 2005](https://sketchfab.com/3d-models/mitsubishi-minicab-2005-0203f5e1bda44380914a2280e4d99689) — own.guest
  - 승합차: [Chevrolet Damas](https://sketchfab.com/3d-models/chevrolet-damas-70f8556e4b3840e7b975f0e000b54757) — own.guest
  - 시내버스: [Generic Town Bus](https://sketchfab.com/3d-models/generic-town-bus-14fe03d792914d51b6c6250b393c44fd) — own.guest
  - 관광버스: [indonesian bus Ecoline](https://sketchfab.com/3d-models/indonesian-bus-ecoline-fda12812ab1147b79c1a6c7aa3adc5f8) — agungkuncoro13021986
  - 진행 오토바이: [Akt Tt Ds 200 repainted](https://sketchfab.com/3d-models/akt-tt-ds-200-repainted-c32f7b87090d4ce4b10c76e844dc86cd) — e-restrepo1114
  - 오토바이 헬멧: [Motor Helmet](https://sketchfab.com/3d-models/motor-helmet-43e1596b7548478ab4a12ee433cedd5d) — Tom Verbeeck
  - 가로등: [Bridge street light 3](https://sketchfab.com/3d-models/bridge-street-light-3-758491c162e74077950a67fda4953b6c) — Streetlights & ETC
  - 나무 울타리: [Wooden Old Fence](https://sketchfab.com/3d-models/wooden-old-fence-1f4b998025224824a2a63875baad08a8) — BytesCrafter
  - 벤치: [Classic Park Bench (Low Poly)](https://sketchfab.com/3d-models/classic-park-bench-low-poly-01a5b64427984632bb44242da3813bb1) — Berk Gedik
  - 유도봉: [Traffic Cones](https://sketchfab.com/3d-models/traffic-cones-e03b1d2dfdc0416bb8324d15573ea60c) — NotAnotherApocalypticCo.
  - 짚단(무늬만): [Hay Bales](https://sketchfab.com/3d-models/hay-bales-6b775049e57e4d9da87977905493ebfb) — FrodoUndead
  - 버스 정류장: [Bus stop](https://sketchfab.com/3d-models/bus-stop-f0e7ff79b95d461bb69f5e927b5db062) — Mentalist
  - 자판기: [Japan Vending Machine Soft Drink](https://sketchfab.com/3d-models/japan-vending-machine-soft-drink-431394ee886141349e187fb8dcc2307a) — ditovirnantio
  - 피크닉 탁자: [Wood Picnic Table](https://sketchfab.com/3d-models/wood-picnic-table-887796ef013c42c9837320edaa316d07) — Anserkon
  - 자전거 거치대: [Bike Rack](https://sketchfab.com/3d-models/bike-rack-bb71ca627c5c44aba68c610fbfa24cd2) — Sam54123
  - 난간(플라스틱): [Plastic Barrier](https://sketchfab.com/3d-models/plastic-barrier-a572b56570f74fdab6d8074a04784b7b) — Sabri Ayeş
  - 소: [Cow](https://sketchfab.com/3d-models/cow-99d333e3b4e4470a8d7d38436489c001) — Josué Boisvert
  - 양: [Sheep](https://sketchfab.com/3d-models/sheep-67abff7459f34afca11e3effab62c761) — hendrikReyneke
  - 말: [HORSE [DRAFT HORSE]](https://sketchfab.com/3d-models/horse-draft-horse-725065392aad4b04b7a172f8cd965497) — BlueMesh
  - 오리배: [Swanboat](https://sketchfab.com/3d-models/swanboat-a80e756ed56e4df8a24800c349f1d878) — yuma727
  - 돛단배: [Sailboat 1](https://sketchfab.com/3d-models/sailboat-1-048ca9ab42b0453ab344a0691fbd5058) — masterjack20
  - 작은 돛단배: [optimist sailboat](https://sketchfab.com/3d-models/optimist-sailboat-8b145c47a10c40b195e79d07f7624e68) — Shunsuke A.
  - 작은 배: [Fishing Boat](https://sketchfab.com/3d-models/fishing-boat-6e33005fba3542a2aa61e187321d465e) — Rafael Rodrigues
  - 고깃배: [Fishing Boat](https://sketchfab.com/3d-models/fishing-boat-649c006b72e748bf84e7cda011faaff2) — masterjack20
  - 제주의 현무암 바위: [Vesicular basalt](https://sketchfab.com/3d-models/vesicular-basalt-9a2f4580bbda4adf8c3feb5460449874) — UQ School of Earth and Environmental Sciences
  - 제주의 현무암 바위: [vesicular basalt](https://sketchfab.com/3d-models/vesicular-basalt-ffc6543921ed42d4bcdd1e1a931075e6) — UQ School of Earth and Environmental Sciences
  - 테트라포드: [Tetrapod](https://sketchfab.com/3d-models/tetrapod-58cc4e3db5c84bca9ae714b9e116cc04) — Akihiko Tarutani
  - 야자수: [Date Palm](https://sketchfab.com/3d-models/date-palm-11acf710e6c149daa8d6fb8cdc5d087f) — evolveduk
  - 야자수: [Free Game Ready Palm](https://sketchfab.com/3d-models/free-game-ready-palm-e8c0ea53410947b0b7f20d33702f4098) — TreDè
- 왜가리: [Storchenpaar](https://sketchfab.com/3d-models/storchenpaar-799f68068fcf4cd6a12713d6e6a29e0b) — noe-3d.at, CC0.
- 하늘·땅·나무·바위·가게 안 풍경: [Poly Haven](https://polyhaven.com/) — CC0. 하늘 사진 12장(kloofendal 48d·38d partly cloudy, farm field, rocky ridge, table mountain 1, wasteland clouds, kloppenheim 06, sunflowers, belfast sunset, overcast soil, kloofendal misty morning, evening road 01), 스캔한 나무와 풀(tree small 02, island tree 01·02, jacaranda tree, fir sapling medium, searsia lucida·burchellii, grass medium 01·02, celandine, dandelion, periwinkle, nettle, fern, weed plant), 바위(rock moss set 01·02, boulder 01, namaqualand boulder 02·05, rock 09), 땅과 돌(aerial grass rock, aerial rocks 02, rock face 03, forest leaves 02·04, forrest ground 01, gravelly sand, rocks ground 01, snow 02, asphalt 04, coral fort wall 03, rock boulder dry), 실내 360° 사진 24장.
- 길·벽·지붕·보도의 재질과 풀잎: [ambientCG](https://ambientcg.com/) — CC0. Asphalt015·031, Road012A·012B·013A·015A, Grass001·004, Ground037, Foliage001·002·006, Bricks058·075A·101, Concrete046, CorrugatedSteel005, Granite002A, PaintedPlaster017, PavingStones128·146, Planks023A, RoofingTiles003·013A, TactilePaving003, ThatchedRoof001A, Tiles133A·136A·138·143, WoodSiding008.
- 밤 도심의 간판 글씨(그림으로 만들어 넣음): [Google Fonts](https://fonts.google.com/) 의 한글 글꼴 — SIL Open Font License 1.1. 가게 이름은 지어낸 것이다.
- 먼 산의 모양: 실제 지형의 높이 자료 [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)(Mapzen·[자료 출처 목록](https://github.com/tilezen/joerd/blob/master/docs/attribution.md): SRTM, ETOPO1, EU-DEM(Produced using Copernicus data and information funded by the European Union), data.gv.at Austria DEM(CC BY 3.0 AT) 등)를 받아 그 자리에서 보이는 산줄기를 그렸다.
- 도구(앱에는 들어 있지 않음): [meshoptimizer](https://github.com/zeux/meshoptimizer)(MIT), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)(MIT).

`video/` 안의 도로 영상은 위키미디어 공용에서 내려받아 **고친** 것이다(쓸 구간만 자르고, 위아래를 잘라 내고, 크기와 색을 바꾸고, 자전거 속도로 틀어도 매끄럽게 중간 장면을 만들어 넣거나 흔들림을 줄였다. 소리는 뺐다). 만드는 스크립트는 `tools/ride_video.py`. CC BY-SA 영상을 고친 것은 같은 라이선스(CC BY-SA 4.0)로 나눈다.

- `br1~3.mp4, hill1~3.mp4`: [(Vale do Rio Doce) Campanário, Frei Inocêncio e Mathias Lobato - Minas Gerais](https://commons.wikimedia.org/wiki/File:%28Vale_do_Rio_Doce%29_Campan%C3%A1rio%2C_Frei_Inoc%C3%AAncio_e_Mathias_Lobato_-_Minas_Gerais.webm) — Muito Além das Fronteiras, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- `conor.mp4`: [Conor Pass-1014700](https://commons.wikimedia.org/wiki/File:Conor_Pass-1014700.webm) — Maoileann, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- `coast1~2.mp4`: [Driving through Kapetani 170309](https://commons.wikimedia.org/wiki/File:Driving_through_Kapetani_170309.webm) — Quahadi, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- `dusk1~2.mp4`: [肃北 肃阿公路之日落大道](https://commons.wikimedia.org/wiki/File:%E8%82%83%E5%8C%97_%E8%82%83%E9%98%BF%E5%85%AC%E8%B7%AF%E4%B9%8B%E6%97%A5%E8%90%BD%E5%A4%A7%E9%81%93.webm) — Liuxingy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- `krk1~2.mp4`: [City Driving 4K- Kraków Poland 2024](https://commons.wikimedia.org/wiki/File:City_Driving_4K-_Krak%C3%B3w_Poland_2024.webm) — Relaxing Roads 4K, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
