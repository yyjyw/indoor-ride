# 사용법: python build.py  →  src/ 의 파일들을 합쳐 index.html 한 개를 만든다 (압축·난독화 없음)
import glob, os
root=os.path.dirname(os.path.abspath(__file__))
src=os.path.join(root,'src','')
css=open(src+'style.css',encoding='utf-8').read()
body=open(src+'body.html',encoding='utf-8').read()
js='\n'.join(open(f,encoding='utf-8').read() for f in sorted(glob.glob(src+'0*.js')))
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
<meta name="claude:search" content="인도어 라이드는 파워미터로 달리는 실내 자전거 게임이다. 블루투스 파워미터나 시뮬레이션 파워로 가상 코스 네 곳을 달리며 봇과 레이스하고, 구간 기록·워크아웃·FTP 테스트·레벨과 업적을 쌓는다. 뒤에서 본 3D 도로 화면에 파워·속도·경사 계기판이 겹쳐 보인다. 즈위프트 같은 인도어 사이클링 트레이너 앱, 로라 훈련 게임.">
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
open(os.path.join(root,'index.html'),'w',encoding='utf-8',newline='\n').write(html)
print('built',len(html)//1024,'KB')
