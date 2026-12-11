// Fiche d'une facture à confirmer ou corriger (catégorie, montants, % usage).
import React, { useMemo, useState } from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Facture } from './api';
import { argent, nombre, r2, versChamp } from './format';
import { police, Theme, useTheme } from './theme';
import { Bouton, Carte, Champ, Etiquette, PastilleVehicule, Point, T, useApp } from './ui';

// Catégories : une seule couleur, l'accent de l'outil (le nom porte l'identité) ;
// gris pour une catégorie inconnue ou sans usage affaires (Personnel).
export function couleurCategorie(categories: { nom: string; usage?: number }[], nom: string, t: Theme): string {
  const c = categories.find((x) => x.nom === nom);
  return c && (c.usage ?? 1) > 0 ? t.accent : t.serieNeutre;
}

type Props = { facture: Facture; photo?: string; onValidee: (restantes: number) => void };

export function Fiche({ facture, photo, onValidee }: Props) {
  const t = useTheme();
  const { etat, appel, toast } = useApp();
  const categories = etat?.categories ?? [];
  const tolerance = etat?.tolerance ?? 0.05;
  const tauxTps = etat?.tauxTps ?? 0.05;
  const tauxTvq = etat?.tauxTvq ?? 0.09975;

  const [date, setDate] = useState(facture.date);
  const [fournisseur, setFournisseur] = useState(facture.fournisseur);
  const [categorie, setCategorie] = useState(facture.categorie);
  const [usage, setUsage] = useState(String(Math.round((facture.usage ?? 1) * 100)));
  const [sousTotal, setSousTotal] = useState(versChamp(facture.sousTotal));
  const [tps, setTps] = useState(versChamp(facture.tps));
  const [tvq, setTvq] = useState(versChamp(facture.tvq));
  const [total, setTotal] = useState(versChamp(facture.total));
  const [choix, setChoix] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const ecart = useMemo(
    () => r2((nombre(sousTotal) || 0) + (nombre(tps) || 0) + (nombre(tvq) || 0) - (nombre(total) || 0)),
    [sousTotal, tps, tvq, total],
  );
  const ecartOk = Math.abs(ecart) <= tolerance;
  const vehicule = categorie === etat?.categorieVehicule && typeof etat?.pctVehicule === 'number';

  function taxesDepuisSousTotal() {
    const st = nombre(sousTotal) || 0;
    const a = r2(st * tauxTps), b = r2(st * tauxTvq);
    setTps(versChamp(a)); setTvq(versChamp(b)); setTotal(versChamp(st + a + b));
  }
  function taxesIncluses() {
    const tot = nombre(total) || 0;
    const st = r2(tot / (1 + tauxTps + tauxTvq));
    const a = r2(st * tauxTps);
    setSousTotal(versChamp(st)); setTps(versChamp(a)); setTvq(versChamp(r2(tot - st - a)));
  }
  function choisirCategorie(nom: string) {
    setCategorie(nom);
    const c = categories.find((x) => x.nom === nom);
    if (c) setUsage(String(Math.round(c.usage * 100)));
    setChoix(false);
  }

  async function valider() {
    setEnvoi(true);
    try {
      const r = await appel<{ restantes: number }>('valider', {
        ligne: facture.ligne, fichierId: facture.fichierId, date, fournisseur, categorie,
        sousTotal: nombre(sousTotal), tps: nombre(tps), tvq: nombre(tvq), total: nombre(total),
        usage: nombre(usage) === null ? 1 : (nombre(usage) as number) / 100,
      });
      toast('Facture validée');
      onValidee(r.restantes);
    } catch (e) {
      toast((e as Error).message);
      setEnvoi(false);
    }
  }

  return (
    <Carte>
      {photo ? (
        <Image source={{ uri: photo }} resizeMode="contain" style={{ width: '100%', height: 180, borderRadius: 10, backgroundColor: t.surfaceAlt, marginBottom: 12 }} />
      ) : facture.fichierId ? (
        <Pressable onPress={() => Linking.openURL('https://drive.google.com/file/d/' + encodeURIComponent(facture.fichierId) + '/view')} style={{ marginBottom: 12 }}>
          <T poids="semi" couleur="accent">Voir la facture dans Drive ›</T>
        </Pressable>
      ) : null}

      {facture.remarques ? (
        <View style={{ backgroundColor: t.rowAlert, borderColor: t.alertBorder, borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 14 }}>
          <T taille={12} style={{ color: t.alertText }}>{facture.remarques}</T>
        </View>
      ) : null}

      <View style={{ gap: 6, marginBottom: 12 }}>
        <Etiquette>Catégorie</Etiquette>
        <Pressable
          onPress={() => setChoix(true)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: t.accentSoftBorder, backgroundColor: t.accentSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12 }}
        >
          <Point couleur={couleurCategorie(categories, categorie, t)} />
          <T poids="semi" style={{ flex: 1 }}>{categorie || 'Choisir…'}</T>
          <T couleur="accent" poids="semi">Changer</T>
        </Pressable>
      </View>

      <Champ libelle="Fournisseur" value={fournisseur} onChangeText={setFournisseur} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Champ libelle="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} style={{ flex: 1 }} autoCorrect={false} keyboardType="numbers-and-punctuation" />
        <Champ libelle="% usage affaires" value={usage} onChangeText={setUsage} style={{ flex: 1 }} keyboardType="number-pad" />
      </View>
      {vehicule ? (
        <T taille={11} style={{ color: t.accentOnSoft, backgroundColor: t.accentSoft, borderRadius: 8, padding: 8, marginTop: -4, marginBottom: 12, overflow: 'hidden' }}>
          <PastilleVehicule taille={14} /> Le registre kilométrique ({Math.round((etat?.pctVehicule as number) * 100)} % cette année) remplace ce % dans les calculs.
        </T>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Champ libelle="Sous-total" value={sousTotal} onChangeText={setSousTotal} style={{ flex: 1 }} keyboardType="decimal-pad" />
        <Champ libelle="Total" value={total} onChangeText={setTotal} style={{ flex: 1 }} keyboardType="decimal-pad" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Champ libelle="TPS" value={tps} onChangeText={setTps} style={{ flex: 1 }} keyboardType="decimal-pad" />
        <Champ libelle="TVQ" value={tvq} onChangeText={setTvq} style={{ flex: 1 }} keyboardType="decimal-pad" />
      </View>

      <T poids="semi" taille={12} style={{ color: ecartOk ? t.green : t.red, marginBottom: 10 }}>
        {ecartOk ? '✓ Sous-total + taxes = total' : '✗ Écart de ' + argent(ecart) + ' entre sous-total + taxes et total'}
      </T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
        <Bouton titre="Taxes depuis sous-total" onPress={taxesDepuisSousTotal} style={{ flex: 1 }} />
        <Bouton titre="Taxes incluses" onPress={taxesIncluses} style={{ flex: 1 }} />
      </View>
      <Bouton titre="✓ Valider" variante="principal" onPress={valider} chargement={envoi} />

      <ChoixCategorie visible={choix} categories={categories} actuelle={categorie} onChoisir={choisirCategorie} onFermer={() => setChoix(false)} />
    </Carte>
  );
}

function ChoixCategorie({ visible, categories, actuelle, onChoisir, onFermer }: {
  visible: boolean; categories: { nom: string; usage: number }[]; actuelle: string; onChoisir: (nom: string) => void; onFermer: () => void;
}) {
  const t = useTheme();
  const bas = useSafeAreaInsets().bottom;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onFermer}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: t.borderSoft }}>
          <T poids="extra" taille={18}>Catégorie</T>
          <Pressable onPress={onFermer} hitSlop={12}><T poids="semi" couleur="accent">Fermer</T></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: bas + 16 }}>
          {categories.map((c) => {
            const actif = c.nom === actuelle;
            return (
              <Pressable
                key={c.nom}
                onPress={() => onChoisir(c.nom)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 10, marginBottom: 6, backgroundColor: actif ? t.accentSoft : t.surface, borderWidth: 1, borderColor: actif ? t.accentSoftBorder : t.border }}
              >
                <Point couleur={couleurCategorie(categories, c.nom, t)} />
                <Text style={{ flex: 1, fontFamily: actif ? police.gras : police.moyen, fontSize: 15, color: actif ? t.accentOnSoft : t.text }}>{c.nom}</Text>
                {c.usage < 1 ? <T taille={12} couleur="textMuted">{Math.round(c.usage * 100)} %</T> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}
