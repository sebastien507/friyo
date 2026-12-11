// Composants visuels (habillage Valmo) : cartes, tuiles, bandeaux, boutons, champs.
import React, { createContext, useContext } from 'react';
import {
  ActivityIndicator, Pressable, StyleProp, Text, TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import type { Config, Etat } from './api';
import { police, Theme, useTheme } from './theme';

// ---------------------------------------------------------------- Contexte de l'app

export type Contexte = {
  config: Config;
  etat: Etat | null;
  appel: <T>(action: string, ...args: unknown[]) => Promise<T>;
  rafraichir: () => void;
  version: number; // change à chaque rafraîchissement : les écrans rechargent leurs données
  toast: (message: string) => void;
};
export const ContexteApp = createContext<Contexte | null>(null);
export function useApp(): Contexte {
  const c = useContext(ContexteApp);
  if (!c) throw new Error('ContexteApp manquant');
  return c;
}

// ---------------------------------------------------------------- Texte

type TexteProps = { style?: StyleProp<TextStyle>; poids?: keyof typeof police; couleur?: keyof Theme; taille?: number; children: React.ReactNode; lignes?: number };
export function T({ style, poids = 'regulier', couleur = 'text', taille = 14, children, lignes }: TexteProps) {
  const t = useTheme();
  return (
    <Text numberOfLines={lignes} style={[{ fontFamily: police[poids], color: t[couleur] as string, fontSize: taille }, style]}>
      {children}
    </Text>
  );
}

export function Etiquette({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <T poids="etiquette" couleur="textMuted" taille={11} style={[{ textTransform: 'uppercase', letterSpacing: 0.5 }, style]}>
      {children}
    </T>
  );
}

export function TitrePage({ titre, sousTitre, droite }: { titre: string; sousTitre?: string; droite?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
      <View style={{ flex: 1 }}>
        <T poids="titre" taille={24}>{titre}</T>
        {sousTitre ? <T couleur="textMuted" taille={13} style={{ marginTop: 2 }}>{sousTitre}</T> : null}
      </View>
      {droite}
    </View>
  );
}

// ---------------------------------------------------------------- Logo

/** Mot-symbole Valmo (brand/valmo-wordmark.svg). `taille` = hauteur ; la largeur suit les proportions du dessin. */
export function Logo({ taille = 26 }: { taille?: number }) {
  const t = useTheme();
  return (
    <Svg width={(taille * 305) / 93} height={taille} viewBox="-5.5 12.5 305 93" accessibilityLabel="Valmo">
      <G fill="none" stroke={t.logo} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M0 50L20 100L44 18" />
        <Path d="M102 75A25 25 0 1 1 52 75A25 25 0 1 1 102 75Z" />
        <Path d="M102 50V100" />
        <Path d="M128 18V100" />
        <Path d="M154 50V100M154 67A17 17 0 0 1 188 67V100M188 67A17 17 0 0 1 222 67V100" />
        <Path d="M294 75A25 25 0 1 1 244 75A25 25 0 1 1 294 75Z" />
      </G>
    </Svg>
  );
}

/** Mot d'outil de la marque produit (« Valmo Balance ») : Outfit Light à 1,10 × la hauteur du mot-symbole. */
export function MotOutil({ hauteur, style }: { hauteur: number; style?: StyleProp<TextStyle> }) {
  return <T style={[{ fontFamily: police.marque, fontSize: hauteur * 1.1, lineHeight: hauteur, transform: [{ translateY: hauteur * 0.165 }] }, style]}>Balance</T>;
}

/** Icônes de navigation Valmo (brand/valmo-nav-*.svg) : 24 × 24, plume 1,75, couleur du libellé. */
export function IconeNav({ nom, couleur, taille = 24 }: { nom: 'revenus' | 'km'; couleur: string; taille?: number }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke={couleur} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      {nom === 'revenus' ? (
        <>
          <Path d="M3.5 16.5 L9 11 L13 15 L20.5 7.5" />
          <Path d="M15 7.5 H20.5 V13" />
        </>
      ) : (
        <>
          <Path d="M5 15.5 H3.5 V11 L7 6.5 H14.5 L18 10.5 H19.5 A1.5 1.5 0 0 1 21 12 V15.5 H19" />
          <Path d="M9 15.5 H15" />
          <Circle cx={7} cy={15.5} r={2} />
          <Circle cx={17} cy={15.5} r={2} />
        </>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------- Conteneurs

export function Carte({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 12, padding: 16, marginBottom: 12 }, style]}>
      {children}
    </View>
  );
}

export function Tuile({ etiquette, valeur }: { etiquette: string; valeur: string }) {
  const t = useTheme();
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: t.banner, borderColor: t.border, borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 }}>
      <Etiquette>{etiquette}</Etiquette>
      <T poids="chiffres" taille={18} style={{ marginTop: 2, fontVariant: ['tabular-nums'] }}>{valeur}</T>
    </View>
  );
}

export function Tuiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{children}</View>;
}

export function Bandeau({ type, icone, titre, texte, style }: { type: 'ok' | 'att' | 'err'; icone: string; titre: string; texte?: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const c = {
    ok: { bg: t.successBg, bord: t.successBorder, txt: t.successText, rond: t.green },
    att: { bg: t.warnBg, bord: t.warnBorder, txt: t.warnText, rond: t.amber },
    err: { bg: t.alertBg, bord: t.alertBorder, txt: t.alertText, rond: t.red },
  }[type];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.bg, borderColor: c.bord, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 }, style]}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.rond, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontFamily: police.extra, fontSize: 14 }}>{icone}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.txt, fontFamily: police.gras, fontSize: 13 }}>{titre}</Text>
        {texte ? <Text style={{ color: c.txt, fontFamily: police.regulier, fontSize: 12, marginTop: 2 }}>{texte}</Text> : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Boutons

type BoutonProps = { titre: string; onPress: () => void; variante?: 'principal' | 'secondaire' | 'discret'; desactive?: boolean; chargement?: boolean; style?: StyleProp<ViewStyle> };
export function Bouton({ titre, onPress, variante = 'secondaire', desactive, chargement, style }: BoutonProps) {
  const t = useTheme();
  const principal = variante === 'principal';
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive || chargement}
      accessibilityRole="button"
      style={({ pressed }) => [{
        minHeight: 46, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8,
        backgroundColor: principal ? t.accent : t.surface,
        borderWidth: principal ? 0 : 1, borderColor: t.border,
        opacity: desactive ? 0.5 : pressed ? 0.85 : 1,
      }, style]}
    >
      {chargement ? <ActivityIndicator color={principal ? t.onAccent : t.accent} /> : null}
      <Text style={{ color: principal ? t.onAccent : variante === 'discret' ? t.textMuted : t.text, fontFamily: principal ? police.gras : police.semi, fontSize: principal ? 16 : 14, textAlign: 'center' }}>
        {titre}
      </Text>
    </Pressable>
  );
}

export function Segment<V extends string>({ options, valeur, onChange }: { options: { valeur: V; libelle: string }[]; valeur: V; onChange: (v: V) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.surfaceAlt, borderRadius: 10, padding: 3, alignSelf: 'flex-start' }}>
      {options.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <Pressable key={o.valeur} onPress={() => onChange(o.valeur)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: actif ? t.accent : 'transparent' }}>
            <Text style={{ fontFamily: police.semi, fontSize: 13, color: actif ? t.onAccent : t.textMuted }}>{o.libelle}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- Champs

export function Champ({ libelle, style, ...props }: TextInputProps & { libelle: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ gap: 6, marginBottom: 12 }, style]}>
      <Etiquette>{libelle}</Etiquette>
      <TextInput
        placeholderTextColor={t.textFaint}
        {...props}
        style={{ fontFamily: police.regulier, fontSize: 16, color: t.text, backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11 }}
      />
    </View>
  );
}

export function Puce({ type, texte }: { type: 'ok' | 'att' | 'err' | 'neutre'; texte: string }) {
  const t = useTheme();
  const c = {
    ok: [t.successBg, t.successText], att: [t.warnBg, t.warnText], err: [t.alertBg, t.alertText], neutre: [t.surfaceAlt, t.textMuted],
  }[type];
  return (
    <View style={{ backgroundColor: c[0], borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
      <Text style={{ color: c[1], fontFamily: police.gras, fontSize: 11 }}>{texte}</Text>
    </View>
  );
}

export function Point({ couleur }: { couleur: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: couleur }} />;
}

export function Barre({ pct: p, couleur }: { pct: number; couleur: string }) {
  const t = useTheme();
  return (
    <View style={{ height: 6, borderRadius: 999, backgroundColor: t.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ height: 6, width: `${Math.max(0, Math.min(100, p))}%`, backgroundColor: couleur, borderRadius: 999 }} />
    </View>
  );
}

export function LigneListe({ children, premier }: { children: React.ReactNode; premier?: boolean }) {
  const t = useTheme();
  return <View style={{ paddingVertical: 10, borderTopWidth: premier ? 0 : 1, borderTopColor: t.borderSoft }}>{children}</View>;
}

export function Vide({ texte }: { texte: string }) {
  return <T couleur="textFaint" style={{ textAlign: 'center', paddingVertical: 32 }}>{texte}</T>;
}
