// Questions à zone à pointer (QZONE) : image où l'étudiant pose ses repères,
// correction (zones attendues et repères), éditeur du back-office où l'on
// dessine les zones justes sur l'image.
import { html, brut } from '../lib/html.js';
import { lireReperes, ecrireReperes, zonesTouchees, zoneValide, svgZone, centreZone, nbZonesAttendues } from '../lib/zones.js';

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Image de la question (« qcm-img:<chemin> », lien chargé ensuite par chargerImages).
export function imageZone(q) {
  if (!q.image_zone) return html`<p class="alerte attention">Image manquante.</p>`;
  const chemin = String(q.image_zone).replace(/^qcm-img:/, '');
  return html`<img data-qcm-img="${chemin}" alt="Image de la question" draggable="false">`;
}

const consigne = (n) =>
  n > 1
    ? `Placez ${n} repères sur l'image, un par zone demandée. Touchez un repère pour le retirer.`
    : "Touchez l'image pour placer votre repère. Touchez-la ailleurs pour le déplacer.";

function reperesHtml(reperes, fige) {
  return reperes.map(
    ([x, y], i) => html`<button type="button" class="repere" style="left:${x}%;top:${y}%" data-repere="${i}" ${fige ? 'disabled' : ''}
      aria-label="Repère ${i + 1}${fige ? '' : ' : toucher pour le retirer'}">${reperes.length > 1 ? i + 1 : ''}</button>`
  );
}

// Zone de réponse de l'étudiant. La réponse est gardée dans un champ caché
// [data-qroc] (même chemin que la réponse écrite d'une QROC) ; chaque repère
// posé déclenche « input » et « change » comme une saisie.
export function pointage(q, reponse, fige = false) {
  const n = q.nb_reponses || 1;
  const reperes = lireReperes(reponse?.texte).slice(0, n);
  return html`<div class="pointage${fige ? ' fige' : ''}" data-pointage data-max="${n}">
    <p class="alerte">${n > 1 ? `${pluriel(n, 'zone')} à pointer : ${pluriel(n, 'repère')} au plus.` : 'Une zone à pointer : un seul repère.'}</p>
    <div class="pointage-cadre" data-cadre>
      ${imageZone(q)}
      <div class="pointage-reperes" data-reperes>${reperesHtml(reperes, fige)}</div>
    </div>
    <input type="hidden" data-qroc value="${ecrireReperes(reperes)}" ${fige ? 'disabled' : ''}>
    ${fige
      ? ''
      : html`<div class="pointage-pied">
          <p class="aide" data-consigne>${consigne(n)}</p>
          <button type="button" class="btn lien" data-effacer-reperes ${reperes.length ? '' : 'hidden'}>Effacer mes repères</button>
        </div>`}
  </div>`;
}

// Position du pointeur en % de l'image.
function position(e, cadre) {
  const img = cadre.querySelector('img') || cadre;
  const r = img.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const x = ((e.clientX - r.left) / r.width) * 100;
  const y = ((e.clientY - r.top) / r.height) * 100;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

// À appeler une fois dans monter() : gère tous les [data-pointage] de root.
export function activerPointage(root, message = () => {}, autorise = () => true) {
  root.addEventListener('click', (e) => {
    const bloc = e.target.closest('[data-pointage]');
    if (!bloc || bloc.classList.contains('fige') || !autorise()) return;
    const champ = bloc.querySelector('input[data-qroc]');
    if (!champ || champ.disabled) return;
    const n = Number(bloc.dataset.max) || 1;
    let reperes = lireReperes(champ.value);
    const effacer = e.target.closest('[data-effacer-reperes]');
    const repere = e.target.closest('[data-repere]');
    if (effacer) reperes = [];
    else if (repere) reperes.splice(Number(repere.dataset.repere), 1);
    else if (e.target.closest('[data-cadre]')) {
      const p = position(e, bloc.querySelector('[data-cadre]'));
      if (!p) return;
      if (n === 1) reperes = [p];
      else if (reperes.length >= n) {
        message(`${n} repères au plus : touchez un repère pour le retirer avant d'en placer un autre.`, 'erreur');
        return;
      } else reperes.push(p);
    } else return;
    champ.value = ecrireReperes(reperes);
    bloc.querySelector('[data-reperes]').innerHTML = String(html`${reperesHtml(lireReperes(champ.value), false)}`);
    const bouton = bloc.querySelector('[data-effacer-reperes]');
    if (bouton) bouton.hidden = !reperes.length;
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    champ.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

// Lecture seule (questions précédentes du dossier) : l'image et les repères posés.
export function pointageLu(q, reponse) {
  const reperes = lireReperes(reponse?.texte);
  return html`<div class="pointage fige">
    <div class="pointage-cadre">${imageZone(q)}<div class="pointage-reperes">${reperesHtml(reperes, true)}</div></div>
    ${reperes.length ? '' : html`<p class="aide">Aucun repère posé.</p>`}
  </div>`;
}

// Correction : zones attendues (vert), repères de l'étudiant (vert dans une
// zone, rouge hors zone).
export function zoneCorrigee(q, c, reponse, avecCopie) {
  const zones = (c?.zones || []).map(zoneValide).filter(Boolean);
  const reperes = avecCopie ? lireReperes(reponse?.texte) : [];
  const touche = zonesTouchees(reperes, zones);
  const n = nbZonesAttendues(q, c);
  const nbTouchees = touche.filter((k) => k >= 0).length;
  return html`<div class="zone-corr">
    <div class="pointage-cadre">
      ${imageZone(q)}
      <svg class="zones-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${brut(
        zones.map((z, i) => svgZone(z, touche.includes(i) ? 'zone touchee' : 'zone')).join('')
      )}</svg>
      <div class="pointage-reperes">${zones.length > 1
        ? zones.map((z, i) => {
            const [x, y] = centreZone(z);
            return html`<span class="num-zone" style="left:${x}%;top:${y}%">${i + 1}</span>`;
          })
        : ''}${reperes.map(
        ([x, y], i) => html`<span class="repere ${touche[i] >= 0 ? 'ok' : 'ko'}" style="left:${x}%;top:${y}%" role="img"
          aria-label="Votre repère ${i + 1} : ${touche[i] >= 0 ? 'dans une zone attendue' : 'hors des zones attendues'}">${touche[i] >= 0 ? '✓' : '✕'}</span>`
      )}</div>
    </div>
    <ul class="legende-zones">
      <li><span class="puce-zone zone"></span>${zones.length > 1 ? `Zones attendues (${zones.length}${n < zones.length ? `, ${n} à trouver` : ''})` : 'Zone attendue'}</li>
      ${avecCopie
        ? html`<li><span class="puce-zone ok"></span>Votre repère dans une zone</li><li><span class="puce-zone ko"></span>Votre repère hors zone</li>`
        : ''}
    </ul>
    ${avecCopie
      ? html`<p class="aide">${reperes.length
          ? `${pluriel(nbTouchees, 'zone')} touchée${nbTouchees > 1 ? 's' : ''} sur ${n} attendue${n > 1 ? 's' : ''}${reperes.length > n ? ` · trop de repères (${reperes.length} pour ${n})` : ''}.`
          : 'Aucun repère posé.'}</p>`
      : ''}
  </div>`;
}

// ---------- Back-office : dessin des zones justes ----------
const FORMES = { rect: 'Rectangle', ellipse: 'Ellipse', poly: 'Polygone' };

export function editeurZones() {
  return html`<div class="editeur-zones pile-petite" data-editeur-zones>
    <div class="outils-zones" role="radiogroup" aria-label="Forme de la zone">
      ${Object.entries(FORMES).map(([k, v], i) => html`<label class="outil-zone"><input type="radio" name="forme-zone" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v}</span></label>`)}
    </div>
    <p class="aide" data-aide-zones></p>
    <div class="pointage-cadre edition" data-cadre-zones></div>
    <div class="actions-zones" data-poly-actions hidden>
      <button type="button" class="btn plein petit" data-fermer-poly>Fermer le polygone</button>
      <button type="button" class="btn lien" data-annuler-poly>Annuler ce polygone</button>
    </div>
    <ol class="liste-zones" data-liste-zones></ol>
  </div>`;
}

const AIDES = {
  rect: 'Rectangle : appuyez sur un coin de la zone juste et glissez jusqu’au coin opposé.',
  ellipse: 'Ellipse : appuyez au centre de la zone juste et glissez vers l’extérieur.',
  poly: 'Polygone : touchez chaque sommet du contour, puis « Fermer le polygone » (ou touchez le premier sommet).',
};

// etat = { image: 'qcm-img:…' | '', zones: [] } ; surChangement() après chaque modification.
export function monterEditeurZones(bloc, etat, surChangement, chargerImages) {
  const cadre = bloc.querySelector('[data-cadre-zones]');
  const liste = bloc.querySelector('[data-liste-zones]');
  const aide = bloc.querySelector('[data-aide-zones]');
  const actionsPoly = bloc.querySelector('[data-poly-actions]');
  let brouillon = null; // forme en cours de dessin
  let depart = null;
  const forme = () => bloc.querySelector('input[name=forme-zone]:checked')?.value || 'rect';

  function dessinerCadre() {
    if (!etat.image) {
      cadre.innerHTML = '<p class="aide vide-zones">Ajoutez d’abord l’image sur laquelle les étudiants pointeront.</p>';
      return;
    }
    cadre.innerHTML = String(html`${imageZone({ image_zone: etat.image })}
      <svg class="zones-svg" viewBox="0 0 100 100" preserveAspectRatio="none" data-svg-zones></svg>
      <div class="pointage-reperes" data-num-zones></div>`);
    chargerImages(cadre);
    dessinerZones();
  }

  function dessinerZones() {
    const svg = cadre.querySelector('[data-svg-zones]');
    if (svg) {
      let contenu = etat.zones.map((z) => svgZone(z, 'zone')).join('');
      if (brouillon?.forme === 'poly') {
        contenu += `<polyline class="zone brouillon" points="${brouillon.points.map((p) => p.join(',')).join(' ')}"/>`;
        contenu += brouillon.points.map(([x, y], i) => `<circle class="sommet${i === 0 ? ' premier' : ''}" cx="${x}" cy="${y}" r="0.9"/>`).join('');
      } else if (brouillon) contenu += svgZone(zoneValide(brouillon) || { forme: 'none' }, 'zone brouillon');
      svg.innerHTML = contenu;
      cadre.querySelector('[data-num-zones]').innerHTML = String(
        html`${etat.zones.map((z, i) => {
          const [x, y] = centreZone(z);
          return html`<span class="num-zone" style="left:${x}%;top:${y}%">${i + 1}</span>`;
        })}`
      );
    }
    liste.innerHTML = String(
      html`${etat.zones.length
        ? etat.zones.map((z, i) => html`<li><span>Zone ${i + 1} · ${FORMES[z.forme].toLowerCase()}</span><button type="button" class="btn lien rouge" data-retirer-zone="${i}">Supprimer</button></li>`)
        : html`<li class="aide">Aucune zone juste dessinée.</li>`}`
    );
    actionsPoly.hidden = brouillon?.forme !== 'poly';
    aide.textContent = AIDES[forme()];
  }

  function ajouter(z) {
    const v = zoneValide({ ...z, id: 'Z' + Date.now().toString(36) + etat.zones.length });
    brouillon = null;
    if (v) {
      etat.zones.push(v);
      surChangement();
    }
    dessinerZones();
  }

  const pos = (e) => {
    const img = cadre.querySelector('img');
    const r = (img || cadre).getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  };

  cadre.addEventListener('pointerdown', (e) => {
    if (!etat.image || e.button > 0) return;
    const p = pos(e);
    if (!p) return;
    e.preventDefault();
    const f = forme();
    if (f === 'poly') {
      if (!brouillon || brouillon.forme !== 'poly') brouillon = { forme: 'poly', points: [] };
      const premier = brouillon.points[0];
      if (premier && brouillon.points.length >= 3 && Math.hypot(premier[0] - p[0], premier[1] - p[1]) < 2.5) return ajouter(brouillon);
      brouillon.points.push(p);
      dessinerZones();
      return;
    }
    depart = p;
    cadre.setPointerCapture?.(e.pointerId);
    brouillon = f === 'rect' ? { forme: 'rect', x: p[0], y: p[1], l: 0, h: 0 } : { forme: 'ellipse', cx: p[0], cy: p[1], rx: 0, ry: 0 };
    dessinerZones();
  });
  cadre.addEventListener('pointermove', (e) => {
    if (!depart || !brouillon) return;
    const p = pos(e);
    if (!p) return;
    if (brouillon.forme === 'rect') Object.assign(brouillon, { l: p[0] - depart[0], h: p[1] - depart[1] });
    else Object.assign(brouillon, { rx: Math.abs(p[0] - depart[0]), ry: Math.abs(p[1] - depart[1]) });
    dessinerZones();
  });
  const finir = () => {
    if (!depart) return;
    depart = null;
    if (brouillon && brouillon.forme !== 'poly') ajouter(brouillon);
  };
  cadre.addEventListener('pointerup', finir);
  cadre.addEventListener('pointercancel', () => {
    depart = null;
    if (brouillon?.forme !== 'poly') brouillon = null;
    dessinerZones();
  });

  bloc.addEventListener('change', (e) => {
    if (e.target.name !== 'forme-zone') return;
    if (brouillon) brouillon = null;
    dessinerZones();
  });
  bloc.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-fermer-poly') && brouillon?.forme === 'poly') {
      if (brouillon.points.length < 3) return (aide.textContent = 'Un polygone a au moins 3 sommets.');
      ajouter(brouillon);
    } else if (b.hasAttribute('data-annuler-poly')) {
      brouillon = null;
      dessinerZones();
    } else if (b.dataset.retirerZone !== undefined) {
      etat.zones.splice(Number(b.dataset.retirerZone), 1);
      surChangement();
      dessinerZones();
    }
  });

  return { redessiner: dessinerCadre };
}
