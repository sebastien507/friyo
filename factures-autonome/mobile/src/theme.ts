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
  green: '#439D3B',
  amber: '#E69825',
  red: '#D33A3C',
  alertBg: '#FFE5E1',
  alertBorder: '#FEBAB4',
  alertText: '#760009',
  successBg: '#D9F4D5',
  successBorder: '#99CE92',
  successText: '#033901',
  warnBg: '#FFF3D6',
  warnBorder: '#F2CF85',
  warnText: '#6B4200',
  banner: valmo.craie,
  rowAlert: '#FFF5F3',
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
  green: '#57B04F',
  amber: '#E69825',
  red: '#ED5350',
  alertBg: '#3A1F1C',
  alertBorder: '#5C2E2A',
  alertText: '#FCA5A5',
  successBg: '#1B3320',
  successBorder: '#2E4F35',
  successText: '#86D482',
  warnBg: '#33291A',
  warnBorder: '#5A4423',
  warnText: '#F5C66B',
  banner: '#27282C',
  rowAlert: '#241A19',
};

export type Theme = typeof clair;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? sombre : clair;
}

// Palette des projets de CapScope (src/lib/colors.ts), appliquée aux catégories.
export const COULEURS = ['#2875E8', '#439D3B', '#E69825', '#D33A3C', '#8B5DCE', '#D14F9C', '#1F9E8E', '#E0722C', '#5B63D6', '#7CA82E', '#1B95B0', '#A84FC7'];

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
