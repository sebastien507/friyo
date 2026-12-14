// Dashboard : tuiles, entrées vs sorties par mois, taxes par trimestre, catégories, résumé à copier.
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, Share, View } from 'react-native';
import type { Dashboard as Donnees, Habituelles, ListeVersements } from '../api';
import { couleurCategorie } from '../Fiche';
import { argent, MOIS_COURTS, aujourdhuiIso, dateLongue, nombre } from '../format';
import { useTheme } from '../theme';
import { Bandeau, Barre, Bouton, Carte, Champ, Etiquette, LigneListe, Point, Puce, Segment, T, TitrePage, Tuile, Tuiles, useApp } from '../ui';

export function Dashboard() {
  const { appel, etat, version } = useApp();
  const t = useTheme();
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    let actif = true;
    setD(null);
    setErreur('');
    appel<Donnees>('dashboard', annee).then((r) => actif && setD(r)).catch((e) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [annee, appel, version]);

  const nav = (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <Bouton titre="←" onPress={() => setAnnee(annee - 1)} style={{ minHeight: 36, paddingHorizontal: 12 }} />
      <Bouton titre="→" onPress={() => setAnnee(annee + 1)} style={{ minHeight: 36, paddingHorizontal: 12 }} />
    </View>
  );

  return (
    <View>
      <TitrePage titre="Dashboard" sousTitre={'Année ' + annee} droite={nav} />
      {erreur ? <Bandeau type="err" icone="!" titre={erreur} /> : null}
      {!d ? (!erreur ? <T couleur="textFaint">Chargement…</T> : null) : (
        <>
          <Tuiles>
            <Tuile etiquette="Revenus" valeur={argent(d.totaux.revenus)} />
            <Tuile etiquette="Dépenses" valeur={argent(d.totaux.depenses)} />
            <Tuile etiquette="Déductible" valeur={argent(d.totaux.deductible)} />
            <Tuile etiquette="Bénéfice estimé" valeur={argent(d.totaux.benefice)} />
          </Tuiles>
          {d.aVerifier
            ? <Bandeau type="att" icone="!" titre={d.aVerifier + ' facture(s) à vérifier'} texte="Les totaux les incluent déjà." />
            : <Bandeau type="ok" icone="✓" titre="Toutes les factures sont vérifiées" />}

          <Carte>
            <T poids="gras" taille={13} style={{ marginBottom: 12 }}>Entrées vs sorties par mois</T>
            <Graphique mois={d.mois} />
          </Carte>

          <CarteHabituelles hb={d.habituelles ?? null} annee={d.annee} />

          {d.impots ? <CarteImpots d={d} /> : null}

          <Carte>
            <T poids="gras" taille={13} style={{ marginBottom: 2 }}>TPS + TVQ à remettre par trimestre</T>
            <T couleur="textFaint" taille={11} style={{ marginBottom: 6 }}>Chaque montant ne compte que son trimestre (non cumulatif). Total de l'année : {argent(d.totaux.net)}.</T>
            {d.trimestres.map((q, i) => {
              const ech = d.echeances[i];
              const vide = !q.percues && !q.payees;
              return (
                <LigneListe key={q.q} premier={i === 0}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T poids="gras">T{q.q}</T>
                    {vide ? null : ech < aujourdhuiIso() ? <Puce type="neutre" texte="Échéance passée" /> : <Puce type="att" texte={'Avant le ' + ech} />}
                    <T poids="gras" style={{ marginLeft: 'auto', fontVariant: ['tabular-nums'] }}>{argent(q.net)}</T>
                  </View>
                  <T taille={11} couleur="textFaint" style={{ marginTop: 3 }}>Perçues {argent(q.percues)} · CTI/RTI {argent(q.payees)}</T>
                </LigneListe>
              );
            })}
          </Carte>

          <Carte>
            <Etiquette style={{ marginBottom: 8 }}>Par catégorie</Etiquette>
            {!d.categories.length ? <T couleur="textFaint">Aucune dépense cette année.</T> : d.categories.map((c, i) => {
              const couleur = couleurCategorie(etat?.categories ?? [], c.nom, t);
              return (
                <LigneListe key={c.nom} premier={i === 0}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <Point couleur={couleur} />
                    <T poids="gras" style={{ flex: 1 }} lignes={1}>{c.nom}</T>
                    <T poids="gras" style={{ fontVariant: ['tabular-nums'] }}>{argent(c.total)}</T>
                  </View>
                  <Barre pct={c.total > 0 ? (c.deductible / c.total) * 100 : 0} couleur={couleur} />
                  <T taille={11} couleur="textFaint" style={{ marginTop: 4 }}>Déductible {argent(c.deductible)}{c.t2125 ? ' · ligne ' + c.t2125 : ''}</T>
                </LigneListe>
              );
            })}
          </Carte>

          <Carte>
            <T poids="gras" taille={13} style={{ marginBottom: 8 }}>À déclarer (T2125 / TP-80-V)</T>
            <Bouton titre="Partager le résumé" onPress={() => Share.share({ message: resume(d) })} />
          </Carte>
        </>
      )}
    </View>
  );
}

const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

// Moyenne mensuelle des dépenses habituelles (grosses dépenses inhabituelles mises de côté).
function CarteHabituelles({ hb, annee }: { hb: Habituelles | null; annee: number }) {
  const titre = <T poids="gras" taille={13} style={{ marginBottom: 2 }}>Dépenses habituelles par mois</T>;
  if (!hb) return <Carte>{titre}<T taille={12} couleur="textFaint">Pas encore de dépenses pour {annee}.</T></Carte>;
  const periode = hb.nbMois === 1
    ? NOMS_MOIS[hb.moisDebut] + ' ' + annee
    : 'de ' + NOMS_MOIS[hb.moisDebut] + ' à ' + NOMS_MOIS[hb.moisFin] + ' ' + annee + ' (' + hb.nbMois + ' mois)';
  const MAX = 5;
  return (
    <Carte>
      {titre}
      <T taille={12} couleur="textFaint" style={{ marginBottom: 10 }}>Moyenne avant taxes, {periode}.</T>
      <T poids="chiffres" taille={26}>{argent(hb.moyenne)}<T taille={13} couleur="textMuted"> / mois</T></T>
      <T taille={12} couleur="textMuted" style={{ marginTop: 4 }}>
        {hb.exclues.length ? 'Tout compris : ' + argent(hb.moyenneTout) + ' / mois' : 'Aucune grosse dépense inhabituelle dans la période.'}
      </T>
      {hb.exclues.length ? <Etiquette style={{ marginTop: 16, marginBottom: 4 }}>Mises de côté · {argent(hb.totalExclu)}</Etiquette> : null}
      {hb.exclues.slice(0, MAX).map((x, i) => (
        <LigneListe key={i} premier={i === 0}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T poids="semi" style={{ flex: 1 }} lignes={1}>{x.fournisseur || x.categorie || 'Sans fournisseur'}</T>
            <T poids="chiffres">{argent(x.montant)}</T>
          </View>
          <T taille={11} couleur="textFaint" style={{ marginTop: 2 }}>
            {dateLongue(x.date)} · {x.raison === 'equipement' ? 'équipement amorti' : 'plus de ' + argent(hb.seuil)}
          </T>
        </LigneListe>
      ))}
      {hb.exclues.length > MAX ? <T taille={11} couleur="textFaint">+ {hb.exclues.length - MAX} autre(s)</T> : null}
      <T taille={11} couleur="textFaint" style={{ marginTop: 12 }}>
        {hb.seuil === null
          ? 'L\'équipement amorti est mis de côté. Les autres grosses dépenses le seront dès que vous aurez au moins 8 dépenses dans la période.'
          : 'Mises de côté : l\'équipement amorti et toute dépense de plus de ' + argent(hb.seuil) + ', bien au-dessus de vos achats courants.'}
      </T>
    </Carte>
  );
}

const pctTexte = (x: number) => (Math.round(x * 1000) / 10).toLocaleString('fr-CA') + ' %';

function CarteImpots({ d }: { d: Donnees }) {
  const e = d.impots!;
  const p = d.impotsProjection;
  const ligne = (libelle: string, montant: number, premier?: boolean) => (
    <LigneListe premier={premier}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <T style={{ flex: 1 }}>{libelle}</T>
        <T poids="gras" style={{ fontVariant: ['tabular-nums'] }}>{argent(montant)}</T>
      </View>
    </LigneListe>
  );
  return (
    <Carte>
      <T poids="gras" taille={13}>Impôt estimé {d.annee}</T>
      <T couleur="textFaint" taille={11} style={{ marginTop: 2, marginBottom: 10 }}>
        Travailleur autonome au Québec, règles {e.anneeParametres ?? d.annee}. Profit net à ce jour : {argent(e.revenuNet)}.
      </T>
      <Tuiles>
        <Tuile etiquette="Total à ce jour" valeur={argent(e.total)} />
        <Tuile etiquette="À mettre de côté" valeur={pctTexte(e.pctAMettreDeCote)} />
        {p ? <Tuile etiquette={'Projection fin ' + d.annee} valeur={argent(p.total)} /> : null}
        <Tuile etiquette="Taux marginal" valeur={pctTexte(e.tauxMarginal)} />
        <Tuile etiquette="Acomptes versés" valeur={argent(e.versements.acompteFed + e.versements.acompteQc)} />
        <Tuile etiquette={e.versements.reste < 0 ? 'Remboursement' : 'Reste à payer'} valeur={argent(Math.abs(e.versements.reste))} />
      </Tuiles>
      {ligne('Impôt fédéral (après abattement)', e.federal, true)}
      {ligne('Impôt du Québec', e.quebec)}
      {ligne('RRQ (employé + employeur)', e.rrq)}
      {ligne('RQAP', e.rqap)}
      <Etiquette style={{ marginTop: 12, marginBottom: 6 }}>Pour réduire vos impôts</Etiquette>
      <T taille={13} style={{ marginBottom: 6, lineHeight: 19 }}>
        1 000 $ de dépense d'affaires de plus ≈ {argent(e.economieDepense1000)} en moins, mais vous coûte quand même {argent(1000 - e.economieDepense1000)}.
      </T>
      <T taille={13} style={{ marginBottom: 6, lineHeight: 19 }}>
        1 000 $ en REER ≈ {argent(e.economieReer1000)} d'impôt en moins, et l'argent reste à vous.
      </T>
      {e.palier ? (
        <T taille={13} style={{ marginBottom: 6, lineHeight: 19 }}>
          Environ {argent(e.palier.ecart)} de déductions vous feraient passer sous le palier de {argent(e.palier.seuil)}.
        </T>
      ) : null}
      {e.acomptesProbables ? <T taille={13} style={{ marginBottom: 6, lineHeight: 19 }}>Des acomptes provisionnels trimestriels seront probablement exigés l'an prochain.</T> : null}
      <Versements annee={d.annee} />
      <T couleur="textFaint" taille={11} style={{ marginTop: 8 }}>
        Estimation : sans autres revenus, DPA ni crédits autres que le montant de base ; droit REER non vérifié. Validez avec votre comptable.
      </T>
    </Carte>
  );
}

const TYPES = ['Acompte fédéral (ARC)', 'Acompte Québec (Revenu Québec)', 'Cotisation REER'] as const;
type TypeVersement = typeof TYPES[number];

function Versements({ annee }: { annee: number }) {
  const { appel, toast, rafraichir } = useApp();
  const [liste, setListe] = useState<ListeVersements | null>(null);
  const [type, setType] = useState<TypeVersement>(TYPES[0]);
  const [date, setDate] = useState(aujourdhuiIso());
  const [montant, setMontant] = useState('');
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => { appel<ListeVersements>('versements', annee).then(setListe).catch(() => setListe(null)); }, [annee, appel]);

  async function ajouter() {
    setEnvoi(true);
    try {
      setListe(await appel<ListeVersements>('ajouterVersement', { date, type, montant, anneeImpot: annee, note: '' }));
      setMontant('');
      toast('Versement enregistré');
      rafraichir();
    } catch (e) { toast((e as Error).message); } finally { setEnvoi(false); }
  }

  function supprimer(v: ListeVersements['liste'][number]) {
    Alert.alert('Supprimer ce versement ?', v.type + ' · ' + argent(v.montant), [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: async () => {
        try { setListe(await appel<ListeVersements>('supprimerVersement', { ligne: v.ligne, avant: v })); toast('Versement supprimé'); rafraichir(); }
        catch (e) { toast((e as Error).message); }
      } },
    ]);
  }

  return (
    <View style={{ marginTop: 14 }}>
      <Etiquette style={{ marginBottom: 4 }}>Versements d'impôt et REER {annee}</Etiquette>
      <T couleur="textFaint" taille={11} style={{ marginBottom: 8 }}>Acomptes versés pour {annee} et REER à déduire pour {annee} (incluant les 60 premiers jours de {annee + 1}). Touchez un versement pour le supprimer.</T>
      {liste?.liste.map((v, i) => (
        <Pressable key={v.ligne} onPress={() => supprimer(v)}>
          <LigneListe premier={i === 0}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Point couleur={v.type === 'Cotisation REER' ? '#8B5DCE' : '#2875E8'} />
              <T style={{ flex: 1 }} lignes={1}>{v.type}</T>
              <T poids="gras">{argent(v.montant)}</T>
            </View>
            <T taille={11} couleur="textFaint" style={{ marginTop: 2, marginLeft: 16 }}>{dateLongue(v.date)}</T>
          </LigneListe>
        </Pressable>
      ))}
      <View style={{ marginTop: 10 }}>
        <Segment<TypeVersement> valeur={type} onChange={setType}
          options={[{ valeur: TYPES[0], libelle: 'ARC' }, { valeur: TYPES[1], libelle: 'Revenu Québec' }, { valeur: TYPES[2], libelle: 'REER' }]} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
        <Champ libelle="Date" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" style={{ flex: 1 }} />
        <Champ libelle="Montant" value={montant} onChangeText={setMontant} keyboardType="decimal-pad" placeholder="0,00" style={{ flex: 1 }} />
      </View>
      <Bouton titre={'Ajouter pour ' + annee} onPress={ajouter} chargement={envoi} desactive={!nombre(montant)} />
    </View>
  );
}

function Graphique({ mois }: { mois: Donnees['mois'] }) {
  const t = useTheme();
  const max = Math.max(1, ...mois.map((m) => Math.max(m.entrees, m.sorties)));
  const H = 140;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: H, gap: 4, borderBottomWidth: 1, borderBottomColor: t.textFaint }}>
        {mois.map((m, i) => (
          <View key={i} style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 1 }}>
            <View style={{ width: '44%', height: (m.entrees / max) * H, backgroundColor: t.accent, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
            <View style={{ width: '44%', height: (m.sorties / max) * H, backgroundColor: t.serieSorties, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
        {MOIS_COURTS.map((m, i) => <T key={i} taille={10} couleur="textMuted" style={{ flex: 1, textAlign: 'center' }}>{m}</T>)}
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: t.accent }} /><T taille={11} couleur="textMuted">Entrées</T></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: t.serieSorties }} /><T taille={11} couleur="textMuted">Sorties</T></View>
        <T taille={11} couleur="textFaint" style={{ marginLeft: 'auto' }}>max {argent(max)}</T>
      </View>
    </View>
  );
}

function resume(d: Donnees): string {
  const parLigne: Record<string, { montant: number; noms: string[] }> = {};
  d.categories.forEach((c) => {
    if (!(c.deductible > 0)) return;
    const cle = String(c.t2125 || 'Autre');
    parLigne[cle] = parLigne[cle] || { montant: 0, noms: [] };
    parLigne[cle].montant += c.deductible;
    parLigne[cle].noms.push(c.nom);
  });
  const lignes = ['Année ' + d.annee, 'Revenus bruts (avant taxes) : ' + argent(d.totaux.revenus)];
  Object.keys(parLigne).sort().forEach((k) => lignes.push('Ligne ' + k + ' – ' + parLigne[k].noms.join(', ') + ' : ' + argent(parLigne[k].montant)));
  lignes.push('Total des dépenses déductibles : ' + argent(d.totaux.deductible));
  lignes.push('Revenu net estimé : ' + argent(d.totaux.benefice));
  return lignes.join('\n');
}
