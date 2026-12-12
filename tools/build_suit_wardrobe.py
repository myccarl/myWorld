"""灰闸的西装角色：在 Rocketbox Business 西装底模上换 1920 年代的衣料，补马甲、鸭舌帽和眼伤敷料。

用法（在项目根目录）：
    tools/.venv/bin/python tools/build_suit_wardrobe.py 原始GLB目录 输出目录 [角色名 ...]

原始 GLB 来自 tools/build_rocketbox.sh（Blender 重定向 + 压缩），文件名就是下面 SUITS 的键。
和 build_brummie_wardrobe.py 不同：西装底模的外套、翻领、衬衫、领带本身就是立体的，
这里不再往身上贴平面的翻领条，只按原贴图的明暗换颜色和织纹，保留原来的衣褶。
"""
import argparse
import io
import json
import math
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from build_brummie_wardrobe import ROLES, ROOT, Tailor, read_glb, replace_image, rgb, write_glb

# 每个角色：外套 / 裤子 / 马甲（None = 不加）/ 领带（None = 原样换成衬衫色，看起来是不打领带的立领衬衫）/
#           衬衫 / 织纹 / 帽子（flat 鸭舌帽，None 不戴）/ 纽扣 / 眼伤敷料（玩家才有）
SUITS = {
    # 你（男版玩家）：炭灰人字呢三件套、黑领带、鸭舌帽
    'rb_suit_player': dict(coat='3b3b3d', trouser='38383a', waistcoat='323234', tie='1f1c1d', shirt='d9d4c8',
                           weave='herringbone', cap='flat', brass='2c2a28', eye=True),
    # 他（阿尔夫，钟表匠）：棕褐粗花呢，马甲，深酒红领带
    'rb_suit_hero': dict(coat='4f4336', trouser='3e3730', waistcoat='5a4a3a', tie='4a2326', shirt='d6cfbf',
                         weave='tweed', cap='flat', brass='7a6446', eye=False),
    # 维克托（运务社）：深藏青细条纹，体面，不戴帽
    'rb_suit_victor': dict(coat='252a35', trouser='23272f', waistcoat='2a2f3a', tie='5b1f22', shirt='e1ddd2',
                           weave='pinstripe', cap=None, brass='8f7a50', eye=False),
    # 埃尔西（妹妹，管账）：深酒红外套、奶白衬衫，不戴帽
    'rb_suit_elsie': dict(coat='4a2a2c', trouser='2f2a2a', waistcoat=None, tie=None, shirt='ddd2bf',
                          weave='tweed', cap=None, brass='8a6d48', eye=False),
    # 你（女版玩家）：深棕套裙、玳瑁色纽扣、钟形帽
    'rb_suit_female': dict(coat='4a3b33', trouser='3f332c', waistcoat=None, tie=None, shirt='cfc2ad',
                           weave='tweed', cap='cloche', brass='6b5238', eye=True),
}
# 帽冠颜色（build_brummie_wardrobe 的 hat() 按名字取，取不到就用默认灰绿）
CROWNS = {'rb_suit_player': '34322f', 'rb_suit_hero': '4a4036', 'rb_suit_female': '3e322b',
          'rb_work_joe': '4a4438', 'rb_work_dan': '3f3a33', 'rb_work_slater': '2f2c29', 'rb_work_nell': '5a4e40'}


def otsu(v):
    """把一组亮度分成亮、暗两堆的分界值。"""
    hist, edges = np.histogram(v, 64)
    w = np.cumsum(hist); m = np.cumsum(hist * edges[:-1])
    w1 = w[-1] - w
    between = (m[-1] * w / w[-1] - m) ** 2 / np.maximum(w * w1, 1)
    return edges[np.argmax(between)]


# 工装 / 制服角色的分区规则：返回 [(区域, 颜色, 织纹, 对比度)]，后面的覆盖前面的
def joe_rules(c):
    # 老乔（驳船主）：原来的格纹粗花呢外套本来就像那个年代，留着不动；酒红衬衫换成旧的米白无领衬衫，黑裤换成棕灯芯绒
    g = c['garment']
    maroon = g & ((c['hue'] > 330) | (c['hue'] < 18)) & (c['sat'] > .25)
    trousers = g & ~c['upper'] & ~c['shoes'] & (c['val'] < .3)
    return [(maroon, 'c2b79f', None, .6), (trousers, '3f352b', 'tweed', .8)]


def slater_rules(c):
    # 斯拉特（收账人）：衬衫袖子卷着、深色马甲，一身旧但干净；按亮度把衬衫和马甲分开
    g = c['garment'] & ~c['shoes']
    up = g & c['upper']
    cut = otsu(c['lum'][up])
    shirt = up & (c['lum'] > cut)
    vest = up & ~shirt
    return [(shirt, 'c3baa5', None, .65), (vest, '2c2724', 'herringbone', .8), (g & ~c['upper'], '302c28', 'herringbone', .8)]


def postman_rules(c):
    # 莫里斯（邮差）：机长制服改成邮政的藏青制服；袖口金线改成红色滚边，胸前铜扣和帽徽留着
    g, t = c['garment'], c['t']
    gold = g & (c['hue'] > 30) & (c['hue'] < 65) & (c['sat'] > .35) & (c['val'] > .3)
    piping = gold & (np.abs(c['x']) > t.half * .9) & (c['y'] < t.neck)
    # 机长胸前的飞行翼徽章和名牌不属于邮差：胸口一侧的金色和白色都换回制服布
    span = t.neck - t.hip
    badge = (gold | c['white']) & (c['x'] > .045) & (c['x'] < t.half * .75) & (c['z'] > 0) & \
        (c['y'] > t.hip + .55 * span) & (c['y'] < t.neck - .06)
    cloth = (g & ~gold & ~c['white'] & ~c['shoes']) | badge
    return [(cloth & c['upper'], '27324b', 'herringbone', .8), (cloth & ~c['upper'], '232b3e', 'herringbone', .8),
            (c['white'] & ~badge, 'd6cfc0', None, .6), (piping, '9c352b', None, .5)]


def dan_rules(c):
    # 丹（老乔的儿子，码头扛活的）：旧的灰蓝粗布衬衫、棕色厚呢工装裤、背带由衬衫上的深色条纹充当
    g, t = c['garment'] & ~c['shoes'], c['t']
    shirt = g & (c['y'] > t.hip + .075 * t.h)  # 原牛仔裤的腰头在骨盆上方，按腰带位置分
    return [(shirt, '5b6168', 'tweed', .7), (g & ~shirt, '4a3d30', 'tweed', .8)]


def martha_rules(c):
    # 玛莎太太（杂货铺）：深苔绿毛线开衫、米色衬衫、深色长裙（裤子正面被围裙挡住）
    g = c['garment'] & ~c['shoes']
    return [(g & c['upper'] & ~c['white'], '434a3f', 'tweed', .8), (c['white'] & c['upper'], 'd2c7b0', None, .6),
            (g & ~c['upper'], '262220', 'tweed', .7)]


def nell_rules(c):
    # 内尔（跑腿的孩子）：旧毛线衫、深色呢裤、黑皮鞋，去掉运动衫的印花和牛仔裤
    g = c['garment']
    t = c['t']
    # 毛衣和裤子的分界放在腰带位置（按身体位置，不按原来牛仔裤和运动衫的颜色）
    top = g & ~c['shoes'] & (c['y'] > t.hip + .02 * t.h)
    return [(top, '6b5d4b', 'tweed', .55), (g & ~top & ~c['shoes'], '3b3731', 'tweed', .8),
            (c['mask'] & c['shoes'] & ~c['skin'], '2b2520', None, .6)]


WORK = {
    'rb_work_joe': dict(rules=joe_rules, coat='4a4438', trouser='3f352b', waistcoat=None, tie=None, shirt='c2b79f',
                        weave='tweed', cap='flat', brass='6b5a40', eye=False),
    'rb_work_slater': dict(rules=slater_rules, coat='2c2724', trouser='302c28', waistcoat=None, tie=None, shirt='c3baa5',
                           weave='herringbone', cap='flat', brass='5a4c3a', eye=False),
    'rb_work_postman': dict(rules=postman_rules, coat='27324b', trouser='232b3e', waistcoat=None, tie=None, shirt='d6cfc0',
                        weave='herringbone', cap=None, brass='b59860', eye=False),
    'rb_work_dan': dict(rules=dan_rules, coat='5b6168', trouser='4a3d30', waistcoat=None, tie=None, shirt='c2b79f',
                        weave='tweed', cap='flat', brass='6b5a40', eye=False),
    'rb_work_martha': dict(rules=martha_rules, coat='4c3a3d', trouser='262220', waistcoat='5b4a4a', tie=None, shirt='d2c7b0',
                           weave='tweed', cap='kerchief', brass='77706b', eye=False, apron='cbc3ad'),
    'rb_work_nell': dict(rules=nell_rules, despeckle=True, coat='6b5d4b', trouser='3b3731', waistcoat=None, tie=None,
                         shirt='c8bea8', weave='tweed', cap='flat', brass='826e4c', eye=False),
}
SUITS.update(WORK)
SUITS['rb_suit_brown']=dict(SUITS['rb_suit_elsie'],coat='5e4937',trouser='483629',shirt='d6c6a9')
# Recolour the existing folds and seams on the three work shirts.
def street_cloth(coat,trousers,cap=None,boots=False):
    def rules(c):
        uniform = c['mask'] & (c['y'] < c['t'].neck) & (c['hand'] < .5)
        shoe = c['y'] < (.213 if boots else .073) * c['t'].h
        leather = (shoe & uniform) | (boots & (c['hand'] >= .5) & ~c['skin'])
        return [(uniform & c['upper'],coat,'tweed',.79),
                (uniform & ~c['upper'],trousers,'herringbone',.71),
                (leather,'39291f',None,.8)]
    return dict(rules=rules,despeckle=True,coat=coat,trouser=trousers,waistcoat=None,
                tie=None,shirt='d2c8ab',weave='tweed',cap=cap,brass='837054',eye=False)

SUITS['rb_work_lawson']=street_cloth('353744','282836','flat')
SUITS['rb_work_peake']=street_cloth('736656','3e3933')
SUITS['rb_work_carver']=street_cloth('3b4945','35302a','flat',boots=True)


def texel_positions(t, w, h):
    """把身体的绑定姿势坐标和手部权重画进身体 UV（每个像素知道自己在身上的哪个位置）。"""
    pos = np.zeros((h, w, 4), np.float32)
    mask = np.zeros((h, w), bool)
    hand = np.array([any(q in b['name'].lower() for q in ('hand', 'finger', 'index', 'middle', 'thumb', 'ring', 'pinky'))
                     for b in t.bones])
    a = np.column_stack([t.p, (hand[t.skin] * t.w).sum(axis=1)])
    coords = t.uv * np.array([w, h]) - .5
    for tri in t.faces:
        uv = coords[tri]
        p0 = uv[0]
        p1, p2 = uv[1] - p0, uv[2] - p0
        det = p1[0] * p2[1] - p1[1] * p2[0]
        if abs(det) < 1e-9:
            continue
        x0, y0 = np.maximum(0, np.ceil(uv.min(axis=0)).astype(int))
        x1, y1 = np.minimum([w - 1, h - 1], np.floor(uv.max(axis=0)).astype(int))
        if x1 < x0 or y1 < y0:
            continue
        yy, xx = np.ogrid[y0:y1 + 1, x0:x1 + 1]
        dx = xx - p0[0]
        dy = yy - p0[1]
        u = (dx * p2[1] - dy * p2[0]) / det
        v = (p1[0] * dy - p1[1] * dx) / det
        m = (u >= -1e-5) & (v >= -1e-5) & (u + v <= 1.00001)
        val = a[tri[0]] + u[..., None] * (a[tri[1]] - a[tri[0]]) + v[..., None] * (a[tri[2]] - a[tri[0]])
        pos[y0:y1 + 1, x0:x1 + 1][m] = val[m]
        mask[y0:y1 + 1, x0:x1 + 1] |= m
    return pos, mask


def hsv(img):
    r, g, b = (img[..., i] / 255 for i in range(3))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    d = mx - mn + 1e-6
    hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return hue, np.where(mx > 0, (mx - mn) / (mx + 1e-6), 0), mx


def cloth_pattern(kind, x, y, z):
    """按身上的真实位置（米）算织纹，接缝两边能对上。对比度很低，远看只是质感。"""
    u = x + .35 * z
    if kind == 'herringbone':
        col = np.floor(u / .011)
        slope = np.where(col % 2 == 0, 1., -1.)
        return 1 + .045 * np.sin(2 * np.pi * (y + slope * (u - col * .011)) / .0042) + .02 * np.where(col % 2 == 0, 1, -1)
    if kind == 'pinstripe':
        stripe = np.exp(-((np.mod(u, .013) - .0065) / .0007) ** 2)
        return 1 + .32 * stripe + .02 * np.sin(2 * np.pi * y / .003)
    # tweed：两向粗纱 + 随机杂色点
    rng = np.random.default_rng(1924)
    fleck = ndimage.gaussian_filter(rng.standard_normal(x.shape), .7)
    return 1 + .04 * np.sin(2 * np.pi * (u + y) / .005) * np.sin(2 * np.pi * (u - y) / .005) + .05 * fleck


class SuitTailor(Tailor):
    def __init__(self, doc, bin_, geo, name):
        spec = SUITS[name]
        ROLES[name] = (spec['coat'], spec['trouser'], spec['waistcoat'] or spec['coat'], spec['cap'] or 'flat', spec['brass'])
        super().__init__(doc, bin_, geo, name)
        self.spec = spec

    def suit_textile(self):
        spec = self.spec
        mat = next(m for m in self.doc['materials'] if m['name'].endswith(' body'))
        image = self.doc['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['extensions']['EXT_texture_webp']['source']
        vi = self.doc['images'][image]['bufferView']
        view = self.doc['bufferViews'][vi]
        lo = view.get('byteOffset', 0)
        source = np.asarray(Image.open(io.BytesIO(self.bin[lo:lo + view['byteLength']])).convert('RGB'), dtype=np.float32)
        h, w, _ = source.shape
        pos, mask = texel_positions(self, w, h)
        x, y, z, hand = pos.transpose((2, 0, 1))
        hue, sat, val = hsv(source)
        lum = source @ np.array([.2126, .7152, .0722])

        skin = (hue > 5) & (hue < 45) & (sat > .18) & (val > .28)
        if spec is SUITS['rb_suit_brown']:
            skin &= (hand > .35) | ((y > self.neck - .075*self.h) & (np.abs(x) < .07*self.h))
        shirt = (val > .52) & (sat < .22) & ~skin
        torso = (y > self.hip - .03 * self.h) & (z > -.02) & (np.abs(x) < self.half * .6)
        # 领带在贴图上是单独的一小块 UV 岛（立体的领带片挂在衬衫前面）：按岛找，不按颜色猜，
        # 否则浅色条纹会被当成衬衫、衬衫的阴影会被当成领带
        islands, count = ndimage.label(mask)
        tie = np.zeros_like(mask)
        for k, sl in enumerate(ndimage.find_objects(islands), 1):
            part = islands[sl] == k
            px, py, pz = x[sl][part], y[sl][part], z[sl][part]
            if (part.sum() < .02 * mask.size and np.abs(px).max() < .075 and py.min() > self.hip - .05 * self.h
                    and py.max() < self.neck + .02 and pz.min() > 0):
                tie[sl] |= part
        shirt &= ~tie
        shoes = y < .073 * self.h
        suit = mask & ~skin & ~shirt & ~tie & ~shoes & (hand < .5)
        # 原贴图的亮度只取大的衣褶，细碎的噪点先抹掉（深色西装的噪点放大后会变成一道道横纹）
        lum = .6 * ndimage.gaussian_filter(lum, 1.6) + .4 * lum

        def recolour(region, colour, pattern=1., contrast=.8):
            ref = np.median(lum[region]) if region.any() else 40.
            ratio = np.clip(lum / max(ref, 1.), .5, 1.5) ** contrast
            return rgb(colour)[None, None, :] * (ratio * pattern)[..., None]

        out = source.copy()
        pattern = cloth_pattern(spec['weave'], x, y, z)
        upper = y > self.hip - .045 * self.h
        if 'rules' in spec:
            # 工装 / 制服：每个角色自己的分区规则（见 WORK_RULES），按顺序一块块换颜色
            garment = mask & ~skin & (hand < .5)
            c = dict(hand=hand, x=x, y=y, z=z, hue=hue, sat=sat, val=val, lum=lum, mask=mask, skin=skin, garment=garment,
                     upper=upper, shoes=shoes, white=(val > .52) & (sat < .22) & ~skin, t=self)
            for region, colour, weave, contrast in spec['rules'](c):
                region = region & mask
                if not region.any():
                    continue
                if spec.get('despeckle'):
                    # 印花（底模 T 恤上的图案）：颜色和这块布的主色差得远的像素，亮度用周围正常像素补上
                    hm = np.median(hue[region])
                    sm = np.median(sat[region])
                    odd = region & ((np.abs((hue - hm + 180) % 360 - 180) > 20) | (np.abs(sat - sm) > .18)
                                    | (val > np.percentile(val[region], 95)))
                    # 图案里和底色同色相、只是更深或更亮的部分：和大范围平均亮度差得多的也算
                    broad = ndimage.gaussian_filter(np.where(region, lum, np.median(lum[region])), 14)
                    odd |= region & (np.abs(lum - broad) > .22 * np.median(lum[region]))
                    odd = ndimage.binary_dilation(odd, iterations=4) & region
                    # 补上的地方用这块布的中间亮度，边缘柔和过渡（周围像素里常有领口、袖口的深色，借过来会发黑）
                    base = np.median(lum[region & ~odd]) if (region & ~odd).any() else np.median(lum[region])
                    soft = ndimage.gaussian_filter(odd.astype(np.float32), 3)
                    lum = lum * (1 - soft) + base * soft
                pat = cloth_pattern(weave, x, y, z) if weave else 1.
                out = np.where(region[..., None], recolour(region, colour, pat, contrast), out)
            _, idx = ndimage.distance_transform_edt(~mask, return_indices=True)
            out = out[tuple(idx)]
            buf = io.BytesIO()
            Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(buf, format='WEBP', quality=90, method=5)
            replace_image(self.doc, self.bin, vi, buf.getvalue())
            return
        out = np.where((suit & upper)[..., None], recolour(suit & upper, spec['coat'], pattern), out)
        out = np.where((suit & ~upper)[..., None], recolour(suit & ~upper, spec['trouser'], pattern), out)
        out = np.where(shirt[..., None], recolour(shirt, spec['shirt'], 1 + .02 * np.sin(2 * np.pi * y / .002)), out)
        if spec['tie']:
            # 原来的条纹压得很淡，只剩一点斜纹织物的感觉
            out = np.where(tie[..., None], recolour(tie, spec['tie'], 1 + .05 * np.sin(2 * np.pi * (x + y) / .006), .35), out)
        else:
            out = np.where(tie[..., None], recolour(tie, spec['shirt'], 1., .3), out)
        if spec['waistcoat']:
            # 马甲：衬衫在西装开口里露出的下半截换成马甲，领口处留一个 V 字，领带从 V 里露出（领带片在马甲前面）
            span = self.neck - self.hip
            vtop = self.hip + span * .60 + 1.9 * np.abs(x)
            vest = shirt & torso & (y < vtop) & (y > self.hip - .02 * self.h)
            out = np.where(vest[..., None], recolour(vest, spec['waistcoat'], pattern) * 1.0, out)
            for k in range(5):  # 一排小纽扣
                by = self.hip + span * (.30 + .075 * k)
                d = np.hypot(x, (y - by)) / (.0045 * self.h / 1.8)
                dot = vest & (d < 1)
                out = np.where(dot[..., None], rgb(spec['brass'])[None, None, :] * (1.15 - .35 * d)[..., None], out)
        # 把新颜色延伸进 UV 岛外的填充区，避免贴图缩小时接缝发亮
        _, idx = ndimage.distance_transform_edt(~mask, return_indices=True)
        out = out[tuple(idx)]
        buf = io.BytesIO()
        Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(buf, format='WEBP', quality=90, method=5)
        replace_image(self.doc, self.bin, vi, buf.getvalue())

    def hat(self):
        if not self.spec['cap']:
            return False
        self.crown = CROWNS.get(self.name)
        super().hat()
        return True

    def walk(self, geo):
        # 原脚本对小孩和老人把上身的步态修正减弱（按名字判断），新名字照旧对应过去
        name = self.name
        if name in ('rb_work_nell', 'rb_work_martha'):
            self.name = 'rb_kid'
        try:
            super().walk(geo)
        finally:
            self.name = name

    def _hit(self, x, y):
        """身体正面在 (x, y) 处的深度和蒙皮权重；腿缝之间没有身体就返回 None（不像 surface() 那样退回最近点）。"""
        t = self.body_tri
        ax = t[:, 1, 0] - t[:, 0, 0]; ay = t[:, 1, 1] - t[:, 0, 1]
        bx = t[:, 2, 0] - t[:, 0, 0]; by = t[:, 2, 1] - t[:, 0, 1]
        den = ax * by - ay * bx
        den = np.where(np.abs(den) > 1e-10, den, np.nan)
        vx = x - t[:, 0, 0]; vy = y - t[:, 0, 1]
        u = (vx * by - vy * bx) / den; v = (ax * vy - ay * vx) / den
        ok = (u >= -1e-5) & (v >= -1e-5) & (u + v <= 1.00001)
        if not ok.any():
            return None
        return self.surface(x, y)

    def apron(self, colour):
        """店里系的半身围裙：系在开衫外面，从腰挂到小腿。每个点贴着身体正面、往外让出一点，
        蒙皮权重取身体那一点的权重，所以走路时跟着腿动；两腿之间悬空的一段取左右两边的平均，像布一样搭过去。"""
        s = self.h / 1.6
        top, bottom = self.hip + .03 * s, .29 * self.h
        half = .13 * s
        rows, cols = 16, 13
        ys = np.linspace(top, bottom, rows)
        xs = np.linspace(-half, half, cols)
        grid = [[self._hit(xx, yy) for xx in xs] for yy in ys]
        z = np.full((rows, cols), np.nan)
        for r in range(rows):
            for c_ in range(cols):
                if grid[r][c_] is not None:
                    z[r, c_] = grid[r][c_][0]
        # 两腿之间：同一行左右两边的深度连成直线
        for r in range(rows):
            row = z[r]
            good = ~np.isnan(row)
            if good.any():
                z[r] = np.interp(np.arange(cols), np.flatnonzero(good), row[good])
        # 垂坠：往下走，布不会比上一行收进去太多（开衫下摆到腿之间不出台阶）
        dy = (top - bottom) / (rows - 1)
        for r in range(1, rows):
            z[r] = np.maximum(z[r], z[r - 1] - .4 * dy)
        # 横向抹平一点，围裙正面不跟着腿缝起伏
        # 开衫的口袋盖比衣身鼓出一点，最上面几行多让开一些，免得口袋从围裙里穿出来
        lift = .013 * s + .014 * s * np.clip(1 - np.arange(rows) / (rows * .45), 0, 1)
        z = ndimage.maximum_filter1d(z, 5, axis=1, mode='nearest')
        z = ndimage.uniform_filter1d(z, 3, axis=1, mode='nearest') + lift[:, None]
        first = len(self.v)
        for r in range(rows):
            for c_ in range(cols):
                hit = grid[r][c_]
                if hit is None:
                    # 取同一行左右最近的两个落点，权重各一半
                    left = next((grid[r][k] for k in range(c_ - 1, -1, -1) if grid[r][k]), None)
                    right = next((grid[r][k] for k in range(c_ + 1, cols) if grid[r][k]), None)
                    pair = [p for p in (left, right) if p] or [self.surface(xs[c_], ys[r])]
                    blend = {}
                    for p in pair:
                        for j, w in zip(p[1], p[2]):
                            blend[j] = blend.get(j, 0) + w / len(pair)
                    top4 = sorted(blend.items(), key=lambda kv: -kv[1])[:4]
                    total = sum(w for _, w in top4) or 1
                    js = [j for j, _ in top4] + [0] * (4 - len(top4))
                    ws = [w / total for _, w in top4] + [0] * (4 - len(top4))
                else:
                    js, ws = hit[1], hit[2]
                tint = .94 + .04 * math.sin(c_ * 1.9 + r * .5) + (.05 if r == 0 else 0)
                self.vertex([xs[c_], ys[r], z[r, c_]], colour, js, ws, tint)
        for r in range(1, rows):
            for c_ in range(1, cols):
                a = first + r * cols + c_
                self.quad(a - cols - 1, a - cols, a, a - 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('source', type=Path)
    ap.add_argument('output', type=Path)
    ap.add_argument('names', nargs='*')
    args = ap.parse_args()
    names = args.names or [n for n in SUITS if (args.source / f'{n}.glb').exists()]
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name in names:
            Path(tmp, f'{name}.glb').write_bytes((args.source / f'{name}.glb').read_bytes())
        subprocess.run(['node', str(ROOT / 'tools/rocketbox_cloth_data.mjs'), tmp, tmp], check=True)
        for name in names:
            geo = json.loads(Path(tmp, f'{name}.glb.json').read_text())
            doc, bin_ = read_glb(args.source / f'{name}.glb')
            scene = doc['scenes'][doc.get('scene', 0)].setdefault('extras', {})
            if 'greyLockHeight' in scene:
                raise ValueError('输入要用 build_rocketbox.sh 刚出来、还没换过衣服的 GLB')
            t = SuitTailor(doc, bin_, geo, name)
            scene['greyLockHeight'] = float(max(t.p[:, 1].max(), t.head[:, 1].max()) - min(t.p[:, 1].min(), t.head[:, 1].min()))
            t.suit_textile()
            t.weave_texture()
            if t.spec.get('apron'):
                t.apron(t.spec['apron'])
                t.primitive('apron')
            if t.hat():
                t.primitive('headwear')
            if t.spec['eye']:
                t.eyepatch()
                t.primitive('left eye dressing')
            t.walk(geo)
            write_glb(doc, bin_, args.output / f'{name}.glb')
            print(name, (args.output / f'{name}.glb').stat().st_size, flush=True)


if __name__ == '__main__':
    main()
