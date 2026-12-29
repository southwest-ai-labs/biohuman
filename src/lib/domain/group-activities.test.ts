import { describe, expect, it } from 'vitest';
import {
  activityStatus,
  cancelActivity,
  createActivity,
  createInvitation,
  formatActivityStart,
  goingAliases,
  invitationProjection,
  invitationStatus,
  revokeInvitation,
  rsvpActivity,
  validateGroupActivity,
  validateInvitation,
  validateRsvp,
  wallTimeToUtc,
  type GroupActivity
} from './group-activities';

const NOW = '2026-11-03T12:00:00.000Z';
const START = '2026-11-10T23:00:00.000Z';

const activity = (overrides: Partial<Parameters<typeof createActivity>[0]> = {}): GroupActivity =>
  createActivity({
    title: 'Pino en el parque',
    startsAt: START,
    timeZone: 'America/Bogota',
    durationMin: 60,
    location: { label: 'Parque de la 93', precision: 'area' },
    capacity: 3,
    organizerAlias: 'Nube Temprana',
    now: NOW,
    ...overrides
  });

describe('wall time in a time zone', () => {
  it('converts a Bogotá wall time (UTC-5, no DST)', () => {
    expect(wallTimeToUtc('2026-11-10T18:00', 'America/Bogota')).toBe('2026-11-10T23:00:00.000Z');
  });

  it('follows the DST offset in Madrid across the year', () => {
    expect(wallTimeToUtc('2026-07-01T18:00', 'Europe/Madrid')).toBe('2026-07-01T16:00:00.000Z');
    expect(wallTimeToUtc('2026-12-01T18:00', 'Europe/Madrid')).toBe('2026-12-01T17:00:00.000Z');
  });

  it('rejects a wall time that the spring change skips', () => {
    expect(() => wallTimeToUtc('2026-03-29T02:30', 'Europe/Madrid')).toThrow('no existe');
  });

  it('rejects unknown zones and malformed input', () => {
    expect(() => wallTimeToUtc('2026-11-10T18:00', 'Mars/Olympus')).toThrow('Zona horaria');
    expect(() => wallTimeToUtc('10/11/2026 18:00', 'UTC')).toThrow('Fecha');
  });
});

describe('activity creation', () => {
  it('defaults to invitation-only with the minimum field allowlist', () => {
    const created = activity();
    expect(created.audience).toBe('invited');
    expect(created.sharedFields).toEqual(['title', 'time', 'location', 'capacity', 'organizer']);
    expect(created.sharedFields).not.toContain('description');
  });

  it('keeps the coarse location coarse and rejects coordinates or contact data', () => {
    expect(() => activity({ location: { label: '4.7110, -74.0721', precision: 'venue' } })).toThrow('coordenadas');
    expect(() => activity({ location: { label: 'Calle 93 #11-27', precision: 'venue' } })).toThrow();
    expect(activity({ location: { label: 'Parque de la 93', precision: 'city' } }).location.precision).toBe('city');
    expect(() => activity({ description: 'Escribe a ana@example.com' })).toThrow('datos de contacto');
  });

  it('refuses public activities until the Wave 3 abuse controls exist', () => {
    expect(() => activity({ audience: 'public' })).toThrow('Wave 3');
  });

  it('bounds duration, capacity and the start time', () => {
    expect(() => activity({ durationMin: 5 })).toThrow('Duración');
    expect(() => activity({ durationMin: 481 })).toThrow('Duración');
    expect(() => activity({ capacity: 1 })).toThrow('Cupo');
    expect(() => activity({ capacity: 201 })).toThrow('Cupo');
    expect(() => activity({ startsAt: '2026-01-01T10:00:00.000Z' })).toThrow('futuro');
  });

  it('requires title and time in any share allowlist', () => {
    expect(() => activity({ sharedFields: ['location'] })).toThrow('título y hora');
    expect(() => activity({ sharedFields: ['title', 'time', 'title'] })).toThrow('duplicado');
    expect(() => activity({ sharedFields: ['title', 'time', 'bodyKg'] as never })).toThrow('desconocido');
  });

  it('formats the start in the chosen zone', () => {
    const formatted = formatActivityStart(activity(), 'es');
    expect(formatted).toMatch(/10/);
    expect(formatted).toMatch(/18:00/);
  });
});

describe('invitations', () => {
  it('inherits the activity allowlist and expires in a week by default', () => {
    const created = activity();
    const invitation = createInvitation(created, { inviteeAlias: 'Piedra Suave', now: NOW });
    expect(invitation.fields).toEqual(created.sharedFields);
    expect(invitationStatus(invitation, NOW)).toBe('active');
    expect(Date.parse(invitation.expiresAt) - Date.parse(NOW)).toBe(7 * 86_400_000);
  });

  it('cannot widen the activity allowlist', () => {
    const created = activity();
    expect(() => createInvitation(created, { inviteeAlias: 'Piedra Suave', fields: ['title', 'time', 'description'], now: NOW })).toThrow('no puede compartir');
  });

  it('bounds the expiry window', () => {
    const created = activity();
    expect(() => createInvitation(created, { inviteeAlias: 'Piedra Suave', expiresDays: 0, now: NOW })).toThrow('Caducidad');
    expect(() => createInvitation(created, { inviteeAlias: 'Piedra Suave', expiresDays: 91, now: NOW })).toThrow('Caducidad');
  });

  it('projects only the allowlisted fields, and nothing at all when inactive', () => {
    const created = activity({ description: 'Trae banda elástica' , sharedFields: ['title', 'time', 'description'] });
    const invitation = createInvitation(created, { inviteeAlias: 'Piedra Suave', now: NOW });
    const projection = invitationProjection(created, invitation, NOW)!;
    expect(Object.keys(projection).sort()).toEqual(['description', 'time', 'title']);
    expect(projection.location).toBeUndefined();
    expect(projection.capacity).toBeUndefined();
    expect(projection.organizer).toBeUndefined();

    const revoked = revokeInvitation(invitation, NOW);
    expect(invitationStatus(revoked, NOW)).toBe('revoked');
    expect(invitationProjection(created, revoked, NOW)).toBeNull();

    expect(invitationProjection(created, invitation, '2026-12-01T00:00:00.000Z')).toBeNull();
    expect(invitationProjection(cancelActivity(created, { reason: 'Lluvia', now: NOW }), invitation, NOW)).toBeNull();
  });

  it('projects exactly the allowlisted fields', () => {
    const created = activity({ sharedFields: ['title', 'time'] });
    const invitation = createInvitation(created, { inviteeAlias: 'Piedra Suave', now: NOW });
    expect(invitationProjection(created, invitation, NOW)).toEqual({
      title: 'Pino en el parque',
      time: { startsAt: START, timeZone: 'America/Bogota', durationMin: 60 }
    });
  });
});

describe('RSVP and cancellation', () => {
  it('keeps one response per alias and enforces capacity', () => {
    const created = activity({ capacity: 2 });
    let rsvps = rsvpActivity(created, [], { alias: 'Ana', state: 'going', now: NOW });
    rsvps = rsvpActivity(created, rsvps, { alias: 'Beto', state: 'going', now: NOW });
    expect(goingAliases(created.id, rsvps)).toHaveLength(2);
    expect(() => rsvpActivity(created, rsvps, { alias: 'Caro', state: 'going', now: NOW })).toThrow('Cupo');
    rsvps = rsvpActivity(created, rsvps, { alias: 'ana', state: 'maybe', now: NOW });
    expect(goingAliases(created.id, rsvps)).toEqual(['beto']);
    expect(rsvps).toHaveLength(2);
  });

  it('refuses responses for cancelled or past activities', () => {
    const cancelled = cancelActivity(activity(), { reason: 'Lluvia', now: NOW });
    expect(cancelled.cancelReason).toBe('Lluvia');
    expect(activityStatus(cancelled, NOW)).toBe('cancelled');
    expect(() => rsvpActivity(cancelled, [], { alias: 'Ana', state: 'going', now: NOW })).toThrow('cancelada');
    expect(() => cancelActivity(cancelled, { now: NOW })).toThrow('ya está cancelada');
    const past = activity({ startsAt: '2026-11-04T12:00:00.000Z', now: NOW });
    expect(activityStatus(past, '2026-11-05T12:00:00.000Z')).toBe('past');
    expect(() => rsvpActivity(past, [], { alias: 'Ana', state: 'going', now: '2026-11-05T12:00:00.000Z' })).toThrow('ya ocurrió');
  });

  it('validates a stored response and rejects health fields', () => {
    const [row] = rsvpActivity(activity(), [], { alias: 'Ana', state: 'going', now: NOW });
    expect(validateRsvp(row)).toEqual(row);
    expect(() => validateRsvp({ ...row, heartRate: 120 })).toThrow('campos desconocidos');
    expect(() => validateRsvp({ ...row, state: 'injured' })).toThrow('Estado');
  });
});

describe('independent review regressions', () => {
  it('rejects an exact street address in a shareable field, not only in the place label', () => {
    expect(() => activity({ description: 'Nos vemos en Calle 93 #11-27' })).toThrow('dirección exacta');
    expect(() => activity({ title: 'Pino en Carrera 15' })).toThrow('dirección exacta');
  });

  it('rejects a phone number written with separators', () => {
    expect(() => activity({ description: 'Escribe al +57 300 123 4567' })).toThrow('datos de contacto');
  });

  it('stops projecting an activity that already happened', () => {
    const created = activity({ startsAt: '2026-11-04T12:00:00.000Z' });
    const invitation = createInvitation(created, { inviteeAlias: 'Piedra Suave', now: NOW });
    expect(invitationProjection(created, invitation, '2026-11-03T13:00:00.000Z')).not.toBeNull();
    expect(invitationProjection(created, invitation, '2026-11-05T12:00:00.000Z')).toBeNull();
  });

  it('rejects a stored invitation whose expiry exceeds the 90-day bound', () => {
    const invitation = createInvitation(activity(), { inviteeAlias: 'Piedra Suave', now: NOW });
    const decade = { ...invitation, expiresAt: new Date(Date.parse(NOW) + 3650 * 86_400_000).toISOString() };
    expect(() => validateInvitation(decade)).toThrow('Caducidad');
    expect(validateInvitation(invitation)).toEqual(invitation);
  });

  it('rejects a stored invitation whose window is shorter than one day', () => {
    const invitation = createInvitation(activity(), { inviteeAlias: 'Piedra Suave', now: NOW });
    const hours = { ...invitation, expiresAt: new Date(Date.parse(NOW) + 6 * 3_600_000).toISOString() };
    expect(() => validateInvitation(hours)).toThrow('Caducidad');
    const immediate = { ...invitation, expiresAt: NOW };
    expect(() => validateInvitation(immediate)).toThrow('Caducidad');
    const backwards = { ...invitation, expiresAt: '2026-11-02T12:00:00.000Z' };
    expect(() => validateInvitation(backwards)).toThrow('Caducidad');
  });

  it('accepts the shortest allowed window, exactly one day', () => {
    const created = activity();
    const invitation = createInvitation(created, { inviteeAlias: 'Piedra Suave', now: NOW });
    const day = { ...invitation, expiresAt: new Date(Date.parse(NOW) + 86_400_000).toISOString() };
    expect(validateInvitation(day)).toEqual(day);
    expect(invitationProjection(created, day, '2026-11-03T13:00:00.000Z')).not.toBeNull();
    expect(invitationProjection(created, day, '2026-11-04T12:00:00.000Z')).toBeNull();
  });

  it('refuses to invite or answer for a blocked alias', () => {
    const created = activity();
    expect(() => createInvitation(created, { inviteeAlias: 'Ruido', now: NOW, blockedAliases: ['ruido'] })).toThrow('bloqueado');
    expect(() => rsvpActivity(created, [], { alias: 'Ruido', state: 'going', now: NOW, blockedAliases: ['Ruido'] })).toThrow('bloqueado');
    expect(rsvpActivity(created, [], { alias: 'Ana', state: 'going', now: NOW, blockedAliases: ['Ruido'] })).toHaveLength(1);
  });
});

describe('stored activity validation', () => {
  it('round-trips and rejects unknown fields', () => {
    const created = activity();
    expect(validateGroupActivity(created)).toEqual(created);
    expect(() => validateGroupActivity({ ...created, weightKg: 72 })).toThrow('campos desconocidos');
    expect(() => validateGroupActivity({ ...created, id: 'subj_12345678' })).toThrow('Identificador');
    expect(() => validateGroupActivity({ ...created, audience: 'public' })).toThrow('Audiencia');
  });
});
