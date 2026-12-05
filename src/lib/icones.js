// Icônes SVG (trait), reprises de la maquette.
import { brut } from './html.js';

const svg = (chemin, taille = 24, epaisseur = 1.8) =>
  brut(
    `<svg width="${taille}" height="${taille}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${epaisseur}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${chemin}</svg>`
  );

export const icones = {
  accueil: (t) => svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', t),
  planning: (t) => svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', t),
  // Stéthoscope (ECOS).
  ecos: (t) => svg('<path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/>', t),
  entrainement: (t) => svg('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM9 13l2 2 4-4"/>', t),
  epreuve: (t) => svg('<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>', t),
  cartes: (t) => svg('<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>', t),
  progres: (t) => svg('<path d="M5 20V11M12 20V4M19 20v-6"/>', t),
  cloche: (t) => svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', t),
  lieu: (t) => svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', t),
  lecture: (t) => brut(`<svg width="${t || 18}" height="${t || 18}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>`),
  refaire: (t) => svg('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>', t, 2.2),
  retour: (t) => svg('<path d="M15 6l-6 6 6 6"/>', t, 2),
  chevron: (t) => svg('<path d="M9 6l6 6-6 6"/>', t, 2),
  fichier: (t) => svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', t),
  agenda: (t) => svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>', t),
  video: (t) => svg('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3z"/>', t),
  reglages: (t) => svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', t),
  outils: (t) => svg('<path d="M4 6h16M4 12h16M4 18h10"/>', t),
  plus: (t) => svg('<path d="M12 5v14M5 12h14"/>', t, 2),
  coche: (t) => svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', t, 2.2),
  menu: (t) => svg('<path d="M4 6h16M4 12h16M4 18h16"/>', t, 2),
  tracker: (t) => svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l1.5 1.5L12 7M8 14l1.5 1.5L12 13M14.5 8.5H17M14.5 14.5H17"/>', t),
  stage: (t) => svg('<path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v3a4 4 0 0 0 8 0v-2"/><circle cx="18" cy="12" r="2"/>', t),
  calcul: (t) => svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>', t, 2),
  etoile: (t) => svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>', t),
  livre: (t) => svg('<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4M8 7h7M8 11h5"/>', t),
  externe: (t) => svg('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', t, 2),
  fermer: (t) => svg('<path d="M6 6l12 12M18 6L6 18"/>', t, 2),
};
