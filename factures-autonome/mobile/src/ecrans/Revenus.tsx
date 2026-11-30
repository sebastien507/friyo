// Revenus : facture émise à un client ; TPS et TVQ calculées.
import React, { useState } from 'react';
import { View } from 'react-native';
import { argent, aujourdhuiIso, nombre, r2 } from '../format';
import { Bouton, Carte, Champ, Etiquette, Segment, T, TitrePage, useApp } from '../ui';

type Taxes = 'TPS+TVQ' | 'TPS seulement' | 'Aucune';

export function Revenus() {
  const { appel, etat, toast, rafraichir } = useApp();
  const [date, setDate] = useState(aujourdhuiIso());
  const [client, setClient] = useState('');
  const [description, setDescription] = useState('');
  const [montant, setMontant] = useState('');
  const [noFacture, setNoFacture] = useState('');
  const [taxes, setTaxes] = useState<Taxes>('TPS+TVQ');
  const [envoi, setEnvoi] = useState(false);

  const m = nombre(montant);
  const tps = m === null || taxes === 'Aucune' ? 0 : r2(m * (etat?.tauxTps ?? 0.05));
  const tvq = m === null || taxes !== 'TPS+TVQ' ? 0 : r2(m * (etat?.tauxTvq ?? 0.09975));

  async function enregistrer() {
    setEnvoi(true);
    try {
      await appel('ajouterRevenu', { date, client, description, montant, taxes, noFacture });
      toast('Revenu enregistré');
      setClient(''); setDescription(''); setMontant(''); setNoFacture(''); setTaxes('TPS+TVQ'); setDate(aujourdhuiIso());
      rafraichir();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <View>
      <TitrePage titre="Nouveau revenu" sousTitre="Une facture émise à un client. TPS et TVQ sont calculées." />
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
        <Bouton titre="Enregistrer le revenu" variante="principal" onPress={enregistrer} chargement={envoi} desactive={!client.trim() || m === null} />
      </Carte>
    </View>
  );
}
