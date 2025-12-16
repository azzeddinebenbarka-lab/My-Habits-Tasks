// Script pour ajouter des données de test
import { createHabit, createTask, createHabitLog } from '../database';
import { formatDate } from './helpers';

export const seedTestData = () => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const twoDaysAgo = new Date(today);
  twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
  const threeDaysAgo = new Date(today);
  threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);

  // Créer quelques habitudes
  const habits = [
    {
      id: 'habit_1',
      title: 'Read Book',
      emoji: '📚',
      frequency_type: 'daily' as const,
      color: '#34C759',
      start_date: formatDate(new Date('2025-06-27')),
    },
    {
      id: 'habit_2',
      title: 'Workout',
      emoji: '💪',
      frequency_type: 'daily' as const,
      color: '#FF453A',
      start_date: formatDate(new Date('2025-06-30')),
    },
    {
      id: 'habit_3',
      title: 'Walk',
      emoji: '🚶',
      frequency_type: 'daily' as const,
      color: '#5AC8FA',
      start_date: formatDate(new Date('2025-07-01')),
    },
    {
      id: 'habit_4',
      title: 'Drink 3L',
      emoji: '💧',
      frequency_type: 'daily' as const,
      color: '#5AC8FA',
      start_date: formatDate(new Date('2025-06-28')),
    },
  ];

  try {
    habits.forEach(habit => {
      createHabit(habit);
    });

    // Créer des logs pour les habitudes
    // Read Book - 4 days streak
    createHabitLog({
      id: 'log_1',
      habit_id: 'habit_1',
      date: formatDate(threeDaysAgo),
      status: 'done',
    });
    createHabitLog({
      id: 'log_2',
      habit_id: 'habit_1',
      date: formatDate(twoDaysAgo),
      status: 'done',
    });
    createHabitLog({
      id: 'log_3',
      habit_id: 'habit_1',
      date: formatDate(yesterday),
      status: 'done',
    });
    createHabitLog({
      id: 'log_4',
      habit_id: 'habit_1',
      date: formatDate(today),
      status: 'done',
    });

    // Workout - 1 day streak
    createHabitLog({
      id: 'log_5',
      habit_id: 'habit_2',
      date: formatDate(today),
      status: 'done',
    });

    // Drink 3L - 3 days streak
    createHabitLog({
      id: 'log_6',
      habit_id: 'habit_4',
      date: formatDate(twoDaysAgo),
      status: 'done',
    });
    createHabitLog({
      id: 'log_7',
      habit_id: 'habit_4',
      date: formatDate(yesterday),
      status: 'done',
    });
    createHabitLog({
      id: 'log_8',
      habit_id: 'habit_4',
      date: formatDate(today),
      status: 'done',
    });

    // Créer quelques tâches
    const tasks = [
      {
        id: 'task_1',
        title: 'Morning routine',
        due_date: formatDate(today),
        due_time: '07:00',
        duration: 30,
        priority: 1,
        status: 'completed' as const,
        category_id: '1', // Personal
        repeat: 'none' as const,
      },
      {
        id: 'task_2',
        title: 'Studying notes',
        due_date: formatDate(today),
        due_time: '10:00',
        duration: 45,
        priority: 1,
        status: 'pending' as const,
        category_id: '2', // Education
        repeat: 'none' as const,
      },
      {
        id: 'task_3',
        title: 'Editing the vlog',
        due_date: formatDate(today),
        due_time: '15:00',
        duration: 90,
        priority: 2,
        status: 'completed' as const,
        category_id: '3', // Work
        repeat: 'none' as const,
      },
      {
        id: 'task_4',
        title: 'Doctor appointment',
        due_date: formatDate(today),
        due_time: '16:00',
        duration: 60,
        priority: 2,
        status: 'pending' as const,
        category_id: '4', // Health
        repeat: 'none' as const,
      },
      {
        id: 'task_5',
        title: 'Organize the room',
        due_date: formatDate(today),
        due_time: '17:00',
        duration: 45,
        priority: 1,
        status: 'pending' as const,
        category_id: '5', // Home
        repeat: 'none' as const,
      },
    ];

    tasks.forEach(task => {
      createTask(task);
    });

    console.log('✅ Test data seeded successfully');
  } catch (error) {
    console.error('Error seeding test data:', error);
  }
};
