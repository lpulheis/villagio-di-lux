import type { ScheduleItem } from '../types/portal';

export type ScheduleGroup = {
  category: string;
  items: ScheduleItem[];
};

export const getActiveScheduleGroups = (schedules: ScheduleItem[]): ScheduleGroup[] => {
  const groups = new Map<string, ScheduleItem[]>();

  for (const schedule of schedules) {
    if (schedule.status !== 'ATIVO') {
      continue;
    }

    const category = schedule.category.trim() || schedule.title?.trim() || 'Outros horários';
    groups.set(category, [...(groups.get(category) ?? []), schedule]);
  }

  return Array.from(groups, ([category, items]) => ({ category, items }));
};

export const renameScheduleCategory = (
  schedules: ScheduleItem[],
  currentCategory: string,
  nextCategory: string,
): ScheduleItem[] => {
  const normalizedCurrentCategory = currentCategory.trim();
  const normalizedNextCategory = nextCategory.trim();
  if (!normalizedCurrentCategory || !normalizedNextCategory) {
    return schedules;
  }

  return schedules.map((schedule) => {
    const category = schedule.category.trim() || schedule.title?.trim() || 'Outros horários';
    return category === normalizedCurrentCategory
      ? { ...schedule, category: normalizedNextCategory, title: normalizedNextCategory }
      : schedule;
  });
};

export const isScheduleAllowed = (schedule: ScheduleItem): boolean =>
  schedule.allowed === true || String(schedule.allowed).trim().toUpperCase() === 'SIM';

export const formatScheduleHours = (schedule: ScheduleItem): string => {
  const startTime = schedule.startTime?.trim();
  const endTime = schedule.endTime?.trim();

  if (!isScheduleAllowed(schedule) || !startTime || !endTime || startTime === '-' || endTime === '-') {
    return 'Não permitido';
  }

  return `${startTime} às ${endTime}`;
};
