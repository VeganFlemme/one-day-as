# Découpe et assemble les sons de chaque animal : python3 tools/sons/especes.py <dossier des sons téléchargés>
# Les fichiers d'origine ne sont pas dans le dépôt ; leurs adresses sont dans species/*/assets/licences.json.
import json, os, subprocess, sys
import numpy as np
N, P, R = 44100, sys.argv[1], os.path.join(os.path.dirname(__file__), '..', '..')
FS, ZE = 'https://freesound.org/s/%s/', 'https://zenodo.org/records/%s'
CC0, BY = 'CC0 1.0', 'CC BY 4.0'
# groupe : liste de (fichier, début, durée, filtre ffmpeg) ; boucle si le nom finit par « _b »
E = {
 'abeille': ({'ruche_b': [('sons/ruche-H1-extrait.wav', 8, 14, 'highpass=f=90')], 'vol_b': [('sons/vol-abeille-anne.mp3', 20, 9, 'highpass=f=80')]},
   [('Annotated dataset for beehive sound recognition', ZE % 1321278, 'Inês Nolasco et collègues', BY), ('Bee recorded individually, Anne', FS % 584508, 'felix.blume', CC0)]),
 'vache': ({'mere': [('sons/appel-mere.wav', 0, 2, '')], 'grave': [('sons/appel-grave.wav', 0, 3.2, '')], 'veau': [('sons/veau.wav', 0, 3.1, '')], 'mache_b': [('sons/mache.mp3', .3, 10.4, '')], 'traite_b': [('sons/traite.mp3', 30, 16, '')]},
   [('CowRumIA Bovine Vocalization Dataset', ZE % 20406266, 'Daniel Alejandro Tena Salas et collègues', BY), ('Cow Breathing and Chewing', FS % 764587, 'elricadavis', CC0), ('milking parlour', FS % 660697, 'bruno.auzet', CC0)]),
 'rat': ({'cris': [('sons/rats-50khz-ralenti8.wav', 0, 4.5, ''), ('sons/rats-50khz-ralenti8.wav', 6, 4.5, ''), ('sons/rats-50khz-ralenti8.wav', 12, 4.5, '')], 'alarme': [('sons/rat-22khz-ralenti4.wav', .1, 3.2, ''), ('sons/rat-22khz-ralenti4.wav', 3.82, 2.75, '')], 'ronge': [('sons/rat-ronge.mp3', 3.4, 3, ''), ('sons/rat-ronge.mp3', 11.3, 3.5, '')], 'porte': [('sons/labo-porte.mp3', 8, 7, '')], 'labo_b': [('sons/labo-porte.mp3', .3, 7, '')]},
   [('Vocalisations de rats, 20220603_MLE_03_04', ZE % 20624473, 'Elodie Ey et collègues', BY), ('Female Rat 22kHz extinction', ZE % 20626528, 'Emma Cahill', BY), ('rat gnawing a rusk', FS % 143250, 'Zabuhailo', CC0), ('Laboratory fridge air-conditioner plus door closing', FS % 324667, 'kentspublicdomain', CC0)]),
 'poule': ({'foule_b': [('sons/poulailler-foule-194939.mp3', 12, 16, '')], 'plainte': [('sons/quatre-pondeuses-96958.mp3', 0, 4.2, ''), ('sons/quatre-pondeuses-96958.mp3', 5, 4, ''), ('sons/quatre-pondeuses-96958.mp3', 16, 4.8, '')], 'alerte': [('sons/alerte-chat-316921.mp3', 2, 5, '')]},
   [('hens running about', FS % 194939, 'soundmary', BY), ('chicken_freesound', FS % 96958, 'deia15', CC0), ('Chicken Alarm Call', FS % 316921, 'Rudmer_Rotteveel', CC0)]),
 'cachalot': ({'coda': [(f'brut/dswp-{k}.wav', 0, 2.1, 'highpass=f=400') for k in (1, 10, 100, 1000)], 'clics_b': [('sons/noaa-clics.mp3', .2, 5.8, 'highpass=f=300')], 'navire_b': [('sons/navire-movingship.flac', 340, 16, '')]},
   [('Dominica Sperm Whale Project, codas', 'https://huggingface.co/datasets/orrp/DSWP', 'Dominica Sperm Whale Project', BY), ('Sperm whale clicks', 'https://www.fisheries.noaa.gov/national/science-data/sounds-ocean-mammals', 'NOAA Fisheries', 'domaine public (administration des États-Unis)'), ('MovingShip Preview Subset', ZE % 24652482, 'Chen Ling et collègues', BY)]),
 'saumon': ({'cage_b': [('sons/cage-ucat.mp3', 40, 16, 'lowpass=f=900')], 'moteur_b': [('sons/fs-711457.mp3', 120, 12, 'lowpass=f=700')]},
   [('Salmon behavioural response to robots in an aquaculture sea cage', ZE % 4931418, 'Maarja Kruusmaa et collègues', CC0), ('boat propeller under water', FS % 711457, 'klankbeeld', BY)]),
 'poulpe': ({'mer_b': [('sons/705053.mp3', 60, 16, '')], 'bateau': [('sons/45435.mp3', 2, 14, '')]},
   [('Sea underwater with slight waves, crustacean chirps, bubbles', FS % 705053, 'felix.blume', CC0), ('Hydrophone at boatramp, Boat Arrives', FS % 45435, 'digifishmusic', BY)]),
}
def lire(f, d, l, filtre):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(d), '-t', str(l), '-i', f, *(['-af', filtre] if filtre else []), '-ac', '1', '-ar', str(N), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).copy()
for e, (groupes, cred) in E.items():
    if len(sys.argv) > 2 and e not in sys.argv[2:]: continue
    out, t, voix = [np.zeros(N // 10, np.float32)], .1, {}
    for g, L in groupes.items():
        nom = g.removesuffix('_b')
        for f, d, l, fi in L:
            x = lire(f'{P}/{e}/{f}', d, l, fi); x -= x.mean()
            if g.endswith('_b'): # la fin se fond dans le début : la boucle ne s'entend pas
                k = min(N, len(x) // 4); r = np.linspace(0, np.pi / 2, k); y = x[:-k].copy(); y[:k] = y[:k] * np.sin(r) + x[-k:] * np.cos(r); x = y; x *= .11 / (np.sqrt((x ** 2).mean()) + 1e-6)
            else: k = N // 50; x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k); x *= .8 / (np.abs(x).max() + 1e-6)
            x = np.clip(x, -.97, .97); voix.setdefault(nom, []).append([round(t, 3), round(len(x) / N, 3)]); out += [x, np.zeros(N // 10, np.float32)]; t += len(x) / N + .1
    A = f'{R}/species/{e}/assets'; os.makedirs(A, exist_ok=True); m = f'{A}/voix.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(N), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', m], input=np.concatenate(out).tobytes(), check=True)
    json.dump({'voix': {'fichier': 'voix.mp3', 'voix': voix}}, open(f'{A}/voix.json', 'w'))
    lic = [dict(fichier='voix.mp3', titre=t_, source=s, licence=l, auteur=a, modification='extrait, filtré, assemblé') for t_, s, a, l in cred] + [dict(fichier='voix.json', titre='Repères des sons', source='projet', licence='projet')]
    json.dump(lic, open(f'{A}/licences.json', 'w'), ensure_ascii=False, indent=1); print(e, round(t, 1), 's', os.path.getsize(m) // 1024, 'Ko')
