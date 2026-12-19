import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateKeyPairSync, sign as edSign } from 'node:crypto';
import { AutocompleteInteraction, ButtonInteraction, ChatInputCommandInteraction, Client, GatewayIntentBits } from 'discord.js';
import {
  verifyInteractionSignature,
  createInteractionFromPayload,
  handleInteractionHttp,
} from '../src/httpInteractions.js';

function makeKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const pubHex = spki.subarray(12).toString('hex'); // strip 12-byte SPKI prefix -> raw 32-byte key
  const sign = (msg) => edSign(null, Buffer.from(msg, 'utf8'), privateKey).toString('hex');
  return { pubHex, sign };
}

const GUILD_ID = '1530341352905379910';
const CHANNEL_ID = '1530341352905379911';

function basePayload(overrides = {}) {
  return {
    id: '123456789012345678',
    application_id: '111111111111111111',
    token: 'AQAtesttoken',
    version: 1,
    locale: 'pt-BR',
    guild_locale: 'en-US',
    entitlements: [],
    authorizing_integration_owners: {},
    app_permissions: '0',
    attachment_size_limit: 10485760,
    ...overrides,
  };
}

function chatPayload() {
  return basePayload({
    type: 2,
    guild_id: GUILD_ID,
    channel_id: CHANNEL_ID,
    member: {
      user: { id: '222222222222222222', username: 'tester', global_name: 'Tester', avatar: null, discriminator: '0' },
      roles: [],
      joined_at: '2024-01-01T00:00:00.000Z',
      deaf: false,
      mute: false,
      permissions: '0',
      pending: false,
    },
    data: { id: '111111111111111111', name: 'bot-status', type: 1, options: [] },
  });
}

function buttonPayload() {
  return basePayload({
    type: 3,
    guild_id: GUILD_ID,
    channel_id: CHANNEL_ID,
    member: {
      user: { id: '222222222222222222', username: 'tester', global_name: 'Tester', avatar: null, discriminator: '0' },
      roles: [],
      joined_at: '2024-01-01T00:00:00.000Z',
      deaf: false,
      mute: false,
      permissions: '0',
      pending: false,
    },
    data: { component_type: 2, custom_id: 'gw:enter:abc123' },
    message: {
      id: '333333333333333333',
      channel_id: CHANNEL_ID,
      guild_id: GUILD_ID,
      author: { id: '444444444444444444', username: 'apex', global_name: 'Apex', avatar: null, discriminator: '0' },
      content: '',
      timestamp: '2026-12-19T12:00:00.000Z',
      edited_timestamp: null,
      tts: false,
      mention_everyone: false,
      mentions: [],
      mention_roles: [],
      attachments: [],
      embeds: [],
      pinned: false,
      type: 0,
      components: [],
      flags: 0,
    },
  });
}

function autocompletePayload() {
  return basePayload({
    type: 4,
    guild_id: GUILD_ID,
    channel_id: CHANNEL_ID,
    member: {
      user: { id: '222222222222222222', username: 'tester', global_name: 'Tester', avatar: null, discriminator: '0' },
      roles: [],
      joined_at: '2024-01-01T00:00:00.000Z',
      deaf: false,
      mute: false,
      permissions: '0',
      pending: false,
    },
    data: { id: '111111111111111111', name: 'value', type: 1, options: [{ name: 'unit', type: 3, value: 'd' }] },
  });
}

function signed(rawBody, { pubHex, sign }, timestamp = '1734600000') {
  return {
    rawBody,
    timestamp,
    signature: sign(timestamp + rawBody),
    publicKey: pubHex,
  };
}

function makeClient() {
  return new Client({ intents: [GatewayIntentBits.Guilds] });
}

// ---- verifyInteractionSignature ----

test('verifyInteractionSignature accepts a valid signature', () => {
  const keys = makeKeyPair();
  const raw = JSON.stringify({ type: 1 });
  const s = signed(raw, keys);
  assert.equal(
    verifyInteractionSignature({ timestamp: s.timestamp, body: s.rawBody, signature: s.signature, publicKeyHex: s.publicKey }),
    true,
  );
});

test('verifyInteractionSignature rejects tampered body, wrong key, and malformed input', () => {
  const keys = makeKeyPair();
  const other = makeKeyPair();
  const raw = JSON.stringify({ type: 1 });
  const good = signed(raw, keys);
  const asVerifyArgs = (s, extra = {}) => ({
    timestamp: s.timestamp,
    body: s.rawBody,
    signature: s.signature,
    publicKeyHex: s.publicKey,
    ...extra,
  });
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { body: raw + 'x' })), false);
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { publicKeyHex: other.pubHex })), false);
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { signature: 'deadbeef' })), false);
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { signature: undefined })), false);
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { timestamp: undefined })), false);
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { publicKeyHex: undefined })), false);
  assert.equal(verifyInteractionSignature(asVerifyArgs(good, { publicKeyHex: 'zz' })), false);
});

// ---- createInteractionFromPayload ----

test('createInteractionFromPayload builds the right discord.js class per type', () => {
  const client = makeClient();
  const chat = createInteractionFromPayload(client, chatPayload());
  assert.ok(chat instanceof ChatInputCommandInteraction);
  assert.equal(chat.isChatInputCommand(), true);
  assert.equal(chat.commandName, 'bot-status');

  const button = createInteractionFromPayload(client, buttonPayload());
  assert.ok(button instanceof ButtonInteraction);
  assert.equal(button.isButton(), true);
  assert.equal(button.customId, 'gw:enter:abc123');
  assert.equal(button.message.id, '333333333333333333');

  const auto = createInteractionFromPayload(client, autocompletePayload());
  assert.ok(auto instanceof AutocompleteInteraction);
  assert.equal(auto.isAutocomplete(), true);

  assert.equal(createInteractionFromPayload(client, { type: 5, data: {} }), null);
});

// ---- handleInteractionHttp ----

test('PING validation gets 200 + {type:1}', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(basePayload({ type: 1 }));
  const result = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client: makeClient(),
    dispatch: async () => {},
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { type: 1 });
});

test('invalid signature gets 401 (fail-closed)', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(basePayload({ type: 1 }));
  const good = signed(rawBody, keys);
  const result = await handleInteractionHttp({
    ...good,
    signature: 'f'.repeat(128),
    client: makeClient(),
    dispatch: async () => {},
  });
  assert.equal(result.status, 401);
});

test('missing DISCORD_PUBLIC_KEY gets 401', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(basePayload({ type: 1 }));
  const result = await handleInteractionHttp({
    ...signed(rawBody, keys),
    publicKey: undefined,
    client: makeClient(),
    dispatch: async () => {},
  });
  assert.equal(result.status, 401);
});

test('malformed JSON gets 400', async () => {
  const keys = makeKeyPair();
  const result = await handleInteractionHttp({
    ...signed('not-json', keys),
    client: makeClient(),
    dispatch: async () => {},
  });
  assert.equal(result.status, 400);
});

test('answered slash command gets 202 + no body (callback contract)', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(chatPayload());
  const result = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client: makeClient(),
    dispatch: async (interaction) => {
      interaction.replied = true; // what reply() sets after the callback REST call succeeds
    },
  });
  assert.equal(result.status, 202);
  assert.equal(result.body, null);
});

test('unanswered slash command falls back to inline 200 (never "did not respond")', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(chatPayload());
  const result = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client: makeClient(),
    dispatch: async () => {},
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.type, 4);
  assert.ok(result.body.data.content.length > 0);
});

test('dispatch error still produces a response', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(chatPayload());
  const result = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client: makeClient(),
    dispatch: async () => {
      throw new Error('boom');
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.type, 4);
});

test('answered button gets 202; unanswered button gets inline fallback', async () => {
  const keys = makeKeyPair();
  const client = makeClient();
  const rawBody = JSON.stringify(buttonPayload());
  const answered = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client,
    dispatch: async (interaction) => {
      assert.equal(interaction.customId, 'gw:enter:abc123');
      interaction.replied = true;
    },
  });
  assert.equal(answered.status, 202);

  const unanswered = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client,
    dispatch: async () => {},
  });
  assert.equal(unanswered.status, 200);
  assert.equal(unanswered.body.type, 4);
});

test('autocomplete: responded -> 202; unanswered -> inline type 8 with empty choices', async () => {
  const keys = makeKeyPair();
  const client = makeClient();
  const rawBody = JSON.stringify(autocompletePayload());
  const answered = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client,
    dispatch: async (interaction) => {
      assert.equal(interaction.isAutocomplete(), true);
      interaction.responded = true;
    },
  });
  assert.equal(answered.status, 202);

  const unanswered = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client,
    dispatch: async () => {},
  });
  assert.equal(unanswered.status, 200);
  assert.equal(unanswered.body.type, 8);
  assert.deepEqual(unanswered.body.data.choices, []);
});

test('unsupported interaction type gets an inline answer, not a timeout', async () => {
  const keys = makeKeyPair();
  const rawBody = JSON.stringify(basePayload({ type: 5, data: { custom_id: 'modal:x' } }));
  const result = await handleInteractionHttp({
    ...signed(rawBody, keys),
    client: makeClient(),
    dispatch: async () => {},
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.type, 4);
});
