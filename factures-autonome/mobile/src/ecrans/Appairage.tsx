// Premier lancement : appairage avec le classeur (code QR affiché par « Valmo Balance › Appairer l'app iPhone »).
import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appeler, Config, enregistrerConfig, Etat, lireCodeAppairage } from '../api';
import { useTheme } from '../theme';
import { Bandeau, Bouton, Carte, Champ, Logo, MotOutil, T } from '../ui';

export function Appairage({ onAppaire }: { onAppaire: (c: Config) => void }) {
  const t = useTheme();
  const marges = useSafeAreaInsets();
  const [permission, demanderPermission] = useCameraPermissions();
  const [scan, setScan] = useState(false);
  const [texte, setTexte] = useState('');
  const [erreur, setErreur] = useState('');
  const [verif, setVerif] = useState(false);
  const dejaLu = useRef(false);

  async function essayer(code: string) {
    setErreur('');
    setVerif(true);
    try {
      const config = lireCodeAppairage(code);
      await appeler<Etat>(config, 'etat'); // vérifie l'adresse et le code avant d'enregistrer
      await enregistrerConfig(config);
      onAppaire(config);
    } catch (e) {
      setErreur((e as Error).message);
      dejaLu.current = false;
    } finally {
      setVerif(false);
    }
  }

  async function ouvrirScan() {
    if (!permission?.granted) {
      const p = await demanderPermission();
      if (!p.granted) { setErreur('Autorisez l\'appareil photo, ou collez le code plus bas.'); return; }
    }
    dejaLu.current = false;
    setScan(true);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: marges.top + 32, paddingBottom: marges.bottom + 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 28 }}>
          <Logo taille={34} />
          <MotOutil hauteur={34} />
        </View>
        <T poids="titre" taille={26} style={{ marginBottom: 8 }}>Relier l'app à votre classeur</T>
        <T couleur="textMuted" style={{ marginBottom: 20, lineHeight: 20 }}>
          Sur l'ordinateur, ouvrez votre Google Sheet, puis menu Valmo Balance › Appairer l'app iPhone. Un code QR s'affiche : scannez-le.
        </T>
        {erreur ? <Bandeau type="err" icone="!" titre={erreur} /> : null}
        <Bouton titre="Scanner le code" icone="camera" variante="principal" onPress={ouvrirScan} chargement={verif && scan === false && !texte} />
        <Carte style={{ marginTop: 20 }}>
          <Champ libelle="Ou collez le code texte" value={texte} onChangeText={setTexte} multiline autoCapitalize="none" autoCorrect={false} placeholder='{"v":1,"url":"https://script.google.com/…","jeton":"…"}' />
          <Bouton titre="Valider le code" onPress={() => essayer(texte)} desactive={!texte.trim()} chargement={verif && !!texte} />
        </Carte>
        <T couleur="textFaint" taille={12} style={{ lineHeight: 18 }}>
          Le code reste dans le trousseau sécurisé de l'iPhone. Si vous perdez le téléphone, menu Valmo Balance › Révoquer l'app iPhone.
        </T>
      </ScrollView>

      <Modal visible={scan} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setScan(false)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={(r) => {
              if (dejaLu.current) return;
              dejaLu.current = true;
              setScan(false);
              essayer(r.data);
            }}
          />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: marges.bottom + 20 }}>
            <Pressable onPress={() => setScan(false)} style={{ backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 12, padding: 14, alignItems: 'center' }}>
              <T poids="gras" style={{ color: '#1A2029' }}>Annuler</T>
            </Pressable>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
