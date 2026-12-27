"""Porcelet nouveau-né (environ 1,4 kg) dans plusieurs poses, à partir du cochon de base.
Usage : python porcelet.py base.glb sortie.glb pose triangles"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *

base, sortie, pose, cible = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
arm, corps = charger(base)

# Proportions de nouveau-né : grosse tête, museau court, corps étroit, pattes fines.
v = lire(corps)
tete = np.clip(poids(corps, descendants(arm, 'head_27')), 0, 1)
cou = Vector(arm.data.bones['head_27'].head_local); c = np.array(cou)
oreille = np.clip(poids(corps, [n for n in descendants(arm, 'head_27') if n.startswith('Ear')]), 0, 1)
tete_d = diffuser(corps, tete, 60, lisse(-.72, -.82, v[:, 1]) * tete); tronc_h = 1 - .35 * lisse(.62, .5, v[:, 2])  # transition douce au cou, joue moins lourde
museau = lisse(-.84, -1.1, v[:, 1]) * tete
v[:, 1] += museau * .085; v[:, 2] += museau * .012
v += (v - c) * (tete_d * .4 * tronc_h)[:, None]
for s_, nom in ((1, 'Ear_L_Bone001_24'), (-1, 'Ear_R_Bone001_22')):
    o = c + (np.array(arm.data.bones[nom].head_local) - c) * 1.4; k = oreille * (np.sign(v[:, 0]) == s_)
    v += (o - v) * (k * .3)[:, None]
jambes = np.clip(poids(corps, [n for r in ('Bip001 L UpperArm_4', 'Bip001 R UpperArm_9', 'Bip001 L Calf_37', 'Bip001 R Calf_42') for n in descendants(arm, r)]), 0, 1)
tronc = lisse(-.7, -.4, v[:, 1]) * (1 - tete_d)
v[:, 0] *= 1 - .2 * tronc * (1 - jambes)
v[:, 2] += .05 * tronc * (1 - jambes) * (1 - lisse(.4, .7, v[:, 2]))
v[:, 1] = np.where(v[:, 1] > -.5, -.5 + (v[:, 1] + .5) * (1 - .12 * lisse(-.5, .2, v[:, 1])), v[:, 1])
ecrire(corps, v)

if len(corps.data.polygons) > cible:
    m = corps.modifiers.new('moins', 'DECIMATE'); m.ratio = cible / len(corps.data.polygons); m.use_collapse_triangulate = True
    while corps.modifiers[0] != m:
        activer(corps); bpy.ops.object.modifier_move_up(modifier=m.name)
    activer(corps); bpy.ops.object.modifier_apply(modifier=m.name)

Y, X, Z = (0, 1, 0), (1, 0, 0), (0, 0, 1)
G, D = ('Bip001 L UpperArm_4', 'Bip001 L Forearm_3', 'Bip001 L Hand_2'), ('Bip001 R UpperArm_9', 'Bip001 R Forearm_8', 'Bip001 R Hand_7')
AG, AD = ('Bip001 L Thigh_38', 'Bip001 L Calf_37', 'Bip001 L HorseLink_36'), ('Bip001 R Thigh_43', 'Bip001 R Calf_42', 'Bip001 R HorseLink_41')
def plier(chaine, *angles):
    for o, a in zip(chaine, angles): tourner(arm, o, X, a)
sol = .0
if pose == 'tete':        # à genoux devant, tendu vers la tétine
    plier(G, -38, 70, 30); plier(D, -28, 62, 34); plier(AG, -14, 20, -10); plier(AD, 8, 6, -4)
    tourner(arm, 'Bip001 Spine1_32', X, 10); tourner(arm, 'neck_28', X, -16); tourner(arm, 'head_27', X, -8); tourner(arm, 'Jaw_14', X, 9); sol = .02
elif pose == 'couche':    # endormi sur le flanc
    plier(G, -30, 40, 20); plier(D, -14, 24, 20); plier(AG, 22, -16, 10); plier(AD, 34, -20, 10); tourner(arm, 'neck_28', X, 14)
    p = arm.pose.bones['Bip001_52']; p.matrix = Matrix.Rotation(math.radians(-82), 4, 'Y') @ p.matrix; bpy.context.view_layer.update(); sol = .05
elif pose == 'debout':
    plier(G, -10, 6, 0); plier(D, 10, 2, 0); plier(AG, 8, -4, 2); plier(AD, -8, 4, 0); tourner(arm, 'neck_28', X, -10); tourner(arm, 'head_27', Z, 14)
for o in ('Ear_L_Bone001_24', 'Ear_R_Bone001_22'): tourner(arm, o, X, -34)
figer(arm, corps)

ECH = .162  # donne environ 27 cm du museau à la queue
v = lire(corps); v[:, 2] -= np.percentile(v[:, 2], .6) + sol; v[:, 2] = np.maximum(v[:, 2], .002 + .1 * np.minimum(v[:, 2], 0)); v *= ECH
arm.data.transform(Matrix.Scale(ECH, 4)); ecrire(corps, v)
rouge = .35 * np.clip(poids(corps, ['nose_02_15', 'nose_01_16']), 0, 1) + .25 * np.clip(poids(corps, [g.name for g in corps.vertex_groups if g.name.startswith('Ear')]), 0, 1)
masques(corps, rouge, np.zeros(len(v)), np.ones(len(v)))
relier(arm, corps); corps.name = 'porcelet'
print(pose, 'triangles', len(corps.data.polygons), 'boîte', v.min(0).round(3), v.max(0).round(3))
exporter(sortie, corps, arm, matieres='NONE')  # la peau vient du fichier de la truie
