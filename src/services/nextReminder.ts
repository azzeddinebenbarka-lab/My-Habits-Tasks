import * as Notifications from 'expo-notifications';

export const getNextScheduledDate = async (trigger: Notifications.NotificationRequest['trigger']): Promise<Date | null> => {
  if (!trigger) return null;
  let timestamp: number | null = null;
  if ('type' in trigger) {
    if (trigger.type === 'daily' || trigger.type === 'weekly') {
      const clock = { hour: trigger.hour, minute: trigger.minute };
      timestamp = await Notifications.getNextTriggerDateAsync(trigger.type === 'weekly'
        ? { ...clock, type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: trigger.weekday }
        : { ...clock, type: Notifications.SchedulableTriggerInputTypes.DAILY }).catch(() => null);
    } else if (trigger.type === 'calendar' && 'dateComponents' in trigger
      && typeof trigger.dateComponents === 'object' && trigger.dateComponents !== null) {
      timestamp = await Notifications.getNextTriggerDateAsync({
        ...trigger.dateComponents,
        repeats: trigger.repeats,
        type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
      }).catch(() => null);
    }
  }
  if (timestamp === null && 'value' in trigger && typeof trigger.value === 'number') timestamp = trigger.value;
  if (timestamp === null && 'date' in trigger) timestamp = new Date(trigger.date as string | number).getTime();
  return timestamp !== null && Number.isFinite(timestamp) ? new Date(timestamp) : null;
};

export const getNextAgendaReminder = async (requests: readonly Notifications.NotificationRequest[]) => {
  const now = Date.now();
  const candidates = await Promise.all(requests.filter(request => {
    const type = request.content.data?.type;
    return type === 'habit' || type === 'task' || type === 'focus';
  }).map(async request => ({
    label: request.content.body || request.content.title || '',
    date: await getNextScheduledDate(request.trigger),
  })));

  let next: { label: string; date: Date } | null = null;
  for (const { label, date } of candidates) {
    if (date && date.getTime() > now && (!next || date < next.date)) next = { label, date };
  }
  return next;
};
