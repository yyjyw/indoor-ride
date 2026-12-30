# 자동차 속도로 찍힌 도로 영상을 자전거 속도로 틀어도 매끄럽게: 이웃한 두 장면 사이에 중간 장면을 만들어 넣는다(광류로 두 장면을 서로 밀어 겹친다).
# 사용법: python tools/ride_video.py 입력 시작장 끝장 "자를 곳(가로:세로:x:y)" 배수 출력.mp4 [밝기 필터]      환경변수 FF = ffmpeg 실행 파일
import os, subprocess, sys
import cv2, numpy as np
src, n0, n1, crop, K, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], int(sys.argv[5]), sys.argv[6]
tone = ',' + sys.argv[7] if len(sys.argv) > 7 and sys.argv[7] else ''
FF = os.environ['FF']; W, H = 1600, 720; cv2.setNumThreads(3)
rd = subprocess.Popen([FF, '-v', 'fatal', '-threads', '3', '-i', src, '-an', '-vf', f"select='between(n,{n0},{n1})',crop={crop},scale={W}:{H}:flags=lanczos{tone}", '-fps_mode', 'passthrough', '-frames:v', str(n1 - n0 + 1), '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
wr = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', '30', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-maxrate', '2800k', '-bufsize', '5600k', '-movflags', '+faststart', '-g', '60', '-pix_fmt', 'yuv420p', '-threads', '4', out], stdin=subprocess.PIPE)
gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32)); dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
small = lambda f: cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (W // 2, H // 2), interpolation=cv2.INTER_AREA)
up = lambda f: cv2.resize(f, (W, H), interpolation=cv2.INTER_LINEAR) * 2
def warp(im, f, s): return cv2.remap(im, gx - s * f[..., 0], gy - s * f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
a = ga = None; N = 0
while True:
    b = rd.stdout.read(W * H * 3)
    if len(b) < W * H * 3: break
    b = np.frombuffer(b, np.uint8).reshape(H, W, 3); gb = small(b)
    if a is not None and K > 1:
        f, g = up(dis.calc(ga, gb, None)), up(dis.calc(gb, ga, None))
        for i in range(1, K): t = i / K; wr.stdin.write(cv2.addWeighted(warp(a, f, t), 1 - t, warp(b, g, 1 - t), t, 0).tobytes())
    if not (a is None and '--join' in sys.argv): wr.stdin.write(b.tobytes())      # --join: 앞 토막의 마지막 장면과 겹치는 첫 장면은 뺀다
    a, ga = b, gb; N += 1
wr.stdin.close(); wr.wait(); print(out, N, '장')
