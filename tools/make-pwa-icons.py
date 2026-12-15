#!/usr/bin/env python3
"""완벽한 여행을 위한 — PWA 앱 아이콘 생성기

크림톤 트래블 저널 팔레트(리넨 크림 #FAF5EC · 테라코타 #C85A32 · 딥 에스프레소 #261E18)로
홈 화면 아이콘(PNG 192/512/180/maskable)과 favicon.svg를 만든다.

실행: python3 tools/make-pwa-icons.py
결과: icons/icon-192.png, icons/icon-512.png, icons/icon-512-maskable.png,
      icons/apple-touch-icon-180.png, icons/favicon-32.png, icons/favicon.svg
"""
from PIL import Image, ImageDraw
import math
import os

BG = (250, 245, 236)      # --bg  리넨 크림
INK = (38, 30, 24)        # --text 딥 에스프레소
TERRA = (200, 90, 50)     # --ocean 테라코타
TERRA_DARK = (173, 76, 41)  # --ocean-dark
SAND = (235, 201, 184)    # --ocean-border

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "icons")


def draw_icon(size, *, rounded=True, safe=1.0, transparent=False):
    """size 크기의 아이콘을 그린다. safe<1 이면 그림을 가운데로 줄인다(maskable 여백)."""
    S = size * 4  # 4배로 그린 뒤 줄여서 가장자리를 부드럽게
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0) if transparent else BG + (255,))
    d = ImageDraw.Draw(img)

    if rounded:
        r = int(S * 0.235)
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=r, fill=BG + (255,))

    cx = cy = S / 2
    scale = S * safe

    # 1) 여권 스탬프 링 — 테라코타 원 + 안쪽 가는 모래색 링
    ring_r = scale * 0.345
    ring_w = max(2, int(scale * 0.032))
    d.ellipse([cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r],
              outline=TERRA + (255,), width=ring_w)
    inner_r = ring_r * 0.885
    d.ellipse([cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r],
              outline=SAND + (255,), width=max(1, int(scale * 0.010)))

    # 2) 종이비행기 — 스탬프 안쪽에 꽉 찬 실루엣(작은 크기에서도 또렷하게)
    u = scale * 0.240                 # 비행기 크기 기준(스탬프 안쪽 여백 확보)
    px, py = cx - scale * 0.010, cy - scale * 0.030
    nose = (px + u * 1.00, py - u * 0.70)      # 기수(오른쪽 위)
    left = (px - u * 0.98, py + u * 0.20)      # 왼쪽 날개 끝
    crease = (px + u * 0.20, py + u * 0.55)    # 접힘점(두 날개 사이)
    bottom = (px + u * 0.55, py + u * 1.02)    # 아래 꼬리
    d.polygon([nose, left, crease], fill=TERRA + (255,))
    d.polygon([nose, crease, bottom], fill=TERRA_DARK + (255,))
    # 두 날개 사이 접힘선(크림)
    d.line([nose, crease], fill=BG + (255,), width=max(2, int(scale * 0.013)))

    # 3) 점선 비행 궤적 — 스탬프 아래를 왼쪽에서 오른쪽으로
    tr_y = cy + scale * 0.395
    tr_x0 = cx - scale * 0.27
    tr_x1 = cx + scale * 0.27
    steps = 7
    dot_r = max(1.0, scale * 0.016)
    for i in range(steps):
        t = i / (steps - 1)
        x = tr_x0 + (tr_x1 - tr_x0) * t
        y = tr_y - math.sin(t * math.pi) * scale * 0.030
        rr = dot_r * (0.6 + 0.4 * t)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=TERRA + (170,))

    return img.resize((size, size), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)

    # 일반 아이콘 (둥근 모서리 · 투명 바깥)
    draw_icon(192).save(os.path.join(OUT, "icon-192.png"))
    draw_icon(512).save(os.path.join(OUT, "icon-512.png"))
    # maskable: 바깥 여백 20% — 어떤 마스크에도 그림이 잘리지 않게
    img512m = Image.new("RGBA", (512, 512), BG + (255,))
    inner = draw_icon(512, rounded=False, safe=0.78, transparent=True)
    img512m.alpha_composite(inner)
    img512m.save(os.path.join(OUT, "icon-512-maskable.png"))
    # iOS 홈 화면 아이콘: 정사각 풀블리드 + 알파 없음 (iOS가 알아서 둥글게 깎는다)
    apple = draw_icon(180, rounded=False)
    apple.convert("RGB").save(os.path.join(OUT, "apple-touch-icon-180.png"))
    # 파비콘
    draw_icon(32, rounded=True).save(os.path.join(OUT, "favicon-32.png"))
    print("done:", sorted(os.listdir(OUT)))


if __name__ == "__main__":
    main()
