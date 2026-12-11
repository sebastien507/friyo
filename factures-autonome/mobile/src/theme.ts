// Jetons Valmo (brand/valmo-tokens.css, Valmo Identity Book p. 24), clair et sombre.
// Papier = fond, Encre = texte, Craie = bandes et panneaux, Sapin (slot 02) = accent de Valmo Balance.
// Teintes intermédiaires = mélanges de ces jetons. Couleurs d'état : non définies par le livre (p. 16) → inchangées.
import { useColorScheme } from 'react-native';

export const valmo = {
  encre: '#15171C', papier: '#F4F1EA', craie: '#E6E1D5', graphite: '#5C5F66', brume: '#A9A79F',
  lac: '#2E55C9', sapin: '#1C6B4F', ambre: '#9E620C', prune: '#694AA3',
  fleuve: '#137080', brique: '#B4432A', mousse: '#5E6D26', cerise: '#AD3760',
};

const clair = {
  bg: valmo.papier,
  surface: '#FAF8F4',
  surfaceAlt: valmo.craie,
  sidebar: '#FAF8F4',
  border: '#DCD7CB',
  borderSoft: valmo.craie,
  text: valmo.encre,
  textMuted: valmo.graphite,
  textFaint: '#8E8D87',
  logo: valmo.encre,
  accent: valmo.sapin,
  accentSoft: '#DAE1D7',
  accentSoftBorder: '#A8C2B4',
  accentOnSoft: '#1A5642',
  onAccent: valmo.papier,
  // Navigation (fiche « Valmo Balance · navigation icons »)
  navBar: valmo.papier,
  badgeBg: valmo.encre,
  badgeFg: valmo.papier,
  // États Valmo Balance (mêmes valeurs que le web) : ok = Sapin, attention = ambre, erreur = brique.
  green: valmo.sapin,
  amber: '#C27A12',
  red: '#A8382A',
  onEtat: valmo.papier,
  serieSorties: '#8E8D87',
  serieNeutre: '#8E8D87',
  alertBg: '#EAD9D1',
  alertBorder: '#D7ABA1',
  alertText: '#702B25',
  successBg: '#D8E0D6',
  successBorder: '#A2BEAF',
  successText: '#194B3C',
  warnBg: '#EEE2CE',
  warnBorder: '#E1C498',
  warnText: '#805416',
  banner: valmo.craie,
  rowAlert: '#F6EEEA',
};

const sombre: typeof clair = {
  bg: valmo.encre,
  surface: '#1E2024',
  surfaceAlt: '#27282C',
  sidebar: valmo.encre,
  border: '#343539',
  borderSoft: '#2B2D31',
  text: valmo.papier,
  textMuted: valmo.brume,
  textFaint: '#7D7C78',
  logo: valmo.papier,
  accent: '#47866E',
  accentSoft: '#172927',
  accentSoftBorder: '#184135',
  accentOnSoft: '#7DA795',
  onAccent: valmo.papier,
  navBar: valmo.encre,
  badgeBg: valmo.papier,
  badgeFg: valmo.encre,
  green: '#47866E',
  amber: '#D6A23F',
  red: '#D45240',
  onEtat: valmo.encre,
  serieSorties: valmo.brume,
  serieNeutre: valmo.brume,
  alertBg: '#342022',
  alertBorder: '#5E2D2A',
  alertText: '#E19284',
  successBg: '#1D2929',
  successBorder: '#28413B',
  successText: '#8CB1A0',
  warnBg: '#342D22',
  warnBorder: '#5E4C29',
  warnText: '#E2C283',
  banner: '#27282C',
  rowAlert: '#241C1F',
};

export type Theme = typeof clair;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? sombre : clair;
}


/** Polices Valmo (p. 17) : Geist pour l'interface, Geist Mono pour les chiffres et étiquettes,
    Outfit pour les titres. iOS n'a pas de graisse synthétique : une famille par graisse. */
export const police = {
  regulier: 'Geist_400Regular',
  moyen: 'Geist_500Medium',
  semi: 'Geist_600SemiBold',
  // Graisses Valmo : Geist 400–600, Geist Mono 400–500, Outfit 300–500.
  gras: 'Geist_600SemiBold',
  extra: 'Geist_600SemiBold',
  titre: 'Outfit_500Medium',
  chiffres: 'GeistMono_500Medium',
  etiquette: 'GeistMono_500Medium',
  badge: 'GeistMono_500Medium',
  /** Mot d'outil du logo (« Balance ») : Outfit Light, comme dans la marque produit Valmo. */
  marque: 'Outfit_300Light',
};
