# Word Pop brand tiles: bl-wp-tiles-logo-01 (7 s master) and bl-wp-table-end-01 (5.5 s end plate).
# Real scale (metres): 20 mm tiles, 9 mm thick, on a sugar-paper tabletop, macro lens, physical f-stops.
#
# Blender (headless):
#   blender -b --factory-startup --python blender/scenes/wp_tiles.py -- --shot logo|end
#           [--times 0.3,1.2 | --anim] [--res 1216x2160] [--samples 96] [--out <dir>] [--probe]
#   --times: stills (PNG 16-bit, <out>/<shot>_t<sec>.png); --anim: <out>/frames/f_####.png; --probe: no render,
#   prints where the lit rows sit in frame per frame (motion check).
# Plain python (no bpy):
#   python wp_tiles.py --masks     letter atlases from the game's own font (Fredoka 700) -> assets/blender/wp-tiles/
#   python wp_tiles.py --check     no-words check of the jumble (rows, columns, diagonals, both directions)
import sys, os, math, random, re, json, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ADIR = os.path.join(ROOT, 'assets', 'blender', 'wp-tiles')
FONT = os.path.join(ROOT, 'assets', 'blender', 'fonts', 'fredoka-700.ttf')  # from word-pop/www/fonts/fredoka.woff2, wght 700
# pass 3: 753x931 cut-out (from word-pop/art/icon-peek-hi.png, same art as www/pip/peek.webp at 411x512), RGB edge-padded
# under the alpha so texture filtering draws no fringe. ~1.8x the pixels he covers on screen, so no upscale needed.
PIP = os.path.join(ADIR, 'pip-peek-753x931.png')
GAME = os.environ.get('WORD_POP_HTML', '')  # optional: the Word Pop game's www/index.html, read only (extra dictionary words)

# 6 x 4 jumble. Row 2 = W-O-R-D, row 3 = P-O-P (1-based). Fillers are consonants only (no AEIOUY, no W/R/D/P),
# so the only vowels on the board are the brand's own O's; every line through them is checked below.
GRID = ['HZJNVM',
        'MWORDC',
        'BPOPGJ',
        'XKSZVL']
BRAND = {(1, c) for c in range(1, 5)} | {(2, c) for c in range(1, 4)}
WORD_CELLS, POP_CELLS = [(1, c) for c in range(1, 5)], [(2, c) for c in range(1, 4)]

# ---------------------------------------------------------------------------------------------------------------------
# no-words check
RUDE = ('ASS ARSE BUM BUTT CUM COCK CUNT DICK DIK FAG FART FUK FUCK FCK FUX GAY HOE JIZZ KKK KNOB NOB NAZI PEE PISS POO '
        'POOP PORN PUS RAPE SEX SHIT SUX SUCK TIT TITS TWAT WTF XXX BOOB BOOBS NUDE SLUT WHORE HELL DAMN KILL DIE DEAD GOD '
        'LSD POT WEED COK KOK FOK SOB').split()
# vowelless English words (the fillers carry no vowels, so these are the only way consonant runs could spell something)
VOWELLESS = 'HMM BRR SHH PST TSK NTH CWM GRR PHT PFFT ZZZ TSKTSK CRWTH MMM HM SH PSST'.split()
# common English words that contain O and could be built around the brand O's by filler consonants
O_WORDS = ('BOB BOG BOX COB COD COG CON COT DOG FOB FOG FOX GOB GOT HOB HOG HOT JOB JOG JOT JOX LOB LOG LOT MOB MOM MOP '
           'MOT NOB NOD NOG NOT NOX POT ROB ROT SOB SOD SON SOT SOX TOG TOM TON TOT TOW VOW VOX WOK WON ZOO BOT HOP LOP '
           'MOJ KOB KOS ZOL FOH MOS NOS ZOS HON KON JOT GOSH JOSH NOSH TOSH MOSH COSH BOSH LOSS MOSS BOSS TOSS FOX OX ON OF '
           'BOMB COMB TOMB LONG SONG TONG BONG GONG HONG MONK BONK HONK CONK ZONK FONT MONTH SNOB SNOT SLOT SLOB BLOT BLOB '
           'CLOT CLOG FLOG GLOB GLOM KNOT SMOG STOP SHOP CHOP CROP DROP FLOP PLOT SPOT SHOT SCOT MOTH BOTH GOTH SOFT LOFT TOFF '
           'FOND BOND POND BLOND FROG FROM PROM SNOG STOMP CLOMP JOLT VOLT MOLT BOLT COLT HOLT DOLT SOLV TOMBS OBJ ORB OPT OFT '
           'OOF OPS SOP KOP GOO BOO MOO TOO LOO HOO COO OOH OWL OWN LOW MOW SOW BOW COW HOW NOW JOW KOW ORC ORT BRO FRO PRO '
           'ODD DOC DOT DON DOS DOJO GOD NOD HOD COD POX BOP COP FOP SOP TOP MOP LOP HOP GOT JOB ROB SOB MOB '
           'WORDS SWORD WORT WORM WORN WORK WORST FORD LORD CORD WOW POPS SOPH SNOW SHOW SLOW GLOW BLOW FLOW CROW GROW '
           'KNOW STOW CHOW PLOW SCOW BROW PROW TROW DROP DROPS PROP CROP SLOP STOP SHOP CHOP KNOP FLOP PLOP GLOP CLOP '
           'TWO GOP POG TOPS COPS HOPS MOPS LOPS SOPS BOPS FOPS GOR ROG OPTS SPOT POTS STOP OPT').split()


def game_words():
    try:
        t = open(GAME, encoding='utf8').read()
    except OSError:
        return set()
    return {w for s in re.findall(r"words:'([A-Z ]+)'", t) for w in s.split()}


def lines(grid):
    """Every directed line (rows, columns, both diagonals) as a list of (r, c) cells, both directions."""
    R, C = len(grid), len(grid[0])
    out = []
    for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
        starts = {(r, c) for r in range(R) for c in range(C) if not (0 <= r - dr < R and 0 <= c - dc < C)}
        for r0, c0 in starts:
            cells, r, c = [], r0, c0
            while 0 <= r < R and 0 <= c < C:
                cells.append((r, c)); r += dr; c += dc
            if len(cells) >= 3:
                out += [cells, cells[::-1]]
    return out


def check(grid=GRID, verbose=True):
    gw = game_words()
    dic = gw | set(RUDE) | set(VOWELLESS) | set(O_WORDS)
    hits, mixed = [], set()
    for cells in lines(grid):
        s = ''.join(grid[r][c] for r, c in cells)
        for i in range(len(cells)):
            for j in range(i + 3, len(cells) + 1):
                sub, sc = s[i:j], cells[i:j]
                if all(x in BRAND for x in sc):
                    continue  # inside the brand words themselves (WORD, POP; reversed WORD holds ROW)
                if any(x in BRAND for x in sc):
                    mixed.add(sub)
                if sub in dic:
                    hits.append((sub, sc))
    if verbose:
        print(f'[check] dictionary: {len(gw)} game words + {len(RUDE)} rude + {len(VOWELLESS)} vowelless + {len(O_WORDS)} O-words')
        print(f'[check] {len(lines(grid))} directed lines; mixed brand/filler strings of 3+: {len(mixed)}')
        print('[check] mixed strings (hand-reviewed):', ' '.join(sorted(mixed, key=lambda x: (len(x), x))))
        print('[check] hits:', hits or 'none')
    return hits


def search(seed=1, tries=20000):
    """Find filler letters that pass check() (used once to pick GRID)."""
    rnd = random.Random(seed)
    pool = 'BCFGHJKLMNQSTVXZ'
    best = None
    for _ in range(tries):
        g = [list('??????') for _ in range(4)]
        for c in range(1, 5): g[1][c] = 'WORD'[c - 1]
        for c in range(1, 4): g[2][c] = 'POP'[c - 1]
        for r in range(4):
            for c in range(6):
                if g[r][c] == '?': g[r][c] = rnd.choice(pool)
        gs = [''.join(x) for x in g]
        flat = ''.join(gs)
        if max(flat.count(ch) for ch in pool) > 2: continue
        if not check(gs, verbose=False):
            return gs
    return best


# ---------------------------------------------------------------------------------------------------------------------
# letter atlas (plain python + PIL)
AT_C, AT_COLS, AT_ROWS = 512, 6, 5
CAP = 0.50  # cap height / tile width (game cell: letter cap ~0.45-0.5 of the tile)


def build_masks():
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    os.makedirs(ADIR, exist_ok=True)
    f100 = ImageFont.truetype(FONT, 100)
    hb = f100.getbbox('H')
    size = round(100 * CAP * AT_C / (hb[3] - hb[1]))
    font = ImageFont.truetype(FONT, size)
    hb = font.getbbox('H')
    img = Image.new('L', (AT_COLS * AT_C, AT_ROWS * AT_C), 0)
    d = ImageDraw.Draw(img)
    for i in range(26):
        ch = chr(65 + i)
        cx, cy = (i % AT_COLS + 0.5) * AT_C, (i // AT_COLS + 0.5) * AT_C
        bb = font.getbbox(ch)
        d.text((cx - (bb[0] + bb[2]) / 2, cy - (hb[1] + hb[3]) / 2), ch, font=font, fill=255)
    img.save(os.path.join(ADIR, 'letters.png'))
    img.filter(ImageFilter.GaussianBlur(5)).save(os.path.join(ADIR, 'letters-blur.png'))
    print('[masks] font size', size, '->', ADIR)


PIP_TILE = (92, 506, 666, 931)  # painted W tile in pip-peek-753x931.png: x0, y0 (top edge), x1, y1 (px, y down)


def build_pip_layers():
    """pass 4: split Pip's peek art around the painted W tile, which a real 3D tile replaces in the end plate.
    back: Pip minus everything inside the tile box (it sits behind the real tile). front: only his claws/wing tips that
    overlap the tile box (they sit on the real tile's face). Tile colour (orange, the white W) is keyed out by colour;
    RGB under partial alpha is padded from the nearest solid pixel so filtering draws no orange fringe."""
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    a = np.asarray(Image.open(PIP)).astype(np.float32) / 255
    rgb, A = a[..., :3], a[..., 3]
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    x0, y0, x1, y1 = PIP_TILE
    box = np.zeros(A.shape, bool); box[y0:, x0 - 6:x1 + 6] = True  # sides: also drop the painted tile's dark outline
    box_soft = ndimage.gaussian_filter(box.astype(np.float32), 1.0)
    orange = np.clip((R - B - 0.12) / 0.2, 0, 1)
    white = np.clip((rgb.min(-1) - 0.6) / 0.15, 0, 1)
    navy = (1 - orange) * (1 - white)
    navy = ndimage.grey_erosion(navy, size=2)  # pull the key 1 px into the claw so no tile-coloured rim survives
    # wing/finger blobs anywhere in the tile box (top band), for the back card: its wings then end in their own painted
    # shape behind the real tile's rounded corners, not along the box's straight cut
    wing = ndimage.binary_opening((navy > 0.5) & box, structure=np.ones((9, 9)))
    wing[y0 + 160:] = False
    wing = ndimage.gaussian_filter(navy * ndimage.binary_dilation(wing, iterations=2), 0.6)
    # claws only: fat blobs in the top band (an opening drops the painted tile's thin dark outline and the W's edges)
    # front: the tile face plus a 24 px margin each side, so the fingers run unbroken from the wing over the real tile's
    # (slightly wider, rounded) edge onto its face instead of floating as dark dots
    inner = np.zeros(A.shape, np.float32); inner[y0 + 2:, x0 - 24:x1 + 24] = 1
    claws = ndimage.binary_opening((navy > 0.5) & (inner > 0), structure=np.ones((9, 9)))
    claws[y0 + 160:] = False
    navy = navy * ndimage.binary_dilation(claws, iterations=2)
    navy = ndimage.gaussian_filter(navy, 0.6)
    front = A * navy * ndimage.gaussian_filter(inner, 1.0)
    # back: also key the painted tile's top-edge highlight out of the rows just above the box
    top = np.zeros(A.shape, np.float32); top[y0 - 6:y0, x0:x1] = 1
    back = A * np.maximum(1 - box_soft, wing) * (1 - orange * top)

    def pad(alpha):
        solid = alpha > 0.85
        _, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
        return rgb[iy, ix]
    for name, al in (('pip-back.png', back), ('pip-front.png', front)):
        out = np.dstack([pad(al), al])
        Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(ADIR, name))
    # height for bump (pass 4): a soft dome from his silhouette, so his outline turns away from the lens and catches the key
    # and rim like a round body. Tried adding the art's high-passed luminance (fur detail): it embossed rings round his eyes
    # and made the fur read as wet metal, i.e. it restyled his face, so the dome alone it is.
    full = np.maximum(back, front)  # silhouette as rendered: back card + fingers
    hgt = ndimage.gaussian_filter(full, 30) * (full > 0.02)
    Image.fromarray((hgt * 65535).astype(np.uint16)).save(os.path.join(ADIR, 'pip-height.png'))
    print('[pip] layers ->', ADIR)


if 'bpy' not in sys.modules:
    try:
        import bpy  # noqa
    except ImportError:
        bpy = None
else:
    import bpy

if bpy is None:
    if '--masks' in sys.argv: build_masks()
    if '--pip' in sys.argv: build_pip_layers()
    if '--search' in sys.argv: print(search())
    if '--check' in sys.argv or len(sys.argv) == 1:
        sys.exit(1 if check() else 0)
    sys.exit(0)

# =====================================================================================================================
# Blender part
# =====================================================================================================================
import bmesh
import numpy as np
from mathutils import Vector, Quaternion, Matrix
sys.path.insert(0, os.path.dirname(HERE))
from lib import (reset, setup, node, link, material, bsdf, math_, light, obj, assign, smooth, lin, mixc,
                 camera, aim, ramp)  # noqa

FPS = 30
VIEW = 'Khronos PBR Neutral'  # keeps the brief's albedos (#2A1760, #FFC93C) true; AgX washes them out
T, H, BEV = 0.020, 0.009, 0.0026      # tile width, thickness, bevel radius (m)
PITCH = 0.0236                        # 3.6 mm gaps
G = 9.81
INK, WHITE, YELLOW = mixc(lin('#2A1760'), (0, 0, 0, 1), 0.35), lin('#F4F3F1'), lin('#FFC93C')  # pass 2: white was #F2EDEA (read cream)
TABLE_HI, TABLE_LO = lin('#FFE1F0'), lin('#FF8CC6')


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'shot': 'logo', 'times': None, 'anim': False, 'res': '1216x2160', 'samples': 96, 'out': None, 'probe': False,
         'resume': False, 'set': {}}
    i = 0
    while i < len(a):
        k = a[i].lstrip('-')
        if k in ('anim', 'probe', 'resume'): o[k] = True
        elif k == 'set': kk, vv = a[i + 1].split('='); o['set'][kk] = float(vv); i += 1
        else: o[k] = a[i + 1]; i += 1
        i += 1
    o['res'] = tuple(int(x) for x in o['res'].split('x'))
    o['samples'] = int(o['samples'])
    o['out'] = o['out'] or os.path.join(ROOT, 'blender', '.work', f"wp-{o['shot']}")
    return o


A = args()
S = A['set']  # tuning overrides: --set key=value


def kv(k, d):
    return S.get(k, d)


# ---------- materials ----------
def objattr(nt, name):
    n = node(nt, 'ShaderNodeAttribute', attribute_type='OBJECT', attribute_name=name)
    return n.outputs['Fac']


def mapped_noise(nt, vec, scale_xyz, detail=2.0, rough=0.5, w=0.0, rot=None):
    """3D noise on vec with anisotropic scale (features long along x when sx << sy)."""
    v = vec
    if rot is not None:
        vr = node(nt, 'ShaderNodeVectorRotate', rotation_type='Z_AXIS'); link(nt, v, vr.inputs['Vector'])
        if isinstance(rot, (int, float)): vr.inputs['Angle'].default_value = rot
        else: link(nt, rot, vr.inputs['Angle'])
        v = vr.outputs[0]
    mp = node(nt, 'ShaderNodeMapping'); link(nt, v, mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = scale_xyz
    mp.inputs['Location'].default_value = (w * 13.1, w * 7.7, w * 3.3)
    n = node(nt, 'ShaderNodeTexNoise', Scale=1.0, Detail=detail, Roughness=rough)
    link(nt, mp, n.inputs['Vector'])
    return n.outputs['Fac']


def ridge(nt, fac, sharp):
    """thin bright line where noise crosses 0.5"""
    return math_(nt, 'POWER', math_(nt, 'SUBTRACT', 1.0, math_(nt, 'ABSOLUTE', math_(nt, 'SUBTRACT', math_(nt, 'MULTIPLY', fac, 2.0), 1.0))), sharp)


def smoothstep(nt, x, a, b):
    mr = node(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP', **{'From Min': a, 'From Max': b})
    link(nt, x, mr.inputs['Value'])
    return mr.outputs['Result']


def mixcol(nt, fac, a, b):
    m = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MIX')
    link(nt, fac, m.inputs['Factor']) if not isinstance(fac, (int, float)) else None
    if isinstance(fac, (int, float)): m.inputs['Factor'].default_value = fac
    for idx, c in ((6, a), (7, b)):
        if isinstance(c, tuple): m.inputs[idx].default_value = c
        else: link(nt, c, m.inputs[idx])
    return m.outputs[2]


def mixf(nt, fac, a, b):
    m = node(nt, 'ShaderNodeMix', data_type='FLOAT')
    link(nt, fac, m.inputs['Factor'])
    for idx, c in ((2, a), (3, b)):
        if isinstance(c, (int, float)): m.inputs[idx].default_value = c
        else: link(nt, c, m.inputs[idx])
    return m.outputs[0]


def mat_tile():
    """bl-wp-mat-tile-01: white candy plastic, light subsurface, inlaid ink letter (atlas by object prop 'letter'),
    clear coat with fingerprints, micro-scratches and orange peel. Object prop 'found' 0..1 turns the body sunny yellow."""
    m, nt, o = material('WP_Tile')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    p = tc.outputs['Object']
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); link(nt, p, sep)
    rnd = nt.nodes.new('ShaderNodeObjectInfo').outputs['Random']
    letter, found = objattr(nt, 'letter'), objattr(nt, 'found')
    # atlas uv
    ul = math_(nt, 'ADD', math_(nt, 'DIVIDE', sep.outputs['X'], T), 0.5, use_clamp=True)
    vl = math_(nt, 'ADD', math_(nt, 'DIVIDE', sep.outputs['Y'], T), 0.5, use_clamp=True)
    col = math_(nt, 'FLOORED_MODULO', letter, AT_COLS)
    row = math_(nt, 'FLOOR', math_(nt, 'DIVIDE', math_(nt, 'ADD', letter, 0.01), AT_COLS))
    U = math_(nt, 'DIVIDE', math_(nt, 'ADD', col, ul), AT_COLS)
    V = math_(nt, 'DIVIDE', math_(nt, 'ADD', math_(nt, 'SUBTRACT', AT_ROWS - 1, row), vl), AT_ROWS)
    uv = nt.nodes.new('ShaderNodeCombineXYZ'); link(nt, U, uv.inputs[0]); link(nt, V, uv.inputs[1])

    def atlas(fn):
        im = bpy.data.images.load(os.path.join(ADIR, fn)); im.colorspace_settings.name = 'Non-Color'
        n = node(nt, 'ShaderNodeTexImage', interpolation='Cubic', extension='CLIP'); n.image = im
        link(nt, uv, n.inputs['Vector'])
        return n.outputs['Color']
    top = smoothstep(nt, sep.outputs['Z'], H / 2 - 0.0006, H / 2 - 0.0002)
    mk = math_(nt, 'MULTIPLY', atlas('letters.png'), top)
    mb = math_(nt, 'MULTIPLY', atlas('letters-blur.png'), top)
    body = mixcol(nt, found, WHITE, YELLOW)
    # faint body shading variation (cast plastic is never perfectly even)
    cloud = mapped_noise(nt, p, (180, 180, 180), detail=3, w=1.0)
    body = mixcol(nt, math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', cloud, 0.5), 0.12), body, (0.85, 0.845, 0.84, 1))
    basec = mixcol(nt, mk, body, INK)

    # fingerprint: ridged rings in a soft oval blob at a random spot on the top face (70% of tiles)
    r2 = math_(nt, 'FRACT', math_(nt, 'MULTIPLY', rnd, 7.31))
    r3 = math_(nt, 'FRACT', math_(nt, 'MULTIPLY', rnd, 13.7))
    cx = math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', r2, 0.5), 0.012)
    cy = math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', r3, 0.5), 0.012)
    dx = math_(nt, 'SUBTRACT', sep.outputs['X'], cx)
    dy = math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', sep.outputs['Y'], cy), 0.75)
    dd = nt.nodes.new('ShaderNodeCombineXYZ'); link(nt, dx, dd.inputs[0]); link(nt, dy, dd.inputs[1])
    dist = node(nt, 'ShaderNodeVectorMath', operation='LENGTH'); link(nt, dd, dist.inputs[0])
    edge_n = mapped_noise(nt, p, (900, 900, 900), detail=3, w=2.0)
    blob = math_(nt, 'SUBTRACT', 1.0, smoothstep(nt, math_(nt, 'ADD', dist.outputs['Value'], math_(nt, 'MULTIPLY', edge_n, 0.0022)), 0.0028, 0.0058))
    blob = math_(nt, 'MULTIPLY', blob, math_(nt, 'LESS_THAN', rnd, 0.7))
    blob = math_(nt, 'MULTIPLY', blob, top)
    wave = node(nt, 'ShaderNodeTexWave', wave_type='RINGS', Scale=kv('fp_scale', 700.0), Distortion=6.0, Detail=2.0,
                **{'Detail Scale': 1.0})
    link(nt, dd, wave.inputs['Vector'])
    ridges = math_(nt, 'POWER', wave.outputs['Fac'], 2.0)
    fp = math_(nt, 'MULTIPLY', blob, math_(nt, 'ADD', 0.45, math_(nt, 'MULTIPLY', ridges, 0.55)))
    # micro-scratches: sparse thin lines in two random directions
    ang = math_(nt, 'MULTIPLY', rnd, 6.283)
    scr = None
    for k, (sx, sy, thr) in enumerate(((50, 5000, 0.62), (80, 7000, 0.66))):
        n = mapped_noise(nt, p, (sx, sy, sx), detail=1.0, w=3.0 + k, rot=math_(nt, 'ADD', ang, 1.3 * k))
        line = ridge(nt, n, 60.0)
        mask = smoothstep(nt, mapped_noise(nt, p, (160, 160, 160), detail=2, w=5.0 + k), thr, thr + 0.06)
        s_ = math_(nt, 'MULTIPLY', line, mask)
        scr = s_ if scr is None else math_(nt, 'MAXIMUM', scr, s_)
    scr = math_(nt, 'MULTIPLY', scr, kv('scratch', 1.6))
    # pass 2: the ink is printed under a thinner, satin coat, so a highlight crossing a face skips the letter and it stays deep
    coat_r = math_(nt, 'ADD', mixf(nt, mk, kv('coat_r', 0.03), kv('ink_coat_r', 0.22)),
                   math_(nt, 'ADD', math_(nt, 'MULTIPLY', fp, kv('fp', 0.9)), math_(nt, 'MULTIPLY', scr, 0.35)))
    b = bsdf(nt, **{'Coat IOR': 1.5, 'Subsurface Radius': (1.0, 0.85, 0.75),
                    'Subsurface Scale': kv('sss_scale', 0.0015)})
    link(nt, mixf(nt, mk, 1.0, kv('ink_coat', 0.0)), b.inputs['Coat Weight'])
    link(nt, mixf(nt, mk, 0.5, kv('ink_spec', 0.12)), b.inputs['Specular IOR Level'])
    link(nt, basec, b.inputs['Base Color'])
    link(nt, mixf(nt, mk, kv('rough', 0.3), 0.6), b.inputs['Roughness'])
    link(nt, mixf(nt, mk, kv('sss', 0.0), 0.0), b.inputs['Subsurface Weight'])  # pass 2: 0.3 -> 0, EEVEE SSS speckled the faces once exposure came down
    link(nt, coat_r, b.inputs['Coat Roughness'])
    # inlay: the ink sits a hair below the surface (soft edge), plus orange peel and scratches in the coat
    peel = mapped_noise(nt, p, (2500, 2500, 2500), detail=2, w=7.0)
    bp = node(nt, 'ShaderNodeBump', Strength=1.0, Distance=kv('inlay', 0.00015))
    link(nt, math_(nt, 'SUBTRACT', 1.0, mb), bp.inputs['Height'])
    link(nt, bp, b.inputs['Normal'])
    hc = math_(nt, 'ADD', math_(nt, 'MULTIPLY', peel, 0.4), math_(nt, 'MULTIPLY', scr, -1.0))
    bc = node(nt, 'ShaderNodeBump', Strength=0.25, Distance=0.00003)
    link(nt, hc, bc.inputs['Height'])
    link(nt, bp, bc.inputs['Normal'])
    link(nt, bc, b.inputs['Coat Normal'])
    link(nt, b, o.inputs['Surface'])
    return m


def mat_table():
    """bl-wp-mat-table-01: pink sugar paper. Fine tooth, mottle, sparse dark-magenta fibre flecks, sheen.
    pass 3: the pale fibre layer (ridged noise in 5 directions, in albedo and bump) is gone. Crop tests showed it alone drew
    the cross-hatch / brush-stroke patches on the open table and inside the soft shadows; bump, fast GI, shadow rays and
    denoise were each ruled out. Only one direction's lines survive, masked to rare patches, as the dark flecks."""
    m, nt, o = material('WP_Table')
    p = nt.nodes.new('ShaderNodeTexCoord').outputs['Object']
    n = mapped_noise(nt, p, (45, 1300, 45), detail=1.2, w=13, rot=1.75)
    dmask = smoothstep(nt, mapped_noise(nt, p, (150, 150, 150), detail=2, w=31), 0.71, 0.73)
    dark = math_(nt, 'MULTIPLY', ridge(nt, n, 5.0), dmask)
    tooth = mapped_noise(nt, p, (2600, 2600, 2600), detail=4, rough=0.6, w=41)
    mott = mapped_noise(nt, p, (22, 22, 22), detail=3, w=51)
    # 0.945: was 0.93 plus the fibres' average lift, so the paper keeps pass 2's brightness
    k_ = math_(nt, 'ADD', kv('paper', 0.945), math_(nt, 'MULTIPLY', mott, kv('mott', 0.10)))  # pass 2: more mottle (was 0.06)
    k_ = math_(nt, 'SUBTRACT', k_, math_(nt, 'MULTIPLY', tooth, kv('tooth', 0.08)))
    cmb = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3): link(nt, k_, cmb.inputs[i])
    base = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', Factor=1.0)
    base.inputs[6].default_value = TABLE_HI; link(nt, cmb, base.inputs[7])
    col = mixcol(nt, math_(nt, 'MULTIPLY', dark, 0.8), base.outputs[2], lin('#E2508F'))
    b = bsdf(nt, Roughness=0.9, **{'Sheen Weight': 0.6, 'Sheen Roughness': 0.35, 'Specular IOR Level': 0.25})
    link(nt, col, b.inputs['Base Color'])
    bp = node(nt, 'ShaderNodeBump', Strength=kv('table_bump', 0.6), Distance=0.0002)
    link(nt, math_(nt, 'MULTIPLY', tooth, 0.6), bp.inputs['Height']); link(nt, bp, b.inputs['Normal'])
    link(nt, b, o.inputs['Surface'])
    return m


def mat_capsule():
    """the game's swipe streak as a translucent pink candy capsule"""
    m, nt, o = material('WP_Capsule', 'BLENDED')
    b = bsdf(nt, Roughness=0.06, Alpha=kv('cap_alpha', 0.62), **{'Base Color': lin('#FF5A9A'), 'Coat Weight': 1.0,
                                                                  'Coat Roughness': 0.02, 'Subsurface Weight': 0.0,
                                                                  'Emission Color': lin('#FF4D8D'), 'Emission Strength': kv('cap_em', 0.15)})
    link(nt, b, o.inputs['Surface'])
    m.use_transparency_overlap = False
    return m


# ---------- scene ----------
def tile_mesh():
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= T; v.co.y *= T; v.co.z *= H
    me = bpy.data.meshes.new('TileMesh'); bm.to_mesh(me); bm.free()
    return me


def add_tile(me, mat, ch, name):
    t = obj(name, me)
    bv = t.modifiers.new('Bevel', 'BEVEL'); bv.width = BEV; bv.segments = 7; bv.harden_normals = True
    smooth(t); assign(t, mat)
    t['letter'] = float(ord(ch) - 65)
    t['found'] = 0.0
    t.rotation_mode = 'QUATERNION'
    return t


def table():
    pl = obj('Table', bpy.data.meshes.new('T'))
    # pass 2: size 3.0 ended in frame on the end plate (dark band up top)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=12.0); bm.to_mesh(pl.data); bm.free()
    assign(pl, mat_table())
    return pl


def lights(drift=0.0):
    """high-key 2:1: big soft key front-left, broad top-back strip (the gloss gradient on the tile tops),
    pink-white world fill, one warm low kicker from back right."""
    tg = Vector((0, 0, 0))
    def at(az, el, d):
        a, e = math.radians(az), math.radians(el)
        return tg + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
    key = light('AREA', 'Key', at(kv('key_az', -110.0) + drift, kv('key_el', 50.0), 0.9), kv('key', 70.0), (1, 0.985, 0.97, 1), size=kv('key_size', 0.4), size_y=kv('key_size', 0.4) * 0.8, target=tg)
    # pass 2: narrow bright strip softbox behind and above. Its reflection is what makes the coat read as gloss; the logo
    # shot keys it to follow the camera (strip_track) so it stays on the tile tops through the crane.
    top = light('AREA', 'TopStrip', at(178, kv('top_el', 31.0), 0.8), kv('top', 6.0), (1, 1, 1, 1), size=kv('top_w', 1.1), size_y=kv('top_h', 0.32), target=tg)
    kick = light('AREA', 'Kicker', at(138 - drift * 0.5, 13, 0.7), kv('kick', 40.0), (1.0, 0.74, 0.48, 1), size=0.12, size_y=0.12, target=tg)
    key.data.spread = math.radians(kv('spread', 55.0))
    for L in (key, top, kick):
        L.data.use_shadow_jitter = bool(kv('jit', 1))
        L.data.shadow_jitter_overblur = 10.0
    w = bpy.data.worlds.new('W'); bpy.context.scene.world = w
    nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    # pass 2: the world is the shadow fill (2:1 high-key needs it ~10x stronger than pass 1's 0.13, with exposure lowered so
    # lit faces sit below PBR Neutral's shoulder instead of clipping). Mostly white so white tiles stay neutral.
    bg = node(nt, 'ShaderNodeBackground', Color=mixc((1, 1, 1, 1), TABLE_HI, kv('world_pink', 0.5)), Strength=kv('world', 1.5))
    # pass 3 gloss test (reverted): a darker world for glossy rays only (Light Path 'Is Glossy Ray') changed nothing in
    # EEVEE; a stronger, tighter strip or lower coat roughness paled the yellow and greyed the ink without crisper bevels.
    link(nt, bg, out.inputs['Surface'])
    return key, top, kick


def render_setup(res, samples, still):
    P = {'res': res, 'fps': FPS, 'frames': 1, 'quality': 'final', 'samples': samples}
    s = setup(P, 'BLENDER_EEVEE', still=still)
    s.render.use_motion_blur = bool(kv('mblur', 1))
    s.render.motion_blur_shutter = 0.5
    s.view_settings.view_transform = VIEW
    s.view_settings.exposure = kv('exposure', -3.3)  # pass 2: was -1.45 (lit faces clipped, frame read as haze)
    # pass 3: no try/except here. Pass 2's block died on horizon_quality (gone in 5.3), so its shadow rays/steps never applied.
    e = s.eevee
    e.shadow_pool_size = '1024'  # 512 overflowed ('Shadow buffer full') on the end plate
    e.fast_gi_resolution = str(int(kv('gi_res', 2)))
    e.use_fast_gi = bool(kv('fgi', 1))
    if 'gi_steps' in S: e.fast_gi_step_count = int(S['gi_steps'])
    if 'gi_rays' in S: e.fast_gi_ray_count = int(S['gi_rays'])
    if 'gi_thick' in S: e.fast_gi_thickness_near = S['gi_thick']
    e.ray_tracing_options.resolution_scale = str(int(kv('rt_res', 1)))
    e.ray_tracing_options.use_denoise = bool(kv('rt_dn', 1))
    e.shadow_ray_count = int(kv('sh_rays', 3))   # pass 2: 1 ray left streaky shadow smudges
    e.shadow_step_count = int(kv('sh_steps', 12))
    return s


# ---------- tumble (analytic, deterministic) ----------
def ease_out_back(x, k=1.9):
    x = min(1, max(0, x)) - 1
    return 1 + (k + 1) * x ** 3 + k * x ** 2


def smooth01(x):
    x = min(1, max(0, x)); return x * x * (3 - 2 * x)


class Tumble:
    """Toss from behind/above: ballistic fall (real g) with spin, lands on an edge, slaps flat with a small rebound,
    hops, slides into its final spot with friction (exponential), yaw settles. Ends exactly on the target pose."""
    def __init__(self, target, yaw, t_land, rnd):
        self.target, self.yaw, self.tl = Vector(target), yaw, t_land
        ang = math.radians(rnd.uniform(-28, 28))
        sp = rnd.uniform(0.22, 0.34)
        self.vh = Vector((math.sin(ang) * sp, -math.cos(ang) * sp, 0))
        self.tc = rnd.uniform(0.05, 0.07)
        self.d = self.vh.normalized() * (0.45 * sp * self.tc)
        self.pl = self.target - self.d
        self.tap = rnd.uniform(kv('tap0', 0.17), kv('tap1', 0.21))  # 14-22 cm drop: frame 0 already has tiles falling in view
        self.vimp = G * self.tap
        self.th_land = rnd.uniform(0.25, 0.6)
        self.om = rnd.uniform(12, 24) * rnd.choice((-1, 1))
        a = rnd.uniform(0, math.tau)
        self.axis = Vector((math.cos(a), math.sin(a), 0))
        self.yaw_off = rnd.uniform(-0.35, 0.35)
        self.omy = rnd.uniform(-5, 5)
        self.tfall = rnd.uniform(0.05, 0.07)

    @staticmethod
    def zc(th):
        th = abs(th) % math.pi
        th = min(th, math.pi - th)
        if th > math.pi / 2: th = math.pi / 2
        return (T / 2 - BEV) * math.sin(th) + (H / 2 - BEV) * math.cos(th) + BEV

    def pose(self, t):
        tau = self.tl - t
        if tau > 0:  # airborne
            tt = min(tau, self.tap)
            z = self.zc(self.th_land) + self.vimp * tt - 0.5 * G * tt * tt + 0.35 * max(0, tau - self.tap)
            xy = self.pl - self.vh * tau
            th = self.th_land + self.om * tau
            yaw = self.yaw + self.yaw_off + self.omy * tau
        else:
            u = -tau
            if u < self.tfall:
                th = self.th_land * math.cos(math.pi / 2 * u / self.tfall)
            else:
                v = u - self.tfall
                th = self.th_land * 0.14 * abs(math.sin(math.pi * v / 0.05)) * math.exp(-v / 0.035)
            v0, hop, uu = 0.1 * self.vimp, 0.0, u
            for _ in range(2):
                dur = 2 * v0 / G
                if uu < dur: hop = v0 * uu - 0.5 * G * uu * uu; break
                uu -= dur; v0 *= 0.3
            z = self.zc(th) + hop
            xy = self.target - self.d * math.exp(-u / self.tc)
            yaw = self.yaw + self.yaw_off * math.exp(-u / 0.07)
        q = Quaternion(self.axis, th) @ Quaternion((0, 0, 1), yaw)
        return Vector((xy.x, xy.y, z)), q


# ---------- logo master ----------
SWEEP = {'WORD': (1.70, 1.93), 'POP': (1.97, 2.20)}
LIFT = 0.004


def cell_xy(r, c):
    return Vector(((c - 2.5) * PITCH, (1.5 - r) * PITCH, 0))


def build_logo():
    rnd = random.Random(7)
    me = tile_mesh()
    mt = mat_tile()
    tiles = []
    # landing windows per row. Pass 2: 0.15 s earlier than pass 1 (front row 0.00-0.16) so frame 0 already has tiles
    # falling through frame; the last tile lands by 0.67 s and is still by about 1.0 s.
    order = {3: (0.00, 0.16), 2: (0.10, 0.31), 1: (0.25, 0.47), 0: (0.41, 0.67)}
    for r in range(4):
        for c in range(6):
            ch = GRID[r][c]
            t = add_tile(me, mt, ch, f'T{r}{c}_{ch}')
            tgt = cell_xy(r, c) + Vector((rnd.uniform(-0.0009, 0.0009), rnd.uniform(-0.0009, 0.0009), 0))
            yaw = math.radians(rnd.uniform(-3.5, 3.5))
            tb = Tumble(tgt, yaw, rnd.uniform(*order[r]), rnd)
            t_found = None
            for word, cells in (('WORD', WORD_CELLS), ('POP', POP_CELLS)):
                if (r, c) in cells:
                    a, b = SWEEP[word]
                    i = cells.index((r, c))
                    t_found = a + (b - a) * (i + 0.5) / len(cells)
            tiles.append((t, tb, t_found, rnd.uniform(-0.6, 0.6)))
    # strays already lying on the table: depth layers in front of and behind the jumble (some face down = blank)
    for i, (x, y, ch, flip) in enumerate(((-0.075, 0.085, 'K', 0), (0.03, 0.13, 'T', 1), (0.11, 0.075, 'B', 0),
                                          (-0.02, 0.20, 'H', 1), (-0.14, 0.17, 'F', 1), (0.16, 0.22, 'M', 0),
                                          (-0.055, -0.07, 'Z', 0), (0.05, -0.115, 'J', 1), (0.0, 0.33, 'X', 1))):
        t = add_tile(me, mt, ch, f'S{i}_{ch}')
        t['letter'] = -100.0 if flip else t['letter']  # off-atlas = blank face
        t.location = (x + rnd.uniform(-0.005, 0.005), y, H / 2)
        t.rotation_quaternion = Quaternion((0, 0, 1), rnd.uniform(-1.2, 1.2))
    # capsules (hook-animated stretched spheres), one per word
    caps = []
    for word, cells in (('WORD', WORD_CELLS), ('POP', POP_CELLS)):
        caps.append((capsule(word), cells, SWEEP[word]))
    return tiles, caps


def capsule(name):
    R = 0.0112
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=R)
    o = bpy.context.active_object; o.name = f'Cap_{name}'
    smooth(o); assign(o, mat_capsule())
    o.scale = (1, 0.92, 0.55)  # a flattened pill hugging the tile tops
    gL, gR = o.vertex_groups.new(name='L'), o.vertex_groups.new(name='R')
    gL.add([v.index for v in o.data.vertices if v.co.x <= 0], 1.0, 'REPLACE')
    gR.add([v.index for v in o.data.vertices if v.co.x > 0], 1.0, 'REPLACE')
    hooks = []
    for g in ('L', 'R'):
        e = bpy.data.objects.new(f'{o.name}_{g}', None); bpy.context.scene.collection.objects.link(e)
        e.parent = o
        hm = o.modifiers.new(f'H{g}', 'HOOK'); hm.object = e; hm.vertex_group = g
        hooks.append(e)
    return o, hooks


def word_x(cells, i):
    return cell_xy(*cells[i]).x


def animate_logo(tiles, caps, frames):
    for f in range(1, frames + 1):
        t = (f - 1) / FPS
        for o, tb, tf, wob in tiles:
            loc, q = tb.pose(t)
            if tf is not None:
                k = ease_out_back((t - tf) / 0.2)
                loc = loc + Vector((0, 0, LIFT * k))
                o['found'] = smooth01((t - tf) / 0.08)
                o.keyframe_insert('["found"]', frame=f)
            o.location, o.rotation_quaternion = loc, q
            o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_quaternion', frame=f)
        for (co, (hl, hr)), cells, (a, b) in caps:
            r0 = cells[0][0]
            x0, x1 = word_x(cells, 0) - 0.004, word_x(cells, -1) + 0.004
            u = (t - a) / (b - a)
            head = x0 + (x1 - x0) * smooth01(u)
            tail = x0 + (x1 - x0) * smooth01((u - 0.45) / 0.75)
            vis = 1.0 if 0 <= u <= 1.3 else 0.0
            shrink = 1 - smooth01((u - 1.05) / 0.25)
            co.location = Vector(((head + tail) / 2, cell_xy(r0, 0).y, H + LIFT * 0.6))
            sc = max(1e-4, vis * shrink)
            co.scale = (sc, 0.92 * sc, 0.55 * sc)
            # hooks are children of the capsule: offsets in its local (pre-scale) space
            half = max(0.0, (head - tail) / 2) / max(sc, 1e-4)
            hl.location, hr.location = (-half, 0, 0), (half, 0, 0)
            for ob in (co, hl, hr):
                ob.keyframe_insert('location', frame=f)
            co.keyframe_insert('scale', frame=f)
    for o, *_ in tiles:
        if o.animation_data and o.animation_data.action:
            pass


def logo_camera(frames, strip=None):
    tgt = Vector((kv('tx', 0.004), kv('ty', 0.0), H / 2 + 0.002))  # pass 2: centred board (pass 1 tx -0.004 clipped right)
    cam = camera((0, -0.5, 0.3), tgt, lens=kv('lens', 90), fstop=kv('fstop', 4.0))
    cam.data.shift_y = kv('shift', -0.06)
    cam.data.dof.aperture_blades = 7
    cam.data.dof.aperture_rotation = 0.2

    def pose(t):
        az, el, d = -10.0, kv('el', 38.0), kv('dist', 0.50)  # pass 2: 0.44 -> 0.50, margin both sides
        az += 0.8 * smooth01(t / 4.0)                  # imperceptible drift so frame 0 is alive
        d -= 0.03 * smooth01((t - 2.2) / 1.8)          # 2.2-4.0 slow dolly in
        k = smooth01((t - 4.0) / 2.1) if t > 4.0 else 0.0
        k = k * k * (3 - 2 * k)                        # extra-soft crane, 4.0-6.1 then hold
        el += (kv('crane_el', 62.0) - 38.0) * k
        az += (kv('crane_az', -28.0) + 9.2) * k
        d += 0.05 * k
        d -= 0.004 * smooth01((t - 6.1) / 0.9)
        return az, el, d

    for f in range(1, frames + 1):
        t = (f - 1) / FPS
        az, el, d = pose(t)
        a, e = math.radians(az), math.radians(el)
        cam.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
        aim(cam, tgt)
        cam.data.dof.focus_distance = (cam.location - (tgt + Vector((0, 0, LIFT * 0.5)))).length
        cam.keyframe_insert('location', frame=f); cam.keyframe_insert('rotation_euler', frame=f)
        cam.data.dof.keyframe_insert('focus_distance', frame=f)
        if strip is not None:  # strip rides behind the board, just above the tile tops' mirror angle
            a, e = math.radians(az + 180 + kv('strip_daz', 0.0)), math.radians(el + kv('strip_del', 8.0))
            strip.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * 0.8
            aim(strip, tgt)
            strip.keyframe_insert('location', frame=f); strip.keyframe_insert('rotation_euler', frame=f)
    return cam


def probe_logo(cam, tiles, frames, step=3):
    from bpy_extras.object_utils import world_to_camera_view
    s = bpy.context.scene
    lit = [o for o, tb, tf, _ in tiles if tf is not None]
    rows = []
    worst = [1, 0, 1, 0]
    for f in range(1, frames + 1, step):
        s.frame_set(f)
        xs, ys = [], []
        for o in lit:
            for v in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
                p = o.matrix_world @ Vector((v[0] * T / 2, v[1] * T / 2, H / 2))
                c = world_to_camera_view(s, cam, p)
                xs.append(c.x); ys.append(1 - c.y)
        rows.append((round((f - 1) / FPS, 2), round(min(xs), 3), round(max(xs), 3), round(min(ys), 3), round(max(ys), 3)))
        if f >= 37:  # after the settle (1.2 s) the lit rows must hold their box
            worst = [min(worst[0], min(xs)), max(worst[1], max(xs)), min(worst[2], min(ys)), max(worst[3], max(ys))]
    for r in rows: print('[probe] t=%.2f x %.3f-%.3f y %.3f-%.3f' % r)
    ok = worst[0] >= 0.2 and worst[1] <= 0.8 and worst[2] >= 0.2 and worst[3] <= 0.6
    print('[probe] after 1.2 s: x %.3f-%.3f (need 0.20-0.80), y %.3f-%.3f (need 0.20-0.60): %s' % (*worst, 'PASS' if ok else 'FAIL'))
    # whole board box (all 24 tiles) after the settle, for centring
    bx = [1, 0, 1, 0]
    for f in range(37, frames + 1, step):
        s.frame_set(f)
        for o, *_ in tiles:
            for v in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
                c = world_to_camera_view(s, cam, o.matrix_world @ Vector((v[0] * T / 2, v[1] * T / 2, H / 2)))
                bx = [min(bx[0], c.x), max(bx[1], c.x), min(bx[2], 1 - c.y), max(bx[3], 1 - c.y)]
    print('[probe] board after 1.2 s: x %.3f-%.3f (centre %.3f), y %.3f-%.3f' % (bx[0], bx[1], (bx[0] + bx[1]) / 2, bx[2], bx[3]))
    # frame 0: tiles moving inside the frame; settle: last time any tile is off its rest pose (before the lift)
    s.frame_set(1)
    moving = 0
    for o, tb, *_ in tiles:
        c = world_to_camera_view(s, cam, o.matrix_world.translation)
        if 0 <= c.x <= 1 and 0 <= c.y <= 1 and c.z > 0 and (tb.pose(0.0)[0] - tb.pose(1 / FPS)[0]).length > 1e-4:
            moving += 1
    settle = 0.0
    for o, tb, *_ in tiles:
        p1, q1 = tb.pose(1.6)
        for k in range(0, 48):
            p, q = tb.pose(k / FPS)
            if (p - p1).length > 1e-4 or q.rotation_difference(q1).angle > math.radians(0.2):
                settle = max(settle, (k + 1) / FPS)
    print('[probe] frame 0: %d tiles moving in frame; all tiles settled by %.2f s' % (moving, settle))


# ---------- end plate ----------
def screen_to_table(cam, u, v, z=0.0):
    """camera-frame point (u right, v down, 0..1) -> point on the plane z"""
    s = bpy.context.scene
    fr = [cam.matrix_world @ p for p in cam.data.view_frame(scene=s)]  # TR, BR, BL, TL
    tr, br, bl, tl = fr
    top = tl.lerp(tr, u); bot = bl.lerp(br, u)
    p = top.lerp(bot, v)
    o = cam.matrix_world.translation
    d = (p - o).normalized()
    k = (z - o.z) / d.z
    return o + d * k


def build_end(frames):
    rnd = random.Random(11)
    tgt = Vector((0, 0, 0.02))
    cam = camera((0, -0.4, 0.3), tgt, lens=kv('lens', 85), fstop=kv('fstop', 3.2))  # pass 2: f/2.2 left flat Pip crisp beside soft tiles
    cam.data.dof.aperture_blades = 7
    a, e, d = math.radians(-6), math.radians(kv('el', 32.0)), kv('dist', 0.42)
    cam.location = tgt + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
    aim(cam, tgt)
    bpy.context.view_layer.update()
    # Pip: cut-out card standing on the table, lower left, facing the camera.
    # pass 4: the painted W tile is gone from his art (build_pip_layers). A real 3D tile from this scene's builder stands in
    # front of the card where it was, and a second card with only his gripping fingers sits on that tile's face, so he
    # holds a tile that is lit, glossy and shadowed like the loose ones beside him.
    im = bpy.data.images.load(PIP)  # original, only for the card geometry (unchanged from pass 3)
    w, h = im.size
    px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, 3]
    rows_ = np.where(px.max(axis=1) > 0.5)[0]
    b0 = rows_.min() / h  # first opaque row from the bottom
    PH = kv('pip_h', 0.053); PW = PH * w / h
    me = bpy.data.meshes.new('PipPlane')
    zb = -b0 * PH
    me.from_pydata([(-PW / 2, 0, zb), (PW / 2, 0, zb), (PW / 2, 0, zb + PH), (-PW / 2, 0, zb + PH)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(); uvd = me.uv_layers[0].data
    for i, uv in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uvd[i].uv = uv

    def pip_mat(name, fn):
        m, nt, o = material(name, 'DITHERED')
        m.use_transparent_shadow = True
        tex = node(nt, 'ShaderNodeTexImage', interpolation=('Cubic', 'Linear', 'Closest', 'Smart')[int(kv('pip_interp', 1))])  # pass 3: Linear (Cubic is a B-spline, softens)
        tex.image = bpy.data.images.load(os.path.join(ADIR, fn))
        # pass 2: less self-glow so the scene's warm key shades him, plus pink bounce from the table rising from his feet
        uvy = nt.nodes.new('ShaderNodeSeparateXYZ'); link(nt, nt.nodes.new('ShaderNodeTexCoord').outputs['UV'], uvy)
        bounce = math_(nt, 'MULTIPLY', math_(nt, 'POWER', math_(nt, 'SUBTRACT', 1.0, uvy.outputs['Y'], use_clamp=True), 3.0), kv('pip_bounce', 0.45))
        tint = mixcol(nt, bounce, (1.0, 0.97, 0.93, 1), lin('#FF9CCB'))  # warm key tint at the top
        col = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', Factor=1.0)
        link(nt, tex.outputs['Color'], col.inputs[6]); link(nt, tint, col.inputs[7])
        b = bsdf(nt, Roughness=kv('pip_rough', 0.8), **{'Emission Strength': kv('pip_em', 0.2), 'Specular IOR Level': 0.2})  # pass 4: 0.55 -> 0.8, bumped fur read as wet metal
        link(nt, col.outputs[2], b.inputs['Base Color']); link(nt, col.outputs[2], b.inputs['Emission Color'])
        link(nt, tex.outputs['Alpha'], b.inputs['Alpha'])
        # pass 4: relief. Bump from pip-height.png (silhouette dome + fur detail) so the key and rim shade him like a body
        hi = bpy.data.images.load(os.path.join(ADIR, 'pip-height.png')); hi.colorspace_settings.name = 'Non-Color'
        ht = node(nt, 'ShaderNodeTexImage', interpolation='Cubic'); ht.image = hi
        bp = node(nt, 'ShaderNodeBump', Strength=kv('pip_bump', 1.0), Distance=kv('pip_bump_d', 0.003))
        link(nt, ht.outputs['Color'], bp.inputs['Height']); link(nt, bp, b.inputs['Normal'])
        link(nt, b, o.inputs['Surface'])
        return m
    pip = obj('Pip', me)
    base = screen_to_table(cam, kv('pip_u', 0.27), kv('pip_v', 0.86))
    pip.location = base
    assign(pip, pip_mat('WP_Pip', 'pip-back.png'))
    # facing: plane normal is -Y in local space; rotate so it faces the camera
    dirc = (cam.location - base); dirc.z = 0; dirc.normalize()
    # pass 3: the card leans back toward the lens axis. Upright, his 6 cm height spanned ~33 mm of depth against a ~5 mm
    # depth of field at f/3.2, so only his feet were sharp; leaned, the whole card sits in the focal plane with his tiles.
    pip.rotation_euler = (math.radians(kv('pip_lean', -28.0)), 0, math.atan2(dirc.x, -dirc.y))
    bpy.context.view_layer.update()
    # the held tile: the scene's tile (same material, 'found' = brand yellow), the painted tile's size and place. Scaled
    # by k so letter and bevel keep a loose tile's proportions (k=1.5: 33 x 24 mm), but only ptile_d thick: the lens has
    # ~5 mm depth of field here, so a 13.5 mm slab put either its letter or his face out of focus.
    me_t = tile_mesh(); mt = mat_tile()
    k = kv('ptile_k', 1.5)
    x0, y0, x1, y1 = PIP_TILE
    tw, th = (x1 - x0) / w * PW, (y1 - y0) / h * PH
    me_h = tile_mesh(); me_h.name = 'PipTileMesh'
    # a little taller and wider than the painted tile: its rounded corners (3.9 mm bevel) otherwise leave pink notches where
    # the painted tile's tighter corners were keyed out of his wings, and the body's cut edge shows over its top
    th *= 1 + kv('ptile_top', 0.12); tw *= kv('ptile_w', 1.05)
    for v in me_h.vertices: v.co.x *= tw / k / T; v.co.y *= th / k / T
    D = kv('ptile_d', 0.006)
    held = add_tile(me_h, mt, 'W', 'PipTile')
    held['found'] = 1.0
    held.scale = (k, k, D / H)
    n = (pip.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()  # card normal, toward the lens
    held.rotation_quaternion = pip.matrix_world.to_quaternion() @ Quaternion((1, 0, 0), math.radians(90))  # letter face -> lens
    cx, cz = ((x0 + x1) / 2 / w - 0.5) * PW, zb + (1 - (y0 + y1) / 2 / h) * PH
    P = pip.matrix_world @ Vector((cx, 0, cz))
    held.location = P + n * (D / 2 + kv('ptile_gap', 0.0005))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get(); ev = held.evaluated_get(dg)
    held.location.z -= min((held.matrix_world @ v.co).z for v in ev.data.vertices)  # rests on the table (on its back edge)
    bpy.context.view_layer.update()
    # fingers card: pip-front.png on a copy of the card scaled about the lens centre (so it projects exactly onto the back
    # card from this camera) and pushed to just in front of the tile's face
    F = held.location + n * (D / 2 + 0.0003)
    o_ = cam.location
    sc = (F - o_).dot(n) / (P - o_).dot(n)
    front = obj('PipFront', me.copy())
    front.matrix_world = Matrix.Translation(o_) @ Matrix.Scale(sc, 4) @ Matrix.Translation(-o_) @ pip.matrix_world
    assign(front, pip_mat('WP_PipFront', 'pip-front.png'))
    # pass 4: soft warm rim from behind-right (the kicker's side), light-linked to his two cards only. It lands on the
    # bump's outward-facing outline, so his edge lights up where a round body would; no shadow (it is behind his own card).
    if kv('pip_rim', 100.0) > 0:
        rim = light('AREA', 'PipRim', base + Vector((0.06, 0.09, 0.09)), kv('pip_rim', 100.0), (1.0, 0.86, 0.78, 1), size=0.05,
                    target=base + Vector((0, 0, 0.03)))
        rim.data.use_shadow = False
        rc = bpy.data.collections.new('PipRimReceivers'); rc.objects.link(pip); rc.objects.link(front)
        rim.light_linking.receiver_collection = rc
    # pass 2/3: a camera-invisible block behind the leaned card gives his body's broad soft shadow on the table. pass 4: the
    # pass-3 contact ellipsoid at his foot line is gone; the real tile stands there now and casts its own contact shadow.
    slab = obj('PipFoot', tile_mesh(), (0, 0, 0), tuple(pip.rotation_euler), (PW * 0.8 / T, 0.010 / T, kv('pip_slab_h', 0.03) / H))
    slab.location = base + pip.rotation_euler.to_matrix() @ Vector((0, 0.0065, kv('pip_slab_h', 0.03) / 2 + 0.002))
    slab.visible_camera = False
    slab.visible_glossy = False
    assign(slab, mt)
    # loose tiles in the lower third
    spots = [(0.50, 0.84, 'W', 18), (0.66, 0.80, 'O', -24), (0.80, 0.88, 'P', 9), (0.42, 0.95, 'K', -40), (0.90, 0.76, 'Z', 31)]
    for i, (u, v, ch, yaw) in enumerate(spots):
        t = add_tile(me_t, mt, ch, f'L{i}_{ch}')
        p = screen_to_table(cam, u, v)
        t.location = (p.x, p.y, H / 2)
        t.rotation_quaternion = Quaternion((0, 0, 1), math.radians(yaw + rnd.uniform(-3, 3)))
    # pass 4: focus a little in front of the card at the held tile's top edge, so his face and the W both hold. Halfway to the
    # tile face (4 mm) pulled the plane far enough forward to soften the loose O, Z and P behind him.
    cam.data.dof.focus_distance = (cam.location - (P + n * kv('pip_fo', 0.002) + Vector((0, 0, th / 2)))).length
    return cam, pip


# ---------- main ----------
def main():
    t0 = time.time()
    reset()
    shot = A['shot']
    if shot == 'end':  # pass 2: end plate a touch brighter and calmer (text sits on it): less mottle and fibre than the logo
        for k_, v_ in (('exposure', -3.0), ('mott', 0.05), ('paper', 0.94)): S.setdefault(k_, v_)
    secs = 7.0 if shot == 'logo' else 5.5
    frames = round(secs * FPS)
    still = bool(A['times'])
    s = render_setup(A['res'], A['samples'], still=False)
    s.frame_start, s.frame_end = 1, frames
    table()
    if shot == 'logo':
        key, top, kick = lights()
        tiles, caps = build_logo()
        animate_logo(tiles, caps, frames)
        top.data.energy, top.data.size, top.data.size_y = kv('top', 40.0), kv('top_w', 1.4), kv('top_h', 0.08)
        cam = logo_camera(frames, top)
        # pass 3: table bounce for the tiles in the air. Their undersides and lens-facing faces see only the lit pink paper,
        # which EEVEE's screen-space GI cannot reach that far up, so they rendered as grey slabs. A soft shadowless light
        # under the table (the paper itself blocks nothing it should: its top faces away) stands in for that bounce, and
        # fades out as the last row lands so the settled board keeps pass 2's lighting.
        bounce = light('AREA', 'Bounce', (0, kv('bnc_y', -0.35), kv('bnc_z', -0.05)), 0, mixc((1, 1, 1, 1), TABLE_HI, 0.6), size=1.2,
                       target=(0, 0.1, 0.15))  # low and on the lens side: reaches undersides and lens-facing faces
        bounce.data.use_shadow = False
        rc = bpy.data.collections.new('BounceReceivers')  # light-linked to the 24 tossed tiles only (not table, strays, fg)
        for o, *_ in tiles: rc.objects.link(o)
        bounce.light_linking.receiver_collection = rc
        for f in range(1, frames + 1):
            t = (f - 1) / FPS
            bounce.data.energy = kv('bounce', 40.0) * (1 - smooth01((t - 0.3) / 0.45))
            bounce.data.keyframe_insert('energy', frame=f)
        bpy.context.scene.frame_set(1)
        # pass 2: big out-of-focus foreground tiles fill the empty lower frame (platform UI band: nothing essential there)
        me, mt = bpy.data.meshes['TileMesh'], bpy.data.materials['WP_Tile']
        for i, (u, v, yaw) in enumerate(((0.10, kv('fg_v', 0.90), 24), (0.68, kv('fg_v', 0.90) + 0.05, -17), (0.97, kv('fg_v', 0.90) - 0.08, 38))):
            t = add_tile(me, mt, 'A', f'F{i}')
            t['letter'] = -100.0  # face down (blank): blurred ink read as dark blobs this close to the lens
            p = screen_to_table(cam, u, v)
            t.location = (p.x, p.y, H / 2)
            t.rotation_quaternion = Quaternion((0, 0, 1), math.radians(yaw))
        if A['probe']:
            probe_logo(cam, tiles, frames)
            return
    else:
        key, top, kick = lights()
        cam, pip = build_end(frames)
        key.data.spread = math.radians(kv('spread', 120.0))
        kd = kv('key_d', 15.0) / 1.8  # pass 3: size scales with distance, so the shadow softness is the same at any key_d
        key.data.size, key.data.size_y = kv('key_size', 0.4) * 2 * kd, kv('key_size', 0.4) * 1.6 * kd  # same softness from 2x distance  # pass 2: 55 deg left the far table (upper frame) in a dark band
        for f in range(1, frames + 1):  # slow light drift only
            t = (f - 1) / FPS; k = 0.5 - 0.5 * math.cos(math.pi * t / secs)
            a, e = math.radians(-40 + 9 * k), math.radians(58 - 3 * k)
            key.location = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * kv('key_d', 15.0)  # pass 2: 0.9 -> 1.8 m; pass 3: 15 m, at 1.8 the far table (top 5% of frame) still fell off ~22% into a dark band
            aim(key, (0, 0, 0)); key.keyframe_insert('location', frame=f); key.keyframe_insert('rotation_euler', frame=f)
            key.data.energy = kv('key', 55.0) * (kv('key_d', 15.0) / 0.9) ** 2 * (1 + 0.06 * math.sin(math.tau * t / secs))
            key.data.keyframe_insert('energy', frame=f)
    os.makedirs(A['out'], exist_ok=True)
    if 'bx0' in S:  # tuning: render only a region (--set bx0=.. bx1=.. by0=.. by1=.., fractions, y from the bottom)
        s.render.use_border = s.render.use_crop_to_border = True
        s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = S['bx0'], S['bx1'], S['by0'], S['by1']
    s.render.image_settings.color_depth = '16' if still else '8'
    if still:
        for ts in A['times'].split(','):
            f = round(float(ts) * FPS) + 1
            s.frame_set(f)
            s.render.filepath = os.path.join(A['out'], f"{shot}_t{float(ts):.1f}.png")
            t1 = time.time()
            bpy.ops.render.render(write_still=True)
            print(f'[wp] {shot} t={ts} frame {f} rendered in {time.time() - t1:.1f} s')
    else:
        os.makedirs(os.path.join(A['out'], 'frames'), exist_ok=True)
        s.render.filepath = os.path.join(A['out'], 'frames', 'f_####')
        s.render.use_overwrite = not A['resume']  # --resume: keep frames already on disk (re-run after a crash)
        bpy.ops.render.render(animation=True)
    print(f'[wp] done in {time.time() - t0:.1f} s')


assert not check(verbose=False), 'jumble spells a word'
main()
