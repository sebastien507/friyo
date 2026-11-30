// Jetons visuels repris de CapScope (src/index.css), clair et sombre.
import { useColorScheme } from 'react-native';

const clair = {
  bg: '#F3F5F8',
  surface: '#FFFFFF',
  surfaceAlt: '#ECEFF1',
  sidebar: '#FBFCFD',
  border: '#DFE1E4',
  borderSoft: '#E6E8EA',
  text: '#1A2029',
  textMuted: '#626975',
  textFaint: '#9B9FA5',
  logo: '#245BAB',
  accent: '#2875E8',
  accentSoft: '#DFECFF',
  accentSoftBorder: '#9FBFF2',
  accentOnSoft: '#063D8B',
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
  banner: '#EEF2F9',
  rowAlert: '#FFF5F3',
};

const sombre: typeof clair = {
  bg: '#0E1217',
  surface: '#15181E',
  surfaceAlt: '#1C1F25',
  sidebar: '#090B0F',
  border: '#2A2E34',
  borderSoft: '#25292F',
  text: '#EDEEF1',
  textMuted: '#7D8086',
  textFaint: '#6E7278',
  logo: '#70A6F5',
  accent: '#3F8BFF',
  accentSoft: '#1E2A45',
  accentSoftBorder: '#2F4E82',
  accentOnSoft: '#8FB8FF',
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
  banner: '#1A1E27',
  rowAlert: '#241A19',
};

export type Theme = typeof clair;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? sombre : clair;
}

// Palette des projets de CapScope (src/lib/colors.ts), appliquée aux catégories.
export const COULEURS = ['#2875E8', '#439D3B', '#E69825', '#D33A3C', '#8B5DCE', '#D14F9C', '#1F9E8E', '#E0722C', '#5B63D6', '#7CA82E', '#1B95B0', '#A84FC7'];

/** Inter n'a pas de graisse synthétique sur iOS : une famille par graisse. */
export const police = {
  regulier: 'Inter_400Regular',
  moyen: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
  gras: 'Inter_700Bold',
  extra: 'Inter_800ExtraBold',
};
