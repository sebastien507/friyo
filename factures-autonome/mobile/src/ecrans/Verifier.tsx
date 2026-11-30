// À vérifier : factures douteuses ou à confirmer, corrigeables en un geste.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Facture } from '../api';
import { Fiche } from '../Fiche';
import { Bandeau, T, TitrePage, useApp } from '../ui';

export function Verifier() {
  const { appel, rafraichir, version } = useApp();
  const [liste, setListe] = useState<Facture[] | null>(null);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    let actif = true;
    setErreur('');
    appel<Facture[]>('aVerifier').then((l) => actif && setListe(l)).catch((e) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [appel, version]);

  return (
    <View>
      <TitrePage titre="À vérifier" sousTitre="Factures à confirmer, à la lecture incertaine ou aux montants qui ne balancent pas." />
      {erreur ? <Bandeau type="err" icone="!" titre={erreur} /> : null}
      {liste === null ? (!erreur ? <T couleur="textFaint">Chargement…</T> : null)
        : !liste.length ? <Bandeau type="ok" icone="✓" titre="Rien à vérifier" texte="Toutes les factures sont en ordre." />
        : liste.map((f) => (
          <Fiche key={f.ligne + ':' + f.fichierId} facture={f} onValidee={() => { setListe((l) => (l || []).filter((x) => x !== f)); rafraichir(); }} />
        ))}
    </View>
  );
}
