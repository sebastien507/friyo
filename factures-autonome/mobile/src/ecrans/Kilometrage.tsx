// Registre kilométrique : trajets d'affaires, odomètre et % d'usage affaires du véhicule.
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { Kilometrage as Donnees } from '../api';
import { aujourdhuiIso, dateLongue, km, nombre, pct } from '../format';
import { useTheme } from '../theme';
import { Bandeau, Bouton, Carte, Champ, Etiquette, PastilleVehicule, Point, Segment, T, TitrePage, Tuile, Tuiles, useApp } from '../ui';

export function Kilometrage() {
  const t = useTheme();
  const { appel, etat, toast, rafraichir, version } = useApp();
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [k, setK] = useState<Donnees | null>(null);
  const [date, setDate] = useState(aujourdhuiIso());
  const [destination, setDestination] = useState('');
  const [motif, setMotif] = useState('');
  const [distance, setDistance] = useState('');
  const [allerRetour, setAllerRetour] = useState<'oui' | 'non'>('oui');
  const [odoDebut, setOdoDebut] = useState('');
  const [odoFin, setOdoFin] = useState('');
  const [envoi, setEnvoi] = useState(false);

  function afficher(r: Donnees) {
    setK(r);
    setOdoDebut(r.odoDebut === '' ? '' : String(r.odoDebut));
    setOdoFin(r.odoFin === '' ? '' : String(r.odoFin));
  }

  useEffect(() => {
    let actif = true;
    appel<Donnees>('kilometrage', annee).then((r) => actif && afficher(r)).catch((e) => actif && toast(e.message));
    return () => { actif = false; };
  }, [annee, appel, version]); // eslint-disable-line react-hooks/exhaustive-deps

  function reprendre(d: Donnees['destinations'][number]) {
    setDestination(d.destination);
    setMotif(d.motif);
    setDistance(String(d.km).replace('.', ','));
    setAllerRetour(d.allerRetour ? 'oui' : 'non');
  }

  async function enregistrerTrajet() {
    setEnvoi(true);
    try {
      const r = await appel<Donnees>('ajouterTrajet', { date, destination, motif, km: distance, allerRetour: allerRetour === 'oui' });
      toast('Trajet enregistré');
      setDestination(''); setMotif(''); setDistance(''); setAllerRetour('oui'); setDate(aujourdhuiIso());
      setAnnee(r.annee);
      afficher(r);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  async function enregistrerOdometre() {
    try {
      const r = await appel<Donnees>('odometre', { annee, debut: odoDebut, fin: odoFin });
      toast('Odomètre enregistré');
      afficher(r);
      rafraichir();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  const n = nombre(distance);
  const ok = typeof k?.pct === 'number';
  const nav = (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <Bouton titre="←" onPress={() => setAnnee(annee - 1)} style={{ minHeight: 36, paddingHorizontal: 12 }} />
      <Bouton titre="→" onPress={() => setAnnee(annee + 1)} style={{ minHeight: 36, paddingHorizontal: 12 }} />
    </View>
  );

  return (
    <View>
      <TitrePage titre="Kilométrage" sousTitre={'Déplacements d\'affaires ' + annee + ' (registre ARC / Revenu Québec)'} droite={nav} />

      <Carte>
        <T poids="gras" taille={13} style={{ marginBottom: 10 }}>Nouveau trajet</T>
        {k?.destinations.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6 }}>
            {k.destinations.slice(0, 10).map((d) => (
              <Pressable key={d.destination} onPress={() => reprendre(d)} style={{ backgroundColor: t.accentSoft, borderColor: t.accentSoftBorder, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
                <T taille={12} poids="semi" style={{ color: t.accentOnSoft }}>{d.destination}</T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <Champ libelle="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" />
        <Champ libelle="Destination" value={destination} onChangeText={setDestination} placeholder="Ex. Taktik, Laval" />
        <Champ libelle="Motif (client, projet)" value={motif} onChangeText={setMotif} placeholder="Ex. Rencontre de suivi" />
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Champ libelle="Km (aller)" value={distance} onChangeText={setDistance} keyboardType="decimal-pad" placeholder="0" style={{ flex: 1 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Etiquette>Trajet</Etiquette>
            <Segment valeur={allerRetour} onChange={setAllerRetour} options={[{ valeur: 'oui', libelle: 'Aller-retour' }, { valeur: 'non', libelle: 'Simple' }]} />
          </View>
        </View>
        <T couleur="textMuted" taille={12} style={{ marginBottom: 12 }}>{n ? 'Compté : ' + km(allerRetour === 'oui' ? n * 2 : n) : ' '}</T>
        <Bouton titre="Enregistrer le trajet" variante="principal" onPress={enregistrerTrajet} chargement={envoi} desactive={!destination.trim() || !n} />
      </Carte>

      {k ? (
        <>
          <Bandeau
            type={ok ? 'ok' : 'att'}
            icone={<PastilleVehicule />}
            titre={ok ? pct(k.pct as number) + ' d\'usage affaires en ' + k.annee : 'Usage affaires ' + k.annee + ' : odomètre à compléter'}
            texte={ok ? 'Appliqué aux dépenses « ' + (etat?.categorieVehicule || 'Véhicule') + ' » de ' + k.annee + '.' : 'Saisissez l\'odomètre plus bas.'}
          />
          <Tuiles>
            <Tuile etiquette="Km affaires" valeur={km(k.kmAffaires)} />
            <Tuile etiquette="Km totaux" valeur={km(k.kmTotaux)} />
            <Tuile etiquette="Trajets" valeur={String(k.nbTrajets)} />
            <Tuile etiquette="Usage affaires" valeur={ok ? pct(k.pct as number) : '—'} />
          </Tuiles>

          <Carte>
            <T poids="gras" taille={13} style={{ marginBottom: 10 }}>Odomètre {annee}</T>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Champ libelle="Début d'année" value={odoDebut} onChangeText={setOdoDebut} keyboardType="number-pad" style={{ flex: 1 }} />
              <Champ libelle="Fin ou actuel" value={odoFin} onChangeText={setOdoFin} keyboardType="number-pad" style={{ flex: 1 }} />
            </View>
            <Bouton titre="Enregistrer l'odomètre" onPress={enregistrerOdometre} />
          </Carte>

          <T poids="gras" taille={15} style={{ marginVertical: 8 }}>Trajets récents</T>
          {!k.trajets.length ? <T couleur="textFaint">Aucun trajet en {k.annee}.</T> : k.trajets.map((tr, i) => (
            <View key={i} style={{ backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Point couleur={t.amber} />
                <T poids="moyen" lignes={1} style={{ flex: 1 }}>{tr.destination}</T>
                <T poids="gras">{km(tr.km)}</T>
              </View>
              <T taille={11} couleur="textFaint" style={{ marginTop: 3, marginLeft: 16 }}>
                {dateLongue(tr.date) + (tr.motif ? ' · ' + tr.motif : '') + (tr.allerRetour ? ' · aller-retour' : '')}
              </T>
            </View>
          ))}
        </>
      ) : <T couleur="textFaint">Chargement…</T>}
    </View>
  );
}
