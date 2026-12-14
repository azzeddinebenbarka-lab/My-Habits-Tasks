import AsyncStorage from '@react-native-async-storage/async-storage';
import { translations, type Language } from '../i18n/translations';

const CUSTOM_KEY = '@custom_weekly_challenges';
const LEGACY_COMPLETED_KEY = '@weekly_challenges_completed';
const COMPLETED_KEY = '@weekly_challenges_completed_by_year';
const WEEK = 7 * 24 * 60 * 60 * 1000;

export interface CustomChallenge {
  weekNumber: number;
  ar: string;
  text: string;
  category: string;
}

export const getChallengeWeek = (date: Date) => {
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / WEEK) + 1;
  return { year, week };
};

export const getChallengeWeekCount = (year: number) => getChallengeWeek(new Date(year, 11, 28)).week;

export const resolveChallenge = (weekNumber: number, language: Language, custom: readonly CustomChallenge[]) => {
  const chosen = custom.find(challenge => challenge.weekNumber === weekNumber);
  if (chosen) return chosen;
  if (weekNumber < 1 || weekNumber > 53) return null;
  if (weekNumber === 53) {
    const ar = 'اختيار عادة لمواصلة العام القادم';
    return {
      weekNumber,
      ar,
      text: language === 'ar' ? ar : language === 'fr' ? 'Choisir une habitude à poursuivre l’an prochain' : 'Choose a habit to keep next year',
      category: language === 'ar' ? 'مراجعة السنة' : language === 'fr' ? 'Bilan de l’année' : 'Year in review',
    };
  }
  const key = weekNumber as keyof typeof translations.fr.weeklyChallenges.challenges;
  const french = translations.fr.weeklyChallenges.challenges[key];
  const english = translations.en.weeklyChallenges.challenges[key];
  if (language === 'ar') {
    return { weekNumber, ar: french.ar, text: french.ar, category: french.category.split(' | ')[0] };
  }
  return { weekNumber, ar: french.ar, text: language === 'fr' ? french.fr : english.en,
    category: language === 'fr' ? french.category : english.category };
};

export const loadCustomChallenges = async (): Promise<CustomChallenge[]> => {
  const raw = await AsyncStorage.getItem(CUSTOM_KEY);
  return raw ? JSON.parse(raw) : [];
};

export const saveCustomChallenges = (challenges: CustomChallenge[]) =>
  AsyncStorage.setItem(CUSTOM_KEY, JSON.stringify(challenges));

let progressQueue = Promise.resolve<unknown>(undefined);

const readProgress = async (year: number): Promise<Record<string, number[]>> => {
  const raw = await AsyncStorage.getItem(COMPLETED_KEY);
  if (raw) return JSON.parse(raw);

  const legacy = await AsyncStorage.getItem(LEGACY_COMPLETED_KEY);
  if (!legacy) return {};
  const weeks: unknown = JSON.parse(legacy);
  const maxWeek = getChallengeWeekCount(year);
  const progress = { [year]: Array.isArray(weeks)
    ? [...new Set<number>(weeks.filter(week => Number.isInteger(week) && week >= 1 && week <= maxWeek))]
    : [] };
  await AsyncStorage.setItem(COMPLETED_KEY, JSON.stringify(progress));
  return progress;
};

export const loadCompletedChallenges = async (year: number): Promise<number[]> => {
  const operation = progressQueue.then(async () => (await readProgress(year))[year] ?? []);
  progressQueue = operation.catch(() => undefined);
  return operation;
};

export const toggleCompletedChallenge = async (year: number, week: number): Promise<number[]> => {
  const operation = progressQueue.then(async () => {
    const progress = await readProgress(year);
    const completed = new Set(progress[year] ?? []);
    if (completed.has(week)) completed.delete(week);
    else if (Number.isInteger(week) && week >= 1 && week <= getChallengeWeekCount(year)) completed.add(week);
    progress[year] = [...completed];
    await AsyncStorage.setItem(COMPLETED_KEY, JSON.stringify(progress));
    return progress[year];
  });
  progressQueue = operation.catch(() => undefined);
  return operation;
};
