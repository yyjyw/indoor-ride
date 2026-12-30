# 사용법: python build.py  →  src/ 의 파일들을 합쳐 index.html 한 개를 만든다 (압축·난독화 없음)
#   버전(만든 날 + 내용의 해시 7자)을 앱 안(BUILD)과 version.txt 에 함께 적는다. 앱이 둘을 견줘 새 버전이 나왔는지 안다. 내용이 그대로면 다시 만들어도 버전이 바뀌지 않는다
import datetime, glob, hashlib, json, os
root=os.path.dirname(os.path.abspath(__file__))
src=os.path.join(root,'src','')
css=open(src+'style.css',encoding='utf-8').read()
body=open(src+'body.html',encoding='utf-8').read()
js='\n'.join(open(f,encoding='utf-8').read() for f in sorted(glob.glob(src+'0*.js')))
# 사진·모델 자료(assets/)마다 내용의 해시 6자: 주소 뒤에 붙는다. 그림이 바뀌면 주소가 바뀌어 새로 받고, 앱 버전도 함께 바뀐다
A=os.path.join(root,'assets',''); av={}
for d,_,fs in sorted(os.walk(A)):
    for f in sorted(x for x in fs if not x.endswith('.txt')): q=os.path.join(d,f); av[os.path.relpath(q,A).replace(os.sep,'/')]=hashlib.sha1(open(q,'rb').read()).hexdigest()[:6]
assert js.count('/*@@ASSETS@@*/{}')==1
js=js.replace('/*@@ASSETS@@*/{}',json.dumps(av,separators=(',',':')))
html=f'''<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0e13">
<meta name="mobile-web-app-capable" content="yes">
<link rel="icon" href="data:,">
<link rel="manifest" href="manifest.webmanifest">
<script defer src="three.min.js"></script>
<title>인도어 라이드</title>
<meta name="claude:search" content="인도어 라이드는 파워미터로 달리는 실내 자전거 게임이다. 블루투스 파워미터나 시뮬레이션 파워로 가상 코스 열두 곳을 달리며 봇과 레이스하고, 구간 기록·워크아웃·FTP 테스트·레벨과 업적을 쌓는다. 뒤에서 본 3D 도로 화면에 파워·속도·경사 계기판이 겹쳐 보인다. 즈위프트 같은 인도어 사이클링 트레이너 앱, 로라 훈련 게임.">
<style>
{css}</style>
</head>
<body>
{body}
<script>
{js}</script>
</body>
</html>
'''
assert html.count('@@BUILD@@')==1
ver=os.path.join(root,'version.txt'); old=open(ver,encoding='utf-8').read().strip() if os.path.exists(ver) else ''
key=hashlib.sha1(html.encode('utf-8')).hexdigest()[:7]; stamp=old if old.endswith(' '+key) else f'{datetime.date.today()} {key}'
open(os.path.join(root,'index.html'),'w',encoding='utf-8',newline='\n').write(html.replace('@@BUILD@@',stamp))
open(ver,'w',encoding='utf-8',newline='\n').write(stamp+'\n')
print('built',len(html)//1024,'KB · 버전',stamp)
