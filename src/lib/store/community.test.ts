import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createActivity, createInvitation, rsvpActivity, type GroupActivity } from '../domain/group-activities';
import { createCommunityProfile } from '../domain/community';
import { closeBio, DB_NAME, openBio } from './db';
import { listSessions, putSession } from './repo';
import {
  COMMUNITY_DB,
  closeCommunity,
  deleteActivity,
  forgetCommunity,
  listActivities,
  listInvitations,
  listRsvps,
  loadCommunityState,
  saveActivity,
  saveCommunityState,
  saveInvitation,
  saveRsvps
} from './community';

const NOW = '2026-11-03T12:00:00.000Z';
const activity = (id = 'one'): GroupActivity =>
  ({ ...createActivity({
    title: `Pino ${id}`,
    startsAt: id === 'one' ? '2026-11-10T23:00:00.000Z' : '2026-11-11T23:00:00.000Z',
    timeZone: 'America/Bogota',
    durationMin: 60,
    location: { label: 'Parque de la 93', precision: 'area' },
    capacity: 3,
    organizerAlias: 'Nube Temprana',
    now: NOW
  }), id: `act_${id.padEnd(12, '0')}` });

beforeEach(async () => {
  await closeCommunity();
  await closeBio();
  indexedDB.deleteDatabase(COMMUNITY_DB);
  indexedDB.deleteDatabase(DB_NAME);
});

describe('community store', () => {
  it('is a database of its own', () => {
    expect(COMMUNITY_DB).not.toBe(DB_NAME);
  });

  it('starts empty and round-trips the profile with its moderation records', async () => {
    expect(await loadCommunityState()).toEqual({ profile: null, blocks: [], reports: [] });
    const state = { profile: createCommunityProfile({ alias: 'Nube Temprana', now: NOW }), blocks: [], reports: [] };
    await saveCommunityState(state);
    expect(await loadCommunityState()).toEqual(state);
  });

  it('refuses to store a health payload in the community state', async () => {
    const state = { profile: createCommunityProfile({ alias: 'Nube Temprana', now: NOW }), blocks: [], reports: [] };
    await expect(saveCommunityState({ ...state, bodyKg: 70 } as never)).rejects.toThrow('campos desconocidos');
  });

  it('keeps activities, invitations and responses, sorted by start', async () => {
    const late = activity('two');
    const early = activity('one');
    await saveActivity(late);
    await saveActivity(early);
    expect((await listActivities()).map((row) => row.id)).toEqual([early.id, late.id]);

    const invitation = createInvitation(early, { inviteeAlias: 'Piedra Suave', now: NOW });
    await saveInvitation(invitation);
    expect(await listInvitations(early.id)).toEqual([invitation]);

    const rsvps = rsvpActivity(early, [], { alias: 'Piedra Suave', state: 'going', now: NOW });
    await saveRsvps(rsvps);
    expect(await listRsvps(early.id)).toHaveLength(1);
    expect(await listRsvps(late.id)).toHaveLength(0);
  });

  it('deletes an activity with its invitations and responses only', async () => {
    const keep = activity('two');
    const drop = activity('one');
    await saveActivity(keep);
    await saveActivity(drop);
    await saveInvitation(createInvitation(drop, { inviteeAlias: 'Piedra Suave', now: NOW }));
    await saveInvitation(createInvitation(keep, { inviteeAlias: 'Piedra Suave', now: NOW }));
    await saveRsvps(rsvpActivity(drop, [], { alias: 'Piedra Suave', state: 'going', now: NOW }));
    await deleteActivity(drop.id);
    expect((await listActivities()).map((row) => row.id)).toEqual([keep.id]);
    expect(await listInvitations(drop.id)).toHaveLength(0);
    expect(await listInvitations(keep.id)).toHaveLength(1);
    expect(await listRsvps(drop.id)).toHaveLength(0);
  });

  it('erases the community layer without touching the health database', async () => {
    await saveCommunityState({ profile: createCommunityProfile({ alias: 'Nube Temprana', now: NOW }), blocks: [], reports: [] });
    await saveActivity(activity('one'));
    await putSession({ v: 2, id: 's1', subject: 's', startedAt: NOW, endedAt: NOW, blocks: [], createdAt: NOW, updatedAt: NOW } as never);

    await forgetCommunity();

    expect((await openBio()).objectStoreNames.contains('meta')).toBe(true);
    expect((await listSessions()).map((row) => row.id)).toEqual(['s1']);
    expect(await loadCommunityState()).toEqual({ profile: null, blocks: [], reports: [] });
    expect(await listActivities()).toEqual([]);
  });

  it('does not report success if another tab blocks community database deletion', async () => {
    await saveCommunityState({ profile: createCommunityProfile({ alias: 'Nube Temprana', now: NOW }), blocks: [], reports: [] });
    const { openDB } = await import('idb');
    const blocker = await openDB(COMMUNITY_DB);

    await expect(forgetCommunity()).rejects.toThrow('cierra las otras pestañas');

    blocker.close();
    await forgetCommunity();
    expect(await loadCommunityState()).toEqual({ profile: null, blocks: [], reports: [] });
  });
});
