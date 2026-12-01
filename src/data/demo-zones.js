// Questions à zone à pointer de démonstration : radiographie thoracique
// schématique (dessin, pas une vraie radio) avec un pneumothorax droit.
const RADIO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320" width="800" height="640">
<defs>
<radialGradient id="p" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#4a4a4a"/><stop offset="1" stop-color="#262626"/></radialGradient>
<linearGradient id="c" x1="0" x2="1"><stop offset="0" stop-color="#cfcfcf"/><stop offset="1" stop-color="#9d9d9d"/></linearGradient>
</defs>
<rect width="400" height="320" fill="#0c0c0c"/>
<path d="M40 320 C30 200 50 90 110 40 L150 20 L250 20 L290 40 C350 90 370 200 360 320 Z" fill="#5a5a5a"/>
<path d="M150 20 Q200 5 250 20 L245 40 Q200 30 155 40 Z" fill="#9a9a9a"/>
<path d="M70 300 C60 210 75 120 120 70 Q160 55 185 70 L185 300 Z" fill="#141414"/>
<path d="M122 300 C112 230 118 150 140 100 Q165 80 185 90 L185 300 Z" fill="url(#p)"/>
<path d="M126 290 C118 230 122 160 142 108" stroke="#d8d8d8" stroke-width="2" fill="none"/>
<path d="M330 300 C340 210 325 120 280 70 Q240 55 215 70 L215 300 Z" fill="url(#p)"/>
<g stroke="#7a7a7a" stroke-width="1.4" fill="none" opacity=".8">
<path d="M180 130 L160 150 M180 160 L150 185 M182 200 L150 230 M180 240 L155 265"/>
<path d="M220 130 L250 145 L275 140 M220 165 L265 185 L295 180 M222 205 L270 225 L305 222 M222 245 L265 262 L300 262"/>
</g>
<g stroke="#b5b5b5" stroke-width="5" fill="none" opacity=".55">
<path d="M190 75 Q120 60 80 110"/><path d="M190 105 Q115 90 70 150"/><path d="M190 140 Q110 125 64 190"/><path d="M190 178 Q110 165 62 230"/><path d="M190 215 Q115 205 66 268"/>
<path d="M210 75 Q280 60 320 110"/><path d="M210 105 Q285 90 330 150"/><path d="M210 140 Q290 125 336 190"/><path d="M210 178 Q290 165 338 230"/><path d="M210 215 Q285 205 334 268"/>
</g>
<rect x="190" y="20" width="20" height="290" rx="6" fill="#bdbdbd" opacity=".85"/>
<path d="M195 20 L195 95 M205 20 L205 95" stroke="#111" stroke-width="3"/>
<path d="M188 120 C230 110 262 140 268 185 C276 240 250 280 205 282 C180 283 172 250 176 210 C178 170 170 130 188 120 Z" fill="url(#c)"/>
<circle cx="226" cy="104" r="16" fill="#c9c9c9"/>
<path d="M40 300 Q120 280 185 300 M215 300 Q290 280 360 300" stroke="#c8c8c8" stroke-width="6" fill="none"/>
<text x="20" y="28" fill="#e6e6e6" font-family="Arial" font-size="16" font-weight="bold">D</text>
</svg>`;

export const IMAGE_RADIO = 'demo/radio-thorax.svg';
export const IMAGES_DEMO = { [IMAGE_RADIO]: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(RADIO) };

export const ZONES_DEMO = [
  {
    titre: 'Zones à pointer · Pneumologie',
    matiere: 'Pneumologie',
    contexte: '',
    questions: [
      {
        qti_id: 'DEMO_QZONE_1',
        type: 'QZONE',
        nb_reponses: 1,
        coefficient: 1,
        image_zone: 'qcm-img:' + IMAGE_RADIO,
        enonce: '<p>Homme de 22 ans, grand et mince, douleur thoracique droite brutale et dyspnée depuis ce matin. Voici sa radiographie thoracique de face.</p><p>Q1 : Pointez la zone de l’anomalie qui explique ses symptômes.</p>',
        propositions: [],
        correction: {
          bonnes: [],
          reponses_qroc: [],
          zones: [{ id: 'Z1', forme: 'poly', points: [[17.5, 93], [15, 65], [18.8, 37.5], [27.5, 21.9], [35, 25], [35.5, 31.3], [30.5, 46.9], [30, 71.9], [30.5, 93]] }],
          explications: {},
          commentaire: '<p>Hyperclarté de l’hémithorax droit, sans trame vasculaire, en dehors de la ligne pleurale (bord du poumon rétracté) : pneumothorax droit.</p>',
        },
      },
      {
        qti_id: 'DEMO_QZONE_2',
        type: 'QZONE',
        nb_reponses: 2,
        coefficient: 1,
        image_zone: 'qcm-img:' + IMAGE_RADIO,
        enonce: '<p>Q2 : Sur la même radiographie, placez deux repères : le bouton aortique et la pointe du cœur.</p>',
        propositions: [],
        correction: {
          bonnes: [],
          reponses_qroc: [],
          zones: [
            { id: 'Z1', forme: 'ellipse', cx: 56.5, cy: 32.5, rx: 6, ry: 7 },
            { id: 'Z2', forme: 'ellipse', cx: 65, cy: 77, rx: 7, ry: 8 },
          ],
          explications: {},
          commentaire: '<p>Le bouton aortique est la saillie arrondie en haut du bord gauche du médiastin ; la pointe du cœur est en bas et en dehors, au-dessus de la coupole gauche.</p>',
        },
      },
    ],
  },
];
