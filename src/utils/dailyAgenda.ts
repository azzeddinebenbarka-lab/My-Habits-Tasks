import type { Task } from '../types';

export const getAgendaTasks = (tasks: readonly Task[], today: string): Task[] => [
  ...tasks.filter(task => task.status === 'pending' && task.due_date.slice(0, 10) <= today),
  ...tasks.filter(task => task.status === 'completed' && task.due_date.slice(0, 10) === today),
];
