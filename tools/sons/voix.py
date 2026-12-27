"""Fabrique les deux banques de voix du cochon à partir d'enregistrements réels.

    python3 voix.py soundwel.zip cle.json truie.wav dossier-de-sortie

soundwel.zip : base Soundwel, https://zenodo.org/records/8252482 (CC BY 4.0) ; cle.json : son tableau, converti en JSON.
truie.wav    : https://freesound.org/people/felix.blume/sounds/158746/ (CC0), en mono, 24 kHz.
Chaque banque est un seul MP3 ; voix.json donne le début et la durée de chaque voix. Il faut numpy et ffmpeg.
"""
import io, json, subprocess, sys, wave, zipfile
import numpy as np

SR = 24000
zippe, cle, truie, sortie = sys.argv[1:5]


def lire(f):
    w = wave.open(f); n = w.getsampwidth(); a = np.frombuffer(w.readframes(w.getnframes()), {2: np.int16, 4: np.int32}[n]).astype(float)
    a = a.reshape(-1, w.getnchannels()).mean(1) / 2 ** (8 * n - 1); r = w.getframerate()
    if r != SR:  # filtre puis rééchantillonne
        k = np.arange(-48, 49); fc = .45 * SR / r; h = 2 * fc * np.sinc(2 * fc * k) * np.hamming(97); a = np.convolve(a, h, 'same')
        a = np.interp(np.arange(int(len(a) * SR / r)) * r / SR, np.arange(len(a)), a)
    return a


def passe_haut(a, fc):
    F = np.fft.rfft(a); f = np.fft.rfftfreq(len(a), 1 / SR); return np.fft.irfft(F / (1 + (fc / np.maximum(f, 1)) ** 6), len(a))


def enveloppe(a, ms=10):
    k = int(SR * ms / 1000); return np.sqrt(np.convolve(a * a, np.ones(k) / k, 'same'))


def nettoyer(a, fc, niveau, fondu=.012):
    a = passe_haut(a, fc); e = enveloppe(a); s = max(e.max() * .05, np.percentile(e, 10) * 1.6); i = np.flatnonzero(e > s)
    a = a[max(0, i[0] - 240):i[-1] + 720]; n = min(int(fondu * SR), len(a) // 4); r = np.sin(np.linspace(0, np.pi / 2, n)) ** 2; a[:n] *= r; a[-n:] *= r[::-1]
    fort = np.sqrt(np.mean(np.sort(a * a)[-max(1, len(a) // 3):])); a = a * niveau / fort; return np.tanh(a * 1.1) / 1.1


def banque(groupes, nom):
    morceaux, index, t = [np.zeros(SR // 10)], {}, .1
    for g, L in groupes.items():
        index[g] = []
        for a in L:
            index[g].append([round(t, 3), round(len(a) / SR, 3)]); vide = np.zeros(int(.12 * SR)); morceaux += [a, vide]; t += (len(a) + len(vide)) / SR
    x = (np.clip(np.concatenate(morceaux), -1, 1) * 32767).astype(np.int16)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '64k', f'{sortie}/{nom}.mp3'], input=x.tobytes(), check=True)
    return {'fichier': f'{nom}.mp3', 'voix': index}


# Porcelets : les prises les plus propres de chaque contexte.
z = zipfile.ZipFile(zippe); R = 'Soundwel Dataset - Audio and Spectrograms/'; dedans = set(z.namelist())
table = [l for l in json.load(open(cle)) if l.get('Age Category') == 'Piglet' and R + l['Audio Filename'] in dedans]


def choisir(contexte, n, garde=lambda l: True, duree=(.09, 1.2)):
    L = []
    for l in table:
        if l['Context'] != contexte or not garde(l): continue
        a = lire(io.BytesIO(z.read(R + l['Audio Filename'])))
        if not duree[0] <= len(a) / SR <= duree[1]: continue
        e = enveloppe(passe_haut(a, 120)); L.append((e.max() / (np.percentile(e, 8) + 1e-6), l['Audio Filename'], a))
    L.sort(key=lambda q: -q[0]); print(contexte, len(L), [q[1][-22:] for q in L[:n]]); return [q[2] for q in L[:n]]


grave = lambda l: l['Type'] == 'LF'
porcelets = {
    'moi': [nettoyer(a, 90, .3) for a in choisir('LongIsolation', 8, lambda l: 'IsolSow56Pig3' in l['Audio Filename'] and grave(l), (.2, .8))],  # toujours le même porcelet
    'doux': [nettoyer(a, 110, .2) for a in choisir('Huddling', 10, grave)],
    'avant': [nettoyer(a, 120, .22) for a in choisir('BeforeNursing', 8)],
    'apres': [nettoyer(a, 120, .2) for a in choisir('AfterNursing', 8, grave)],
    'dispute': [nettoyer(a, 200, .22) for a in choisir('Fighting', 5, lambda l: l['Type'] == 'HF', (.2, .9))],
}

# Truie : grognements des 48 premières secondes, puis souffle du sommeil.
a = passe_haut(lire(truie), 45); e = enveloppe(a, 40)


def decouper(t0, t1, seuil, mini, maxi, trou=.16):
    s = np.percentile(e[int(t0 * SR):int(t1 * SR)], seuil); i = np.flatnonzero(e[int(t0 * SR):int(t1 * SR)] > s) + int(t0 * SR); L = []
    for b in np.split(i, np.flatnonzero(np.diff(i) > trou * SR) + 1):
        d = (b[-1] - b[0]) / SR
        if mini <= d <= maxi: L.append((b[0] / SR, d, a[max(0, b[0] - 700):b[-1] + 1400]))
    return L


gr = decouper(0, 49, 62, .25, 1.6); so = decouper(52, 122, 70, .5, 2.2, .3); print('grognements', [(round(t, 1), round(d, 2)) for t, d, _ in gr]); print('souffles', [(round(t, 1), round(d, 2)) for t, d, _ in so])
grave_part = lambda x: (np.abs(np.fft.rfft(x)) ** 2)[:int(900 * len(x) / SR)].sum() / (np.abs(np.fft.rfft(x)) ** 2).sum()
gr.sort(key=lambda q: -grave_part(q[2])); la_truie = {'grogne': [nettoyer(q[2], 50, .3, .03) for q in gr[:10]], 'souffle': [nettoyer(q[2], 60, .16, .12) for q in so[:8]]}
json.dump({'truie': banque(la_truie, 'voix-truie'), 'porcelets': banque(porcelets, 'voix-porcelets')}, open(f'{sortie}/voix.json', 'w'), indent=1)
