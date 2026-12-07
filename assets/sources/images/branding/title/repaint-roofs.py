"""opening-c-town.png の手前の家の瓦屋根を、平らなスレート葺きの屋根に塗り替える（2026-12-08）。

瓦らしさ（丸瓦の縦じまと段の模様、つやの点）を消すため、屋根の範囲にある瓦の色を1色に平らにし、
4px ごとに細い横線を入れる。輪郭の線・壁・窓・木は変えない。色は元の画像にある色だけを使い、色数を増やさない。
使い方: python3 repaint-roofs.py <入力PNG> <出力PNG>
"""
import sys
from PIL import Image, ImageDraw

TEAL = {(0x42, 0x5a, 0x5d), (0x73, 0x83, 0x8d), (0x86, 0x95, 0x90), (0x87, 0xa9, 0x9d)}
TERRACOTTA = {(0x95, 0x67, 0x5b), (0xcb, 0x82, 0x68), (0xdc, 0x9c, 0x80)}
# 瓦の継ぎ目の暗い色と、つやの明るい色。壁や輪郭にも使われているため、
# 屋根の内側（上下か左右を同じ屋根に挟まれた点）だけを塗り替える。
SPECK = {
    (0x43, 0x43, 0x4a), (0x6a, 0x60, 0x64), (0xb2, 0x99, 0x8e), (0xcb, 0xab, 0x9f), (0xe4, 0xb8, 0x9b),
    (0xfd, 0xe5, 0xbc), (0xf4, 0xcf, 0xb6), (0xb9, 0xae, 0xaf), (0xd2, 0xb4, 0xa2), (0xfb, 0xed, 0xdc),
    (0xdb, 0xc8, 0xbe), (0xe9, 0xdc, 0xc6), (0x97, 0x84, 0x80),
}
# 輪郭にも使う暗い色。横に長く続くもの（屋根や軒の輪郭）は残し、短い点だけを塗り替える。
OUTLINE = {(0x43, 0x43, 0x4a), (0x6a, 0x60, 0x64)}
# 屋根ごとの範囲 (左, 上, 右, 下)。手前の数軒だけを対象にする。
ROOFS = [
    (0, 203, 112, 240),    # 左下の家
    (112, 193, 210, 224),  # 中央左の家
    (124, 224, 176, 234),  # 中央左の家の下屋
    (176, 177, 250, 200),  # 中央の家
    (44, 172, 120, 194),   # 左奥の家（線路と接するので、下の POLYGON の内側だけを塗る）
    (426, 183, 480, 212),  # 右の家
    (426, 228, 472, 250),  # 右の家の下屋
]
# 線路の砂利も赤茶色なので、範囲の四角では線路まで塗ってしまう屋根。屋根の外形の多角形の内側だけを塗る。
POLYGON = {
    (44, 172, 120, 194): [(66, 173), (100, 173), (100, 175), (119, 175), (119, 188), (56, 188), (45, 193),
                          (44, 189), (54, 182), (62, 177)],
}
# 外周を1ドット囲む屋根。色は元の画像の暗いスレート色で、ほかの家の黒い輪郭より少し薄くしてなじませる。線路と接する屋根の形をはっきりさせる。
OUTLINED = {(44, 172, 120, 194)}
OUTLINE_COLOR = (0x42, 0x5a, 0x5d)
# 屋根ごとに色を指定する範囲。線路の赤茶色と見分けがつくよう、左奥の家はスレート色にする。
FORCE = {(44, 172, 120, 194): 'SLATE'}

# 塗り替え後の色：(地の色, 横線)。青緑の瓦はスレート色、赤茶の瓦は茶色にする。
SLATE = ((0x73, 0x83, 0x8d), (0x6a, 0x60, 0x64))
BROWN = ((0x95, 0x67, 0x5b), (0x6a, 0x60, 0x64))


def repaint(im: Image.Image) -> Image.Image:
    src = im.load()
    kind: dict[tuple[int, int], tuple] = {}
    boxes = [(x, y) for left, top, right, bottom in ROOFS
             for x in range(left, min(right, im.width)) for y in range(top, min(bottom, im.height))]
    top_of = {}
    for left, top, right, bottom in ROOFS:
        for x in range(left, min(right, im.width)):
            for y in range(top, min(bottom, im.height)):
                top_of.setdefault((x, y), top)
    allowed = set(boxes)
    force: dict[tuple[int, int], tuple] = {}
    for box in ROOFS:
        left, top, right, bottom = box
        inside = None
        if box in POLYGON:
            mask = Image.new('L', im.size, 0)
            ImageDraw.Draw(mask).polygon(POLYGON[box], fill=1)
            inside = mask.load()
        for x in range(left, min(right, im.width)):
            for y in range(top, min(bottom, im.height)):
                if inside is not None and not inside[x, y]:
                    # 別の屋根の範囲に含まれない限り、多角形の外は塗らない。
                    if not any(b != box and b[0] <= x < b[2] and b[1] <= y < b[3] for b in ROOFS):
                        allowed.discard((x, y))
                    continue
                if box in FORCE:
                    force[x, y] = SLATE if FORCE[box] == 'SLATE' else BROWN
    boxes = [p for p in boxes if p in allowed]
    for x, y in boxes:
        rgb = src[x, y][:3]
        if rgb in TEAL: kind[x, y] = SLATE
        elif rgb in TERRACOTTA: kind[x, y] = BROWN
    def outline_run(x: int, y: int) -> bool:
        run = 1
        for step in (-1, 1):
            nx = x + step
            while 0 <= nx < im.width and src[nx, y][:3] in OUTLINE:
                run += 1; nx += step
        return run >= 6

    # 内側の点は、隣の屋根の点から広げて決める（並んだ点も消えるよう数回くり返す）。
    for _ in range(6):
        added = {}
        for x, y in boxes:
            if (x, y) in kind or src[x, y][:3] not in SPECK: continue
            if src[x, y][:3] in OUTLINE and outline_run(x, y): continue
            for a, b in (((x - 1, y), (x + 1, y)), ((x, y - 1), (x, y + 1)), ((x - 1, y), (x + 2, y)), ((x, y - 1), (x, y + 2))):
                if kind.get(a) and kind.get(a) == kind.get(b):
                    added[x, y] = kind[a]; break
            else:
                # 上下左右のうち3方向以上が同じ屋根なら、固まった点も屋根の内側とみなす。
                near = [kind.get(n) for n in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))]
                for k in (SLATE, BROWN):
                    if near.count(k) >= 3:
                        added[x, y] = k; break
        if not added: break
        kind.update(added)
    for p, k in force.items():
        if p in kind: kind[p] = k
    out = im.copy()
    px = out.load()
    for (x, y), (base, line) in kind.items():
        px[x, y] = (line if (y - top_of[x, y]) % 4 == 3 else base) + tuple(src[x, y][3:])
    # 外周の線：屋根の点のうち、上下左右のどれかが屋根でない点を輪郭線の色にする。
    for box in OUTLINED:
        left, top, right, bottom = box
        for x in range(left, min(right, im.width)):
            for y in range(top, min(bottom, im.height)):
                if (x, y) not in kind or (x, y) not in force: continue
                if any(n not in kind for n in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                    px[x, y] = OUTLINE_COLOR + tuple(src[x, y][3:])
    return out


if __name__ == '__main__':
    repaint(Image.open(sys.argv[1])).save(sys.argv[2])
