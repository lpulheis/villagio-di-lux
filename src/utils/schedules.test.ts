import test from 'node:test';
import assert from 'node:assert/strict';

import type { ScheduleItem } from '../types/portal';
import { formatScheduleHours, getActiveScheduleGroups, renameScheduleCategory } from './schedules.js';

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

test('schedule display formats time without interpreting legacy permission flags', () => {
  assert.equal(formatScheduleHours(makeSchedule({})), '08:00 às 19:00');
  assert.equal(formatScheduleHours(makeSchedule({ allowed: 'NÃO' })), '08:00 às 19:00');
  assert.equal(formatScheduleHours(makeSchedule({ startTime: '-', endTime: '-' })), '');
  assert.equal(formatScheduleHours(makeSchedule({ startTime: '', endTime: '' })), '');
});

test('renaming a category updates all its schedule entries but leaves other categories untouched', () => {
  const schedules = [
    makeSchedule({ id: 'weekday' }),
    makeSchedule({ id: 'saturday', day: 'Sábado' }),
    makeSchedule({ id: 'deliveries', category: 'Encomendas' }),
  ];

  const renamed = renameScheduleCategory(schedules, 'Obras', 'Obras e mudanças');

  assert.deepEqual(renamed.map(({ category }) => category), [
    'Obras e mudanças',
    'Obras e mudanças',
    'Encomendas',
  ]);
  assert.equal(renamed[0].title, 'Obras e mudanças');
  assert.equal(renamed[1].title, 'Obras e mudanças');
});
