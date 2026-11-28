import test from 'node:test';
import assert from 'node:assert/strict';

import type { ScheduleItem } from '../types/portal';
import { formatScheduleHours, getActiveScheduleGroups } from './schedules.js';

const makeSchedule = (overrides: Partial<ScheduleItem>): ScheduleItem => ({
  id: 'schedule',
  category: 'Obras',
  day: 'Segunda a sexta',
  startTime: '08:00',
  endTime: '19:00',
  allowed: 'SIM',
  status: 'ATIVO',
  ...overrides,
});

test('active schedules are grouped by their category and inactive entries are omitted', () => {
  const groups = getActiveScheduleGroups([
    makeSchedule({ id: 'workday' }),
    makeSchedule({ id: 'saturday', day: 'Sábado' }),
    makeSchedule({ id: 'delivery', category: 'Encomendas' }),
    makeSchedule({ id: 'inactive', category: 'Feirinha', status: 'INATIVO' }),
  ]);

  assert.deepEqual(groups.map(({ category, items }) => [category, items.length]), [
    ['Obras', 2],
    ['Encomendas', 1],
  ]);
});

test('schedule display distinguishes permitted hours from restrictions', () => {
  assert.equal(formatScheduleHours(makeSchedule({})), '08:00 às 19:00');
  assert.equal(formatScheduleHours(makeSchedule({ allowed: 'NÃO' })), 'Não permitido');
  assert.equal(formatScheduleHours(makeSchedule({ startTime: '-', endTime: '-' })), 'Não permitido');
});
