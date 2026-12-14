// Client de l'API du script Google (doPost de Mobile.gs).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Trousseau iOS / Keystore Android ; sur le web (aperçu de développement), stockage du navigateur.
const stockage = Platform.OS === 'web'
  ? {
    getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
    setItemAsync: async (k: string, v: string) => { globalThis.localStorage?.setItem(k, v); },
    deleteItemAsync: async (k: string) => { globalThis.localStorage?.removeItem(k); },
  }
  : SecureStore;

export type Config = { url: string; jeton: string };

export type Categorie = { nom: string; usage: number };
export type Etat = {
  trimestre: string;
  aMettreDeCote: number;
  echeance: string;
  trimestrePrecedent: string;
  montantPrecedent: number;
  echeancePrecedente: string;
  precedentAPayer: boolean;
  aVerifier: number;
  enAttente: number;
  categories: Categorie[];
  tauxTps: number;
  tauxTvq: number;
  tolerance: number;
  cleConfiguree: boolean;
  categorieVehicule?: string;
  pctVehicule?: number | null;
  urlClasseur: string;
  urlDossier: string;
  urlClassement?: string;
};
export type Recente = { date: string; fournisseur: string; categorie: string; total: number | ''; statut: string };
export type Facture = {
  ligne: number;
  fichierId: string;
  date: string;
  fournisseur: string;
  categorie: string;
  sousTotal: number | '';
  tps: number | '';
  tvq: number | '';
  total: number | '';
  usage: number;
  remarques: string;
};
export type ResultatTraitement = {
  enFile?: boolean;
  message?: string;
  statut?: string;
  depense?: { fournisseur: string; total: number | ''; date: string; categorie: string };
  facture?: Facture;
};
/** Moyenne mensuelle des dépenses habituelles (voir depensesHabituelles_ dans Logique.gs). */
export type Habituelles = {
  moyenne: number; moyenneTout: number; nbMois: number; moisDebut: number; moisFin: number; seuil: number | null;
  totalHabituel: number; totalExclu: number;
  exclues: { date: string; fournisseur: string; categorie: string; montant: number; raison: 'equipement' | 'montant' }[];
};

export type Dashboard = {
  annee: number;
  totaux: { revenus: number; depenses: number; deductible: number; benefice: number; net: number; tpsPercue: number; tvqPercue: number; cti: number; rti: number };
  mois: { entrees: number; sorties: number }[];
  habituelles?: Habituelles | null;
  trimestres: { q: number; percues: number; payees: number; net: number }[];
  categories: { nom: string; total: number; deductible: number; t2125: number | string }[];
  aVerifier: number;
  echeances: string[];
  impots?: Impots;
  impotsProjection?: Impots;
};
export type Impots = {
  revenuNet: number; federal: number; quebec: number; fss: number; rrq: number; rqap: number; impots: number; total: number;
  tauxMarginal: number; tauxMoyen: number; pctAMettreDeCote: number; economieDepense1000: number; economieReer1000: number;
  palier: { seuil: number; ecart: number } | null; acomptesProbables: boolean; anneeParametres?: number;
  versements: { reer: number; acompteFed: number; acompteQc: number; resteFed: number; resteQc: number; reste: number };
};
export type Versement = { ligne: number; date: string; type: string; montant: number; anneeImpot: number; note: string };
export type ListeVersements = { annee: number; liste: Versement[]; totaux: { reer: number; acompteFed: number; acompteQc: number }; types: string[] };
export type Revenu = {
  ligne: number; date: string; client: string; description: string; montant: number;
  taxes: 'TPS+TVQ' | 'TPS seulement' | 'Aucune'; noFacture: string; tps: number; tvq: number; total: number;
};
export type ListeRevenus = { annee: number; liste: Revenu[]; montant: number; tps: number; tvq: number; total: number };
export type Kilometrage = {
  annee: number;
  kmAffaires: number;
  odoDebut: number | '';
  odoFin: number | '';
  kmTotaux: number | '';
  pct: number | null;
  nbTrajets: number;
  trajets: { date: string; destination: string; motif: string; km: number; allerRetour: boolean }[];
  destinations: { destination: string; motif: string; km: number; allerRetour: boolean }[];
};

const CLE = 'factures.config.v1';

export async function lireConfig(): Promise<Config | null> {
  const brut = await stockage.getItemAsync(CLE);
  if (!brut) return null;
  try {
    const c = JSON.parse(brut);
    return c && c.url && c.jeton ? { url: c.url, jeton: c.jeton } : null;
  } catch {
    return null;
  }
}

export async function enregistrerConfig(c: Config) {
  await stockage.setItemAsync(CLE, JSON.stringify(c));
}

export async function oublierConfig() {
  await stockage.deleteItemAsync(CLE);
}

/** Lit le code d'appairage affiché dans le classeur (QR ou texte). */
export function lireCodeAppairage(texte: string): Config {
  let c: { url?: unknown; jeton?: unknown };
  try {
    c = JSON.parse(texte.trim());
  } catch {
    throw new Error('Code non reconnu. Recopiez tout le texte affiché dans le classeur.');
  }
  const url = String(c.url || '');
  const jeton = String(c.jeton || '');
  if (!/^https:\/\/script\.google\.com\/\S+\/exec$/.test(url) || jeton.length < 32) {
    throw new Error('Code incomplet. Générez un nouveau code : Valmo Balance › Appairer l\'app iPhone.');
  }
  return { url, jeton };
}

export class ErreurApi extends Error {
  code: string;
  constructor(message: string, code = 'ERREUR') {
    super(message);
    this.code = code;
  }
}

export async function appeler<T>(config: Config, action: string, ...args: unknown[]): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(config.url, {
      method: 'POST',
      // text/plain : évite la requête préalable et convient au doPost d'Apps Script.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ jeton: config.jeton, action, args }),
    });
  } catch {
    throw new ErreurApi('Pas de connexion Internet.', 'RESEAU');
  }
  const texte = await reponse.text();
  let corps: { ok?: boolean; resultat?: T; erreur?: string; code?: string };
  try {
    corps = JSON.parse(texte);
  } catch {
    throw new ErreurApi(
      'Le script n\'a pas répondu en JSON. Vérifiez que le déploiement « API mobile » est en accès « Anyone ».',
      'DEPLOIEMENT',
    );
  }
  if (!corps.ok) throw new ErreurApi(corps.erreur || 'Erreur inconnue', corps.code || 'ERREUR');
  return corps.resultat as T;
}
