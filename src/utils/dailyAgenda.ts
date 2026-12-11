import type { Task } from '../types';

export const getAgendaTasks = (tasks: readonly Task[], today: string): Task[] => {
  const todayTasks = tasks.filter(task => task.due_date.slice(0, 10) === today);
  return [
    ...todayTasks.filter(task => task.status === 'pending'),
    ...todayTasks.filter(task => task.status === 'completed'),
  ];
};
