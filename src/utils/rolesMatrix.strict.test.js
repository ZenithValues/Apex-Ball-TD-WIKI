// ============================================================================
// STRICT SUITE — ROLES MATRIX V2 (operator item 18). Every cell asserted.
// ============================================================================
import { describe, it, expect } from 'vitest';
import {
  can, levelOf, roleRow, allRoleRows, resolveAccess, normalizeRole,
  PERMISSION_KEYS,
} from './rolesResolution';
import {
  canEditValue, canEditWiki, canEditFanart, canEditAnnouncements,
  canViewLogs, canViewValueLogs, canViewWikiLogs,
  canAccessBotDash, canControlBotDash, canModerateTrades, canViewTradeSessions,
  isValueChangeAllowed, canCrossDomains, VALUE_ROLES, WIKI_ROLES,
} from './roles';

const MATRIX_EXPECTED = {
  owner:               { valueEdit: 2, wikiEdit: 2, announce: 2, valueLogs: 2, wikiLogs: 2, botDash: 2, botMod: 2, tradeSessions: 2, trialGate: 0 },
  admin:               { valueEdit: 2, wikiEdit: 2, announce: 2, valueLogs: 2, wikiLogs: 2, botDash: 2, botMod: 2, tradeSessions: 2, trialGate: 0 },
  lead_value_editor:   { valueEdit: 2, wikiEdit: 0, announce: 1, valueLogs: 2, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  lead_wiki_editor:    { valueEdit: 0, wikiEdit: 2, announce: 1, valueLogs: 0, wikiLogs: 2, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  value_editor:        { valueEdit: 1, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  wiki_editor:         { valueEdit: 0, wikiEdit: 1, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 0 },
  trial_value_editor:  { valueEdit: 1, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 1 },
  trial_wiki_editor:   { valueEdit: 0, wikiEdit: 1, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 0, botMod: 0, tradeSessions: 0, trialGate: 1 },
  head_moderator:      { valueEdit: 0, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 1, botMod: 2, tradeSessions: 2, trialGate: 0 },
  moderator:           { valueEdit: 0, wikiEdit: 0, announce: 0, valueLogs: 0, wikiLogs: 0, botDash: 1, botMod: 0, tradeSessions: 1, trialGate: 0 },
};

describe('ROLES MATRIX — full cell-level verification', () => {
  for (const [role, row] of Object.entries(MATRIX_EXPECTED)) {
    for (const perm of PERMISSION_KEYS) {
      const level = row[perm];
      it(`${role}.${perm} = ${level}`, () => {
        expect(levelOf(role, perm)).toBe(level);
        if (level === 0) {
          expect(can(role, perm)).toBe(false);
          expect(can(role, perm, 'scoped')).toBe(false);
        } else if (level === 1) {
          expect(can(role, perm)).toBe(false); // 'full' demands level 2
          expect(can(role, perm, 'scoped')).toBe(true);
        } else {
          expect(can(role, perm)).toBe(true);
          expect(can(role, perm, 'scoped')).toBe(true);
        }
      });
    }
    it(`${role} row snapshot matches`, () => {
      expect(roleRow(role)).toEqual(row);
    });
  }

  it('legacy aliases resolve to their canonical rows', () => {
    expect(normalizeRole('admin_plus')).toBe('admin');
    expect(normalizeRole('editor')).toBe('value_editor');
    expect(levelOf('admin_plus', 'botDash')).toBe(2);
  });

  it('unknown or empty roles are fully denied', () => {
    for (const perm of PERMISSION_KEYS) {
      expect(can('nobody', perm)).toBe(false);
      expect(can('', perm)).toBe(false);
      expect(can(null, perm)).toBe(false);
      expect(levelOf('nobody', perm)).toBe(0);
    }
  });

  it('allRoleRows exposes every role exactly once', () => {
    const rows = allRoleRows();
    expect(Object.keys(rows).sort()).toEqual(Object.keys(MATRIX_EXPECTED).sort());
    expect(Object.keys(rows)).toHaveLength(10);
  });
});

describe('ROLE GATES — legacy surface (adminForms/entry graph)', () => {
  it('value/wiki/fanart edit gates match the matrix domains', () => {
    expect(canEditValue('value_editor')).toBe(true);
    expect(canEditValue('wiki_editor')).toBe(false);
    expect(canEditWiki('lead_wiki_editor')).toBe(true);
    expect(canEditWiki('value_editor')).toBe(false);
    expect(canEditWiki('trial_wiki_editor')).toBe(true);
    expect(canEditValue('trial_value_editor')).toBe(true);
    expect(canEditFanart('editor')).toBe(true);
    expect(canEditFanart('moderator')).toBe(false);
  });

  it('announcements: owner/admin + both leads only', () => {
    for (const r of ['owner', 'admin', 'lead_value_editor', 'lead_wiki_editor']) {
      expect(canEditAnnouncements(r)).toBe(true);
    }
    for (const r of ['value_editor', 'wiki_editor', 'trial_value_editor', 'trial_wiki_editor', 'head_moderator', 'moderator']) {
      expect(canEditAnnouncements(r)).toBe(false);
    }
  });

  it('logs visibility: leads are domain-locked, editors see none', () => {
    expect(canViewLogs('owner', 'all')).toBe(true);
    expect(canViewLogs('lead_value_editor', 'value')).toBe(true);
    expect(canViewLogs('lead_value_editor', 'wiki')).toBe(false);
    expect(canViewLogs('lead_wiki_editor', 'wiki')).toBe(true);
    expect(canViewLogs('lead_wiki_editor', 'value')).toBe(false);
    expect(canViewLogs('value_editor', 'value')).toBe(false);
    expect(canViewValueLogs('lead_value_editor')).toBe(true);
    expect(canViewWikiLogs('lead_value_editor')).toBe(false);
    expect(canViewWikiLogs('lead_wiki_editor')).toBe(true);
  });

  it('Bot Dash: moderators enter scoped, only owner/admin control', () => {
    expect(canControlBotDash('owner')).toBe(true);
    expect(canControlBotDash('head_moderator')).toBe(false);
    expect(canControlBotDash('moderator')).toBe(false);
    expect(canAccessBotDash('head_moderator')).toBe(true);
    expect(canAccessBotDash('moderator')).toBe(true);
    expect(canAccessBotDash('value_editor')).toBe(false);
    expect(canModerateTrades('head_moderator')).toBe(true);
    expect(canModerateTrades('moderator')).toBe(false);
    expect(canViewTradeSessions('moderator')).toBe(true);
    expect(canViewTradeSessions('value_editor')).toBe(false);
  });

  it('VALUE_ROLES/WIKI_ROLES cover the raw + trial entries', () => {
    expect(VALUE_ROLES).toContain('trial_value_editor');
    expect(VALUE_ROLES).not.toContain('trial_wiki_editor');
    expect(WIKI_ROLES).toContain('trial_wiki_editor');
    expect(WIKI_ROLES).not.toContain('trial_value_editor');
  });
});

describe('TRIAL VALUE EDITOR — magnitude gate (A2: >20% blocked, <=20% allowed)', () => {
  it('blocks changes above 20%', () => {
    const r = isValueChangeAllowed('trial_value_editor', 100, 120.01);
    expect(r.allowed).toBe(false);
    expect(r.pct).toBeGreaterThan(0.20);
    expect(r.reason).toMatch(/20%/);
  });
  it('allows exactly 20% and below', () => {
    expect(isValueChangeAllowed('trial_value_editor', 100, 120).allowed).toBe(true);
    expect(isValueChangeAllowed('trial_value_editor', 100, 119.99).allowed).toBe(true);
    expect(isValueChangeAllowed('trial_value_editor', 100, 80).allowed).toBe(true); // drops count too
    expect(isValueChangeAllowed('trial_value_editor', 100, 100).allowed).toBe(true);
  });
  it('small base values use max(|old|,1) as denominator', () => {
    expect(isValueChangeAllowed('trial_value_editor', 0, 0.2).allowed).toBe(true);
    expect(isValueChangeAllowed('trial_value_editor', 0, 0.25).allowed).toBe(false);
  });
  it('non-trial roles are never magnitude-gated', () => {
    expect(isValueChangeAllowed('value_editor', 100, 1000000).allowed).toBe(true);
    expect(isValueChangeAllowed('owner', 1, 1e12).allowed).toBe(true);
    expect(isValueChangeAllowed('trial_wiki_editor', 100, 1000000).allowed).toBe(true);
  });
  it('non-numeric edits: trial value editors blocked, others allowed', () => {
    expect(isValueChangeAllowed('trial_value_editor', 'a', 'b').allowed).toBe(false);
    expect(isValueChangeAllowed('value_editor', 'a', 'b').allowed).toBe(true);
  });
});

describe('TRIAL EDITORS — domain lockdown', () => {
  it('trial roles cannot cross domains', () => {
    expect(canCrossDomains('trial_value_editor')).toBe(false);
    expect(canCrossDomains('trial_wiki_editor')).toBe(false);
    expect(canCrossDomains('value_editor')).toBe(true);
    expect(canCrossDomains('owner')).toBe(true);
  });
});

describe('resolveAccess — effective access map for UI + API', () => {
  it('head moderator gets moderation + sessions but no controls', () => {
    const a = resolveAccess('head_moderator');
    expect(a.tradeModeration).toBe(true);
    expect(a.tradeSessions).toBe(true);
    expect(a.botDashControl).toBe(false);
    expect(a.valueEdit).toBe(false);
    expect(a.wikiEdit).toBe(false);
  });
  it('lead value editor: value + announcements + value logs only', () => {
    const a = resolveAccess('lead_value_editor');
    expect(a.valueEdit).toBe(true);
    expect(a.wikiEdit).toBe(false);
    expect(a.announcements).toBe(true);
    expect(a.valueLogs).toBe(true);
    expect(a.wikiLogs).toBe(false);
    expect(a.botDash).toBe(false);
  });
  it('trial flags appear on trial roles only', () => {
    expect(resolveAccess('trial_value_editor').trial).toBe(true);
    expect(resolveAccess('trial_wiki_editor').trial).toBe(true);
    expect(resolveAccess('value_editor').trial).toBe(false);
  });
});
