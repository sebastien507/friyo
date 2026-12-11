// Revenus : ajout, liste de l'année, modification et suppression. TPS et TVQ calculées.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import type { ListeRevenus, Revenu } from '../api';
import { argent, aujourdhuiIso, dateLongue, nombre, r2, versChamp } from '../format';
import { useTheme } from '../theme';
import { Bouton, Carte, Champ, Etiquette, Point, Segment, T, TitrePage, useApp } from '../ui';

type Taxes = Revenu['taxes'];

export function Revenus() {
  const t = useTheme();
  const { appel, etat, toast, rafraichir, version } = useApp();
  const [date, setDate] = useState(aujourdhuiIso());
  const [client, setClient] = useState('');
  const [description, setDescription] = useState('');
  const [montant, setMontant] = useState('');
  const [noFacture, setNoFacture] = useState('');
  const [taxes, setTaxes] = useState<Taxes>('TPS+TVQ');
  const [envoi, setEnvoi] = useState(false);
  const [edition, setEdition] = useState<Revenu | null>(null);
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [liste, setListe] = useState<ListeRevenus | null>(null);

  const m = nombre(montant);
  const tps = m === null || taxes === 'Aucune' ? 0 : r2(m * (etat?.tauxTps ?? 0.05));
  const tvq = m === null || taxes !== 'TPS+TVQ' ? 0 : r2(m * (etat?.tauxTvq ?? 0.09975));

  const charger = useCallback(() => {
    appel<ListeRevenus>('revenus', annee).then((r) => { if (r.annee === annee) setListe(r); }).catch((e) => toast(e.message));
  }, [appel, annee, toast]);
  useEffect(charger, [charger, version]);

  function vider() {
    setEdition(null);
    setClient(''); setDescription(''); setMontant(''); setNoFacture(''); setTaxes('TPS+TVQ'); setDate(aujourdhuiIso());
  }

  function editer(r: Revenu) {
    setEdition(r);
    setDate(r.date); setClient(r.client); setDescription(r.description); setMontant(versChamp(r.montant));
    setNoFacture(r.noFacture); setTaxes(r.taxes);
  }

  async function enregistrer() {
    setEnvoi(true);
    const donnees = { date, client, description, montant, taxes, noFacture };
    try {
      if (edition) {
        const r = await appel<ListeRevenus>('modifierRevenu', { ...donnees, ligne: edition.ligne, avant: edition });
        setAnnee(r.annee); setListe(r);
        toast('Revenu modifié');
      } else {
        await appel('ajouterRevenu', donnees);
        toast('Revenu enregistré');
        charger();
      }
      vider();
      rafraichir();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  function supprimer() {
    if (!edition) return;
    Alert.alert('Supprimer ce revenu ?', edition.client + ' · ' + argent(edition.montant) + ' · ' + dateLongue(edition.date), [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive', onPress: async () => {
          try {
            const r = await appel<ListeRevenus>('supprimerRevenu', { ligne: edition.ligne, avant: edition });
            setListe(r);
            toast('Revenu supprimé');
            vider();
            rafraichir();
          } catch (e) {
            toast((e as Error).message);
          }
        },
      },
    ]);
  }

  return (
    <View>
      <TitrePage
        titre={edition ? 'Modifier le revenu' : 'Nouveau revenu'}
        sousTitre={edition ? edition.client + ' · ' + dateLongue(edition.date) : 'Une facture émise à un client. TPS et TVQ sont calculées.'}
      />
      <Carte>
        <Champ libelle="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" />
        <Champ libelle="Client" value={client} onChangeText={setClient} />
        <Champ libelle="Description (optionnel)" value={description} onChangeText={setDescription} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Champ libelle="Montant avant taxes" value={montant} onChangeText={setMontant} keyboardType="decimal-pad" placeholder="0,00" style={{ flex: 1 }} />
          <Champ libelle="N° facture" value={noFacture} onChangeText={setNoFacture} style={{ flex: 1 }} />
        </View>
        <Etiquette style={{ marginBottom: 6 }}>Taxes facturées</Etiquette>
        <Segment<Taxes>
          valeur={taxes}
          onChange={setTaxes}
          options={[{ valeur: 'TPS+TVQ', libelle: 'TPS + TVQ' }, { valeur: 'TPS seulement', libelle: 'TPS seul.' }, { valeur: 'Aucune', libelle: 'Aucune' }]}
        />
        <T couleur="textMuted" taille={12} style={{ marginVertical: 12 }}>
          {m === null ? ' ' : 'TPS ' + argent(tps) + ' · TVQ ' + argent(tvq) + ' · Total ' + argent(m + tps + tvq)}
        </T>
        <Bouton titre={edition ? 'Enregistrer les modifications' : 'Enregistrer le revenu'} variante="principal" onPress={enregistrer} chargement={envoi} desactive={!client.trim() || m === null} />
        {edition ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Bouton titre="Annuler" onPress={vider} style={{ flex: 1 }} />
            <Pressable onPress={supprimer} style={{ flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: t.alertBorder, alignItems: 'center', justifyContent: 'center' }}>
              <T poids="semi" style={{ color: t.red }}>Supprimer</T>
            </Pressable>
          </View>
        ) : null}
      </Carte>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: 4 }}>
        <T poids="gras" taille={15} style={{ flex: 1 }}>Revenus {annee}</T>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Bouton titre="←" onPress={() => setAnnee(annee - 1)} style={{ minHeight: 36, paddingHorizontal: 12 }} />
          <Bouton titre="→" onPress={() => setAnnee(annee + 1)} style={{ minHeight: 36, paddingHorizontal: 12 }} />
        </View>
      </View>
      {liste && liste.liste.length ? (
        <T couleur="textFaint" taille={12} style={{ marginBottom: 10 }}>
          {liste.liste.length} revenu(s) · {argent(liste.montant)} avant taxes · TPS {argent(liste.tps)} · TVQ {argent(liste.tvq)}
        </T>
      ) : null}
      {liste === null ? <T couleur="textFaint">Chargement…</T> : !liste.liste.length ? <T couleur="textFaint">Aucun revenu en {annee}.</T> : (
        liste.liste.map((r) => {
          const actif = edition?.ligne === r.ligne;
          return (
            <Pressable key={r.ligne} onPress={() => editer(r)}
              style={{ backgroundColor: actif ? t.accentSoft : t.surface, borderColor: actif ? t.accent : t.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Point couleur={t.green} />
                <T poids="moyen" lignes={1} style={{ flex: 1 }}>{r.client + (r.noFacture ? ' · ' + r.noFacture : '')}</T>
                <T poids="gras" style={{ fontVariant: ['tabular-nums'] }}>{argent(r.montant)}</T>
              </View>
              <T taille={11} couleur="textFaint" style={{ marginTop: 3, marginLeft: 16 }}>
                {dateLongue(r.date) + (r.description ? ' · ' + r.description : '') + ' · ' +
                  (r.taxes === 'Aucune' ? 'sans taxes' : r.taxes === 'TPS seulement' ? 'TPS seulement' : 'total ' + argent(r.total))}
              </T>
            </Pressable>
          );
        })
      )}
    </View>
  );
}
