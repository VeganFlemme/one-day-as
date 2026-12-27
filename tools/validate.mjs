// Fait échouer la compilation si une affirmation n'a pas de source, si une scène cite un fait absent
// ou si une ressource n'a pas de licence.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const errors = [];
const sources = read('sources/bibliographie.json');
for (const [id, s] of Object.entries(sources)) for (const k of ['titre', 'auteur', 'annee', 'url', 'lu']) if (!s[k]) errors.push(`source ${id} : champ « ${k} » manquant`);

for (const sp of readdirSync('species').filter((x) => !x.includes('.'))) {
  const dir = `species/${sp}`, claims = read(`${dir}/claims.json`), ids = new Set();
  for (const c of claims) {
    if (ids.has(c.id)) errors.push(`${sp} : identifiant en double « ${c.id} »`);
    ids.add(c.id);
    if (!['etabli', 'probable', 'imagine'].includes(c.niveau)) errors.push(`${sp}/${c.id} : niveau inconnu`);
    if (!c.texte || !c.explication) errors.push(`${sp}/${c.id} : texte ou explication manquant`);
    if (c.niveau !== 'imagine') {
      if (!sources[c.source]) errors.push(`${sp}/${c.id} : source absente de la bibliographie`);
      for (const k of ['passage', 'population', 'pays', 'annee', 'verifie']) if (!c[k]) errors.push(`${sp}/${c.id} : champ « ${k} » manquant`);
    }
  }
  const need = (id, where) => { if (!ids.has(id)) errors.push(`${sp} : « ${id} » cité dans ${where} mais absent de claims.json`); };
  const s = read(`${dir}/species.json`);
  s.affirmationsPerception?.forEach((i) => need(i, 'species.json'));
  if (s.communication) [s.communication.court.affirmation, s.communication.long.affirmation, s.communication.reponse].forEach((i) => need(i, 'species.json'));
  if (existsSync(`${dir}/days`)) for (const f of readdirSync(`${dir}/days`)) {
    const d = read(`${dir}/days/${f}`);
    [...d.justification, ...d.cartes.map((c) => c.id), ...d.evenements.map((e) => e.carte).filter(Boolean), ...Object.values(d.toucher), ...Object.values(d.contexte)].forEach((i) => need(i, f));
    for (const t of Object.values(d.lieu.textures)) if (!existsSync(`${dir}/assets/${t}`)) errors.push(`${sp} : texture ${t} introuvable`);
  }
  if (existsSync(`${dir}/chapitres`)) for (const f of readdirSync(`${dir}/chapitres`).filter((x) => x.endsWith('.json'))) { const c = read(`${dir}/chapitres/${f}`); [...Object.values(c.phrases).map((x) => x[1]), c.fin[2], ...c.faits].forEach((i) => need(i, f)); }
  const lic = read(`${dir}/assets/licences.json`);
  for (const f of readdirSync(`${dir}/assets`)) if (f !== 'licences.json') {
    const l = lic.find((x) => x.fichier === f);
    if (!l?.licence || !l?.source) errors.push(`${sp} : ressource ${f} sans licence enregistrée`);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Affirmations, sources et licences : tout est en ordre.');
