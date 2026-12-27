"""Outils communs : charge le cochon de base (BojanBabic, CC BY 4.0) et le met à plat pour être remodelé."""
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def charger(chemin):
    """Animal debout : tête vers -Y, dos vers +Z, unités en mètres, centré en X."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=chemin)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    corps = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.vertices))
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    arm.animation_data_clear()
    for p in arm.pose.bones:
        p.matrix_basis = Matrix()
        p.custom_shape = None
    bpy.context.view_layer.update()
    for o in (arm, corps):
        m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m
    for o in list(bpy.data.objects):
        if o not in (arm, corps):
            bpy.data.objects.remove(o)
    arm.name, corps.name = 'squelette', 'corps'
    tout_appliquer(arm, corps)
    dx = -arm.data.bones['Bip001 Pelvis_45'].head_local.x
    for o in (arm, corps):
        o.data.transform(Matrix.Translation((dx, 0, 0)))
    activer(arm)  # passer par le mode édition force le recalcul de la pose
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.object.mode_set(mode='OBJECT'); arm.data.update_tag(); bpy.context.view_layer.update()
    b = bmesh.new(); b.from_mesh(corps.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    b.to_mesh(corps.data); b.free()
    if corps.data.has_custom_normals:
        activer(corps); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    corps.data.shade_smooth()
    v = lire(corps)  # les yeux : deux sphères, gardées à part pour leur donner un reflet
    oeil = np.minimum(np.linalg.norm(v - (.077, -.87, .684), axis=1), np.linalg.norm(v - (-.081, -.876, .683), axis=1)) < .0276
    corps.data.attributes.new('oeil', 'FLOAT', 'POINT').data.foreach_set('value', oeil.astype(np.float32))
    return arm, corps


def activer(*objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def tout_appliquer(*objs):
    activer(*objs)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def lire(o):
    v = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3)


def ecrire(o, v):
    o.data.vertices.foreach_set('co', v.astype(np.float32).ravel()); o.data.update()


def normales(o):
    n = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', n); return n.reshape(-1, 3)


def poids(o, noms):
    idx = {o.vertex_groups[n].index for n in noms if n in o.vertex_groups}
    return np.array([sum(g.weight for g in v.groups if g.group in idx) for v in o.data.vertices])


def descendants(arm, nom):
    b = arm.data.bones[nom]; return [nom] + [c.name for c in b.children_recursive]


def tourner(arm, os, axe, degres):
    """Tourne un os (et ses enfants) autour d'un axe du monde passant par son articulation."""
    p = arm.pose.bones[os]; h = p.matrix.translation.copy()
    p.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(degres), 4, Vector(axe)) @ Matrix.Translation(-h) @ p.matrix
    bpy.context.view_layer.update()


def grossir(arm, os, k):
    p = arm.pose.bones[os]; p.scale = (k, k, k) if np.isscalar(k) else k; bpy.context.view_layer.update()


def figer(arm, corps):
    """La pose actuelle devient la pose de repos ; le squelette reste utilisable."""
    activer(corps)
    for m in list(corps.modifiers):
        if m.type == 'ARMATURE':
            bpy.ops.object.modifier_apply(modifier=m.name)
    activer(arm); bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')


def relier(arm, corps):
    m = corps.modifiers.new('squelette', 'ARMATURE'); m.object = arm; corps.parent = arm


def masques(corps, rouge, vert, bleu):
    a = corps.data.color_attributes.get('masques') or corps.data.color_attributes.new('masques', 'FLOAT_COLOR', 'POINT')
    c = np.ones((len(corps.data.vertices), 4), np.float32); o = np.empty(len(c), np.float32); corps.data.attributes['oeil'].data.foreach_get('value', o); c[:, 3] = 1 - o; c[:, 0], c[:, 1], c[:, 2] = rouge, vert, bleu
    a.data.foreach_set('color', np.clip(c, 0, 1).ravel()); corps.data.color_attributes.active_color = a


def exporter(chemin, *objs, matieres='EXPORT'):
    activer(*objs)
    bpy.ops.export_scene.gltf(filepath=chemin, export_format='GLB', use_selection=True, export_animations=False, export_materials=matieres, export_yup=True, export_image_format='WEBP',
                              export_image_quality=82, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False, export_skins=True, export_morph=False)


def diffuser(o, x, n, garde=None):
    """Moyenne avec les voisins, n fois. x : une valeur ou un vecteur par sommet ; garde : part laissée intacte."""
    e = np.empty(len(o.data.edges) * 2, np.int32); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    N = len(o.data.vertices); deg = np.bincount(e.ravel(), minlength=N).clip(1); x = x.astype(float).reshape(N, -1); x0 = x.copy()
    for _ in range(n):
        y = np.stack([np.bincount(e[:, 0], x[e[:, 1], k], N) + np.bincount(e[:, 1], x[e[:, 0], k], N) for k in range(x.shape[1])], 1) / deg[:, None]
        x = .5 * x + .5 * y
        if garde is not None: x = garde[:, None] * x0 + (1 - garde[:, None]) * x
    return x if x.shape[1] > 1 else x[:, 0]
