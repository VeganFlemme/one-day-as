"""Truie allaitante couchée sur le flanc, à partir du cochon de base.
Usage : python truie.py base.glb sortie.glb"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *

base, sortie = sys.argv[1:3]
arm, corps = charger(base)
v = lire(corps)  # la commissure du modèle d'origine remonte comme un sourire : on l'abaisse
for x in (.12, -.12): v[:, 2] -= .055 * np.exp(-(np.linalg.norm(v - (x, -.895, .57), axis=1) / .055) ** 2) * np.clip((v[:, 2] - .48) / .06, 0, 1)
ecrire(corps, v)

# 1. Volumes d'une truie adulte : tronc plus large et plus profond, ventre bas.
v = lire(corps)
os_jambes = [n for r in ('Bip001 L UpperArm_4', 'Bip001 R UpperArm_9', 'Bip001 L Calf_37', 'Bip001 R Calf_42') for n in descendants(arm, r)]
jambes = poids(corps, os_jambes)
tronc = lisse(-.62, -.3, v[:, 1]) * (1 - lisse(.55, .85, v[:, 1])) * (1 - np.clip(jambes, 0, 1))
v[:, 0] *= 1 + .2 * tronc
# Les petites tétines du modèle de base sont effacées avant de modeler celles d'une mère.
sous = lisse(-.5, -.42, v[:, 1]) * (1 - lisse(.55, .64, v[:, 1])) * (1 - lisse(.4, .46, v[:, 2])) * (1 - np.clip(jambes, 0, 1))
v = diffuser(corps, v, 60, 1 - sous)
ventre = lisse(-.42, -.12, v[:, 1]) * (1 - lisse(.4, .62, v[:, 1])) * (1 - lisse(.4, .68, v[:, 2])) * (1 - np.clip(jambes, 0, 1))
v[:, 2] -= .05 * ventre
ecrire(corps, v)

# Leur place, relevée sur le modèle vu de dessous (la texture les porte aussi), élargie comme le tronc.
LONG = (-.212, -.108, -.008, .090, .182, .280, .377, .473); ECART = (.052, .050, .056, .062, .065, .060, .058, .053)
rangs = [(s * e * 1.2, y) for y, e in zip(LONG, ECART) for s in (-1, 1)]

# 2. Seize mamelles sur deux rangs. Le maillage est affiné autour de chacune, puis modelé.
def pres(co, r):
    return any((co.x - x) ** 2 + (co.y - y) ** 2 < r * r for x, y in rangs)
b = bmesh.new(); b.from_mesh(corps.data); b.normal_update()
e = [q for q in b.edges if q.calc_length() > .008 and all(w.co.z < .48 and w.normal.z < -.1 and pres(w.co, .1) for w in q.verts)]
bmesh.ops.subdivide_edges(b, edges=e, cuts=1, use_grid_fill=True, smooth=.5)
bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(corps.data); b.free()
v = lire(corps); n = diffuser(corps, normales(corps), 25); n /= np.linalg.norm(n, axis=1)[:, None]
dessous = lisse(.02, .5, -n[:, 2]) * (1 - lisse(.42, .54, v[:, 2]))
long = lisse(-.42, -.2, v[:, 1]) * (1 - lisse(.46, .6, v[:, 1]))
bosse, rose = np.zeros(len(v)), np.zeros(len(v))
for i, (x, y) in enumerate(rangs):
    d = np.hypot(v[:, 0] - x, (v[:, 1] - y) * .95); k = 1 + .22 * np.sin(i * 2.3)
    bosse += .026 * k * np.exp(-(d / .047) ** 2) + .004 * np.exp(-(d / .02) ** 2)
    rose = np.maximum(rose, np.exp(-(d / .085) ** 2))
nappe = .034 * (np.exp(-((v[:, 0] - .07) / .058) ** 2) + np.exp(-((v[:, 0] + .07) / .058) ** 2)) * long
v += n * ((bosse + nappe) * dessous)[:, None]
ecrire(corps, v)
mamelle = np.maximum(rose, .55 * long * np.exp(-(v[:, 0] / .15) ** 2)) * dessous

# Tétines : petites formes tournées, posées sur chaque glande et liées au même os que la peau.
from mathutils.kdtree import KDTree
corps.data.attributes.new('m', 'FLOAT', 'POINT').data.foreach_set('value', mamelle.astype(np.float32))
corps.data.attributes.new('t', 'FLOAT', 'POINT'); corps.data.attributes.new('id', 'FLOAT', 'POINT')
n = normales(corps); kd = KDTree(len(v))
for i, p in enumerate(v): kd.insert(p, i)
kd.balance()
b = bmesh.new(); b.from_mesh(corps.data)
uv, dl, am, at = b.loops.layers.uv.active, b.verts.layers.deform.active, b.verts.layers.float['m'], b.verts.layers.float['t']; ai = b.verts.layers.float['id']
profil = [(.0135, -.006), (.0112, .000), (.0100, .004), (.0097, .009), (.0100, .013), (.0092, .0162), (.0066, .0182), (.0024, .0188)]  # courtes, épaisses, bout arrondi
N = 16
for i, (x, y) in enumerate(rangs):
    c = min((j for _, j, d in kd.find_range((x, y, .33), .4) if (v[j, 0] - x) ** 2 + (v[j, 1] - y) ** 2 < .012 ** 2), key=lambda j: v[j, 2])
    b.verts.ensure_lookup_table(); ref = b.verts[c]; u0 = next(l[uv].uv.copy() for l in ref.link_loops)
    axe = Vector((n[c][0] * .6 + .16 * np.sign(x), .12 * np.sin(i * 1.9), -1)).normalized()
    q = Vector((0, 0, 1)).rotation_difference(axe).to_matrix(); k = 1 + .2 * np.sin(i * 3.1); anneaux = []
    for r, h in profil:
        an = []
        for a_ in range(N):
            t = 2 * math.pi * a_ / N; w = b.verts.new(Vector(v[c]) + q @ Vector((r * math.cos(t) * k, r * math.sin(t) * k, h * k)))
            for g, val in ref[dl].items(): w[dl][g] = val
            w[am] = 1; w[ai] = i + 1; w[at] = max(0, min(1, h / .015)); an.append(w)
        anneaux.append(an)
    faces = [b.faces.new((A[j], A[(j + 1) % N], B[(j + 1) % N], B[j])) for A, B in zip(anneaux, anneaux[1:]) for j in range(N)] + [b.faces.new(anneaux[-1])]
    for f in faces:
        f.smooth = True
        for l in f.loops: l[uv].uv = u0 + Vector((l.vert.co.x - x, l.vert.co.y - y)) * .05
bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(corps.data); b.free()
def attribut(nom):
    r = np.empty(len(corps.data.vertices)); corps.data.attributes[nom].data.foreach_get('value', r); return r
mamelle, bout, ident = attribut('m'), attribut('t'), attribut('id')
for nom in ('m', 't', 'id'): corps.data.attributes.remove(corps.data.attributes[nom])

# 3. Couchée sur le flanc droit : le ventre regarde +X, la tête est vers -Y.
relier(arm, corps) if not corps.modifiers else None
Y, X, Z = (0, 1, 0), (1, 0, 0), (0, 0, 1)
bassin = arm.pose.bones['Bip001_52']
bassin.matrix = Matrix.Rotation(math.radians(-76), 4, 'Y') @ bassin.matrix  # ventre un peu tourné vers le sol
bpy.context.view_layer.update()
print('ventre vers', (arm.pose.bones['Bip001 L Foot_35'].matrix.translation - arm.pose.bones['Bip001 L Thigh_38'].matrix.translation)[:])
# Pattes du dessus (gauches) qui retombent, pattes écartées pour dégager la mamelle.
tourner(arm, 'Bip001 L Thigh_38', Y, 4); tourner(arm, 'Bip001 R Thigh_43', Y, -12); tourner(arm, 'Bip001 L Thigh_38', Z, 24); tourner(arm, 'Bip001 R Thigh_43', Z, 12)
tourner(arm, 'Bip001 L Calf_37', Z, -14); tourner(arm, 'Bip001 L Foot_35', Z, 18)
tourner(arm, 'Bip001 L UpperArm_4', Y, 27); tourner(arm, 'Bip001 R UpperArm_9', Y, -12); tourner(arm, 'Bip001 L UpperArm_4', Z, -8); tourner(arm, 'Bip001 R UpperArm_9', Z, -22)
tourner(arm, 'Bip001 L Forearm_3', Z, 30); tourner(arm, 'Bip001 R Forearm_8', Z, 22)
# Tête posée au sol, museau un peu rentré vers les petits, oreilles qui tombent.
tourner(arm, 'neck_28', Z, 7); tourner(arm, 'neck_28', X, 9); tourner(arm, 'head_27', Z, 9)
tourner(arm, 'Ear_L_Bone001_24', X, 38); tourner(arm, 'Ear_L_Bone001_24', Y, 14); tourner(arm, 'Ear_L_Bone002_23', X, 34)
figer(arm, corps)

# 4. Le poids : le corps s'écrase sur le sol.
v = lire(corps); tr = -np.percentile(v[:, 2], .3) - .055
v += (.5, 0, tr); arm.data.transform(Matrix.Translation((.5, 0, tr)))
s = .035; v[:, 2] = np.where(v[:, 2] < 3 * s, s * np.log1p(np.exp(np.clip(v[:, 2] / s, -30, 30))) * (3 * s) / (s * np.log1p(np.exp(3))), v[:, 2])
v[:, 2] -= v[:, 2].min() - .001
large = np.exp(-(v[:, 2] / .12) ** 2) * lisse(-.6, -.3, v[:, 1]) * (1 - lisse(.5, .8, v[:, 1]))
v[:, 0] += .03 * large * np.sign(v[:, 0] - np.median(v[:, 0]))
ecrire(corps, v)
jambes = np.clip(poids(corps, os_jambes), 0, 1)
mamelle = diffuser(corps, mamelle, 4); sale = np.clip(1 - v[:, 2] / .2, 0, 1) * .8 + .25 * jambes
pied = np.clip(poids(corps, [g.name for g in corps.vertex_groups if ' Hand' in g.name or ' Foot' in g.name]) * 1.4, 0, 1) * .75
corne = np.clip(poids(corps, [g.name for g in corps.vertex_groups if 'Toe0' in g.name or 'Finger0' in g.name]) * 1.5 - .25, 0, 1)
nu = np.clip(np.maximum(np.maximum(mamelle * 1.1, pied), corne), 0, 1)  # bleu à 0 sans rouge : la corne des onglons
masques(corps, np.clip(mamelle * .75 + bout * .4, 0, 1), sale * (1 - .7 * mamelle), 1 - nu)
# Bout et direction de chaque tétine, pour y placer les porcelets (repère three.js : Y vers le haut).
import json
points = []
for i in range(1, len(rangs) + 1):
    q = v[(ident == i) & (bout > .99)].mean(0); r = v[(ident == i) & (bout < .06)].mean(0); a_ = (q - r) / np.linalg.norm(q - r)
    points.append({'p': [round(float(c), 4) for c in (q[0], q[2], -q[1])], 'n': [round(float(c), 3) for c in (a_[0], a_[2], -a_[1])]})
json.dump(points, open(sys.argv[3], 'w'))
relier(arm, corps)
corps.name = 'truie'
print('triangles', len(corps.data.polygons), 'boîte', lire(corps).min(0).round(2), lire(corps).max(0).round(2))
exporter(sortie, corps, arm)
