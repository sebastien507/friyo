// Factures – app iPhone (Expo). Coquille : en-tête, onglets du bas, rafraîchissement, toasts.
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, Geist_800ExtraBold, useFonts } from '@expo-google-fonts/geist';
import { GeistMono_500Medium, GeistMono_700Bold, GeistMono_800ExtraBold } from '@expo-google-fonts/geist-mono';
import { Outfit_300Light, Outfit_800ExtraBold } from '@expo-google-fonts/outfit';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Animated, KeyboardAvoidingView, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, Config, ErreurApi, Etat, lireConfig, oublierConfig } from './src/api';
import { Appairage } from './src/ecrans/Appairage';
import { Dashboard } from './src/ecrans/Dashboard';
import { Entree } from './src/ecrans/Entree';
import { Kilometrage } from './src/ecrans/Kilometrage';
import { Revenus } from './src/ecrans/Revenus';
import { Verifier } from './src/ecrans/Verifier';
import { police, useTheme } from './src/theme';
import { Bandeau, Contexte, ContexteApp, IconeNav, Logo, MotOutil, T } from './src/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

type Onglet = 'entree' | 'dashboard' | 'verifier' | 'revenus' | 'km';
const ONGLETS: { id: Onglet; icone: string | 'svg:revenus' | 'svg:km'; libelle: string }[] = [
  { id: 'entree', icone: '📷', libelle: 'Entrée' },
  { id: 'dashboard', icone: '📊', libelle: 'Dashboard' },
  { id: 'verifier', icone: '✅', libelle: 'À vérifier' },
  { id: 'revenus', icone: 'svg:revenus', libelle: 'Revenus' },
  { id: 'km', icone: 'svg:km', libelle: 'Km' },
];

export default function App() {
  const [polices] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, Geist_800ExtraBold, GeistMono_500Medium, GeistMono_700Bold, GeistMono_800ExtraBold, Outfit_300Light, Outfit_800ExtraBold });
  const [config, setConfig] = useState<Config | null | undefined>(undefined);

  useEffect(() => { lireConfig().then(setConfig).catch(() => setConfig(null)); }, []);
  useEffect(() => { if (polices && config !== undefined) SplashScreen.hideAsync().catch(() => {}); }, [polices, config]);

  if (!polices || config === undefined) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {config ? <Coquille config={config} onDeconnecte={() => setConfig(null)} /> : <Appairage onAppaire={setConfig} />}
    </SafeAreaProvider>
  );
}

function Coquille({ config, onDeconnecte }: { config: Config; onDeconnecte: () => void }) {
  const t = useTheme();
  const marges = useSafeAreaInsets();
  const [onglet, setOnglet] = useState<Onglet>('entree');
  const [etat, setEtat] = useState<Etat | null>(null);
  const [erreur, setErreur] = useState('');
  const [version, setVersion] = useState(0);
  const [rafraichit, setRafraichit] = useState(false);
  const [message, setMessage] = useState('');
  const opacite = useRef(new Animated.Value(0)).current;
  const defilement = useRef<ScrollView>(null);

  const toast = useCallback((m: string) => {
    setMessage(m);
    opacite.setValue(0);
    Animated.sequence([
      Animated.timing(opacite, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(opacite, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  }, [opacite]);

  const appel = useCallback(async <R,>(action: string, ...args: unknown[]): Promise<R> => {
    try {
      return await appeler<R>(config, action, ...args);
    } catch (e) {
      if (e instanceof ErreurApi && e.code === 'NON_AUTORISE') {
        await oublierConfig();
        Alert.alert('Appairage expiré', 'Cet iPhone n\'est plus autorisé. Appairez-le de nouveau depuis le classeur.');
        onDeconnecte();
      }
      throw e;
    }
  }, [config, onDeconnecte]);

  const chargerEtat = useCallback(() => {
    appel<Etat>('etat').then((e) => { setEtat(e); setErreur(''); }).catch((e) => setErreur(e.message)).finally(() => setRafraichit(false));
  }, [appel]);
  useEffect(chargerEtat, [chargerEtat, version]);

  const rafraichir = useCallback(() => setVersion((v) => v + 1), []);
  const contexte: Contexte = useMemo(() => ({ config, etat, appel, rafraichir, version, toast }), [config, etat, appel, rafraichir, version, toast]);

  function menu() {
    const options = ['Ouvrir le classeur', 'Déconnecter cet iPhone', 'Annuler'];
    const choisir = async (i: number) => {
      if (i === 0 && etat?.urlClasseur) Linking.openURL(etat.urlClasseur);
      if (i === 1) {
        await oublierConfig();
        onDeconnecte();
      }
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options, destructiveButtonIndex: 1, cancelButtonIndex: 2 }, choisir);
    } else {
      Alert.alert('Factures', undefined, [
        { text: options[0], onPress: () => choisir(0) }, { text: options[1], style: 'destructive', onPress: () => choisir(1) }, { text: options[2], style: 'cancel' },
      ]);
    }
  }

  function changerOnglet(o: Onglet) {
    setOnglet(o);
    defilement.current?.scrollTo({ y: 0, animated: false });
  }

  return (
    <ContexteApp.Provider value={contexte}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <View style={{ paddingTop: marges.top + 6, paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.bg }}>
          <Logo taille={26} />
          <MotOutil hauteur={26} style={{ flex: 1 }} />
          <Pressable onPress={menu} hitSlop={10} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: t.textMuted, fontSize: 18, lineHeight: 20 }}>⋯</Text>
          </Pressable>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView
            ref={defilement}
            contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={<RefreshControl refreshing={rafraichit} onRefresh={() => { setRafraichit(true); rafraichir(); }} tintColor={t.accent} />}
          >
            {erreur ? <Bandeau type="err" icone="!" titre={erreur} texte="Tirez vers le bas pour réessayer." /> : null}
            {etat && !etat.cleConfiguree ? <Bandeau type="err" icone="!" titre="Clé API Claude non configurée" texte="Dans le classeur : Factures › Définir la clé API Claude." /> : null}
            {onglet === 'entree' && <Entree />}
            {onglet === 'dashboard' && <Dashboard />}
            {onglet === 'verifier' && <Verifier />}
            {onglet === 'revenus' && <Revenus />}
            {onglet === 'km' && <Kilometrage />}
          </ScrollView>
        </KeyboardAvoidingView>

        <View style={{ flexDirection: 'row', backgroundColor: t.navBar, borderTopWidth: 1, borderTopColor: t.borderSoft, paddingHorizontal: 6, paddingTop: 6, paddingBottom: marges.bottom + 4 }}>
          {ONGLETS.map((o) => {
            const actif = o.id === onglet;
            const badge = o.id === 'verifier' ? etat?.aVerifier || 0 : 0;
            return (
              <Pressable key={o.id} onPress={() => changerOnglet(o.id)} accessibilityRole="tab" accessibilityState={{ selected: actif }}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 10, backgroundColor: actif ? t.accentSoft : 'transparent' }}>
                {o.icone.startsWith('svg:')
                  ? <IconeNav nom={o.icone.slice(4) as 'revenus' | 'km'} couleur={actif ? t.accent : t.textMuted} />
                  : <Text style={{ fontSize: 19 }}>{o.icone}</Text>}
                <Text style={{ fontFamily: actif ? police.gras : police.semi, fontSize: 11, color: actif ? t.accent : t.textMuted, marginTop: 2 }}>{o.libelle}</Text>
                {badge ? (
                  <View style={{ position: 'absolute', top: 1, left: '56%', backgroundColor: t.badgeBg, borderColor: t.navBar, borderWidth: 2, borderRadius: 999, paddingHorizontal: 5, minWidth: 18, alignItems: 'center' }}>
                    <Text style={{ color: t.badgeFg, fontFamily: police.badge, fontSize: 11, lineHeight: 16 }}>{badge > 99 ? '99+' : badge}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: marges.bottom + 76, alignItems: 'center', opacity: opacite }}>
          <View style={{ backgroundColor: t.text, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 }}>
            <Text style={{ color: t.bg, fontFamily: police.semi, fontSize: 13 }}>{message}</Text>
          </View>
        </Animated.View>
      </View>
    </ContexteApp.Provider>
  );
}
