// Écran Entrée : photo / fichier → envoi au script → lecture par Claude → fiche à confirmer.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import type { Facture, Recente, ResultatTraitement } from '../api';
import { couleurCategorie, Fiche } from '../Fiche';
import { argent, dateLongue } from '../format';
import { police, useTheme } from '../theme';
import { Bandeau, Bouton, Carte, IconeNav, Point, Puce, T, TitrePage, useApp } from '../ui';

type Envoi = { id: number; nom: string; etat: 'prep' | 'envoi' | 'lecture' | 'ok' | 'confirmer' | 'file' | 'erreur'; detail?: string };
type AConfirmer = { cle: number; facture: Facture; photo?: string };
type Source = { uri: string; nom: string; type: string; largeur?: number };

const COTE_MAX = 2000;

async function preparer(s: Source): Promise<{ nom: string; type: string; donnees: string }> {
  if (s.type === 'application/pdf') {
    return { nom: s.nom, type: s.type, donnees: await new File(s.uri).base64() };
  }
  // Photo : JPEG d'au plus 2000 px, assez net pour la lecture et rapide à envoyer.
  const ctx = ImageManipulator.manipulate(s.uri);
  if (!s.largeur || s.largeur > COTE_MAX) ctx.resize({ width: COTE_MAX });
  const image = await ctx.renderAsync();
  const res = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  return { nom: s.nom.replace(/\.[^.]+$/, '') + '.jpg', type: 'image/jpeg', donnees: res.base64 || '' };
}

export function Entree() {
  const t = useTheme();
  const { etat, appel, rafraichir, version } = useApp();
  const [envois, setEnvois] = useState<Envoi[]>([]);
  const [aConfirmer, setAConfirmer] = useState<AConfirmer[]>([]);
  const [recentes, setRecentes] = useState<Recente[] | null>(null);

  const chargerRecentes = useCallback(() => {
    appel<Recente[]>('recentes').then(setRecentes).catch(() => setRecentes([]));
  }, [appel]);
  useEffect(chargerRecentes, [chargerRecentes, version]);

  const maj = (id: number, e: Partial<Envoi>) => setEnvois((l) => l.map((x) => (x.id === id ? { ...x, ...e } : x)));

  async function traiter(s: Source) {
    const id = Date.now() + Math.random();
    setEnvois((l): Envoi[] => [{ id, nom: s.nom, etat: 'prep' as const }, ...l].slice(0, 8));
    try {
      const fichier = await preparer(s);
      maj(id, { etat: 'envoi' });
      const { id: fichierId } = await appel<{ id: string }>('televerser', fichier);
      maj(id, { etat: 'lecture' });
      const r = await appel<ResultatTraitement>('traiter', fichierId);
      if (r.enFile) {
        maj(id, { etat: 'file', detail: 'Lue sous 5 min' });
      } else {
        const d = r.depense;
        const resume = [d?.fournisseur, d && d.total !== '' ? argent(d.total) : ''].filter(Boolean).join(' · ');
        maj(id, { etat: r.statut === 'OK' ? 'ok' : 'confirmer', detail: resume });
        if (r.statut !== 'OK' && r.facture) setAConfirmer((l) => [{ cle: id, facture: r.facture as Facture, photo: s.type === 'application/pdf' ? undefined : s.uri }, ...l]);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } catch (e) {
      maj(id, { etat: 'erreur', detail: (e as Error).message });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    chargerRecentes();
    rafraichir();
  }

  async function prendrePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Appareil photo', 'Autorisez l\'appareil photo dans Réglages › Factures.', [
        { text: 'Annuler', style: 'cancel' }, { text: 'Réglages', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return;
    const a = r.assets[0];
    traiter({ uri: a.uri, nom: a.fileName || 'photo.jpg', type: 'image/jpeg', largeur: a.width });
  }

  async function choisirPhotos() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 1 });
    if (r.canceled) return;
    for (const a of r.assets) await traiter({ uri: a.uri, nom: a.fileName || 'photo.jpg', type: 'image/jpeg', largeur: a.width });
  }

  async function choisirPdf() {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: true });
    if (r.canceled) return;
    for (const a of r.assets) {
      const pdf = (a.mimeType || '').includes('pdf') || /\.pdf$/i.test(a.name);
      await traiter({ uri: a.uri, nom: a.name, type: pdf ? 'application/pdf' : 'image/jpeg' });
    }
  }

  const libelle: Record<Envoi['etat'], [string, 'ok' | 'att' | 'err' | 'neutre']> = {
    prep: ['Préparation…', 'neutre'], envoi: ['Envoi…', 'neutre'], lecture: ['Lecture…', 'neutre'],
    ok: ['OK', 'ok'], confirmer: ['À confirmer', 'att'], file: ['En file', 'neutre'], erreur: ['Erreur', 'err'],
  };

  return (
    <View>
      <TitrePage titre="Nouvelle facture" sousTitre="Photographiez une facture : elle est lue, classée et vous la confirmez." />

      {etat ? (
        <Bandeau
          type="ok"
          icone="$"
          titre={'À mettre de côté (' + etat.trimestre + ') : ' + argent(Math.max(0, etat.aMettreDeCote))}
          texte={'TPS + TVQ nettes à ce jour · échéance ' + etat.echeance}
        />
      ) : null}
      {etat && etat.precedentAPayer && etat.montantPrecedent > 0 ? (
        <Bandeau type="att" icone="!" titre={etat.trimestrePrecedent + ' : ' + argent(etat.montantPrecedent) + ' à remettre avant le ' + etat.echeancePrecedente} />
      ) : null}

      <Pressable
        onPress={prendrePhoto}
        accessibilityRole="button"
        style={({ pressed }) => ({
          backgroundColor: t.accent, borderRadius: 16, minHeight: 150, alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 10,
          opacity: pressed ? 0.9 : 1, shadowColor: t.accent, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 },
        })}
      >
        {/* même hauteur que l'ancien 📷 en 40 pt (ligne ≈ 48) */}
        <View style={{ height: 48, justifyContent: 'center' }}><IconeNav nom="camera" couleur={t.onAccent} taille={40} /></View>
        <Text style={{ color: t.onAccent, fontFamily: police.gras, fontSize: 19 }}>Prendre une photo</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <Bouton titre="Photos" onPress={choisirPhotos} style={{ flex: 1 }} />
        <Bouton titre="Fichier / PDF" onPress={choisirPdf} style={{ flex: 1 }} />
      </View>

      {envois.length ? (
        <Carte style={{ paddingVertical: 4 }}>
          {envois.map((e, i) => {
            const [texte, type] = libelle[e.etat];
            const couleur = { ok: t.green, att: t.amber, err: t.red, neutre: t.textFaint }[type];
            return (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: t.borderSoft }}>
                <Point couleur={couleur} />
                <T lignes={2} style={{ flex: 1 }}>{e.detail || e.nom}</T>
                <Puce type={type} texte={texte} />
              </View>
            );
          })}
        </Carte>
      ) : null}

      {aConfirmer.length ? (
        <View style={{ marginTop: 8 }}>
          <T poids="gras" taille={15} style={{ marginBottom: 4 }}>À confirmer</T>
          <T couleur="textMuted" taille={12} style={{ marginBottom: 10 }}>Vérifiez la catégorie et les montants proposés, puis validez.</T>
          {aConfirmer.map((c) => (
            <Fiche key={c.cle} facture={c.facture} photo={c.photo} onValidee={() => { setAConfirmer((l) => l.filter((x) => x.cle !== c.cle)); chargerRecentes(); rafraichir(); }} />
          ))}
        </View>
      ) : null}

      <T poids="gras" taille={15} style={{ marginTop: 8, marginBottom: 10 }}>Dépenses récentes</T>
      {recentes === null ? <T couleur="textFaint">Chargement…</T> : !recentes.length ? <T couleur="textFaint">Aucune dépense pour l'instant.</T> : (
        recentes.map((d, i) => (
          <View key={i} style={{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Point couleur={couleurCategorie(etat?.categories ?? [], d.categorie, t)} />
              <T poids="moyen" lignes={1} style={{ flex: 1 }}>{d.fournisseur || 'Sans fournisseur'}</T>
              <Puce type={d.statut === 'OK' ? 'ok' : 'att'} texte={d.statut === 'OK' ? 'OK' : 'À vérifier'} />
            </View>
            <T taille={11} couleur="textFaint" style={{ marginTop: 3, marginLeft: 16 }}>{dateLongue(d.date) + ' · ' + argent(d.total)}</T>
          </View>
        ))
      )}
    </View>
  );
}
