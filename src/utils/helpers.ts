import { getHabitLogs } from '../database';

// Calculer le streak actuel d'une habitude
export const calculateCurrentStreak = (habitId: string): number => {
  const logs = getHabitLogs(habitId);
  if (logs.length === 0) return 0;

  let streak = 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Trier les logs par date décroissante
  const sortedLogs = logs
    .filter(log => log.status === 'done')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (sortedLogs.length === 0) return 0;

  // Vérifier si l'utilisateur a validé aujourd'hui ou hier
  const lastLogDate = new Date(sortedLogs[0].date);
  lastLogDate.setHours(0, 0, 0, 0);

  const daysDiff = Math.floor((today.getTime() - lastLogDate.getTime()) / (1000 * 60 * 60 * 24));

  // Si le dernier log est plus vieux que hier, le streak est cassé
  if (daysDiff > 1) return 0;

  // Compter les jours consécutifs
  let currentDate = new Date(sortedLogs[0].date);
  currentDate.setHours(0, 0, 0, 0);

  for (let i = 0; i < sortedLogs.length; i++) {
    const logDate = new Date(sortedLogs[i].date);
    logDate.setHours(0, 0, 0, 0);

    const diff = Math.floor((currentDate.getTime() - logDate.getTime()) / (1000 * 60 * 60 * 24));

    if (diff === 0) {
      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    } else if (diff === 1) {
      streak++;
      currentDate = logDate;
      currentDate.setDate(currentDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
};

// Calculer le nombre total de complétions
export const calculateTotalCompletions = (habitId: string): number => {
  const logs = getHabitLogs(habitId);
  return logs.filter(log => log.status === 'done').length;
};

// Obtenir le meilleur streak
export const calculateBestStreak = (habitId: string): number => {
  const logs = getHabitLogs(habitId);
  if (logs.length === 0) return 0;

  const sortedLogs = logs
    .filter(log => log.status === 'done')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let maxStreak = 0;
  let currentStreak = 0;
  let lastDate: Date | null = null;

  for (const log of sortedLogs) {
    const logDate = new Date(log.date);
    logDate.setHours(0, 0, 0, 0);

    if (!lastDate) {
      currentStreak = 1;
    } else {
      const daysDiff = Math.floor((logDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
      if (daysDiff === 1) {
        currentStreak++;
      } else {
        maxStreak = Math.max(maxStreak, currentStreak);
        currentStreak = 1;
      }
    }

    lastDate = logDate;
  }

  return Math.max(maxStreak, currentStreak);
};

// Formater la date au format YYYY-MM-DD
export const formatDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Obtenir les jours de la semaine actuelle
export const getWeekDays = (date: Date = new Date()): Date[] => {
  const days: Date[] = [];
  const current = new Date(date);
  const day = current.getDay();
  const diff = current.getDate() - day + (day === 0 ? -6 : 1); // Lundi = premier jour

  current.setDate(diff);
  for (let i = 0; i < 7; i++) {
    days.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }

  return days;
};

// Obtenir le nom du jour abrégé
export const getDayName = (date: Date): string => {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[date.getDay()];
};

// Obtenir le nom du mois
export const getMonthName = (date: Date): string => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months[date.getMonth()];
};

// Générer un ID unique
export const generateId = (prefix: string = ''): string => {
  return `${prefix}${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Formater l'heure au format HH:MM
export const formatTime = (date: Date): string => {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};
