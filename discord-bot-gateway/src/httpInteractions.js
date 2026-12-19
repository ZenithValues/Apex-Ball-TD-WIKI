import { createPublicKey, verify as verifyEd25519 } from 'node:crypto';
import { AutocompleteInteraction, ButtonInteraction, ChatInputCommandInteraction } from 'discord.js';

/**
 * HTTP interactions endpoint (POST /interactions).
 *
 * When the Discord application's Interactions Endpoint URL is set, Discord
 * delivers EVERY interaction (slash commands, buttons, autocomplete, PING
 * validation) to this HTTP route instead of the gateway WebSocket. This module
 * verifies the Ed25519 signature, builds the same discord.js interaction
 * objects the gateway path creates, runs the existing dispatch function, and
 * answers Discord per the official contract:
 *   - PING (validation)         -> 200 + {type:1}
 *   - answered via callback API -> 202 + no body
 *   - never answered            -> inline 200 + fallback response (never a timeout)
 *   - bad signature / no key    -> 401 (Discord removes endpoints that accept bad signatures)
 *
 * @see https://docs.discord.com/developers/interactions/receiving-and-responding
 */

// Ed25519 SPKI DER prefix (12 bytes) prepended to the raw 32-byte public key.
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/**
 * Verify a Discord interaction request signature.
 * signed message = X-Signature-Timestamp + rawBody, signed with Ed25519.
 * @returns {boolean}
 */
export function verifyInteractionSignature({ timestamp, body, signature, publicKeyHex }) {
  if (!timestamp || !body || !signature || !publicKeyHex) return false;
  const keyHex = String(publicKeyHex).trim().toLowerCase();
  const sigHex = String(signature).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(keyHex) || !/^[0-9a-f]{128}$/.test(sigHex)) return false;
  let key;
  try {
    key = createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(keyHex, 'hex')]),
      format: 'der',
      type: 'spki',
    });
  } catch {
    return false;
  }
  try {
    return verifyEd25519(null, Buffer.from(timestamp + body, 'utf8'), key, Buffer.from(sigHex, 'hex'));
  } catch {
    return false;
  }
}

/**
 * Build the discord.js interaction object for a raw HTTP payload.
 * Mirrors discord.js InteractionCreateAction: same classes, same (client, data) constructor.
 * @returns {import('discord.js').ChatInputCommandInteraction|import('discord.js').ButtonInteraction|import('discord.js').AutocompleteInteraction|null}
 */
export function createInteractionFromPayload(client, payload) {
  if (payload?.type === 2 && payload.data?.type === 1) {
    return new ChatInputCommandInteraction(client, payload);
  }
  if (payload?.type === 3 && payload.data?.component_type === 2) {
    return new ButtonInteraction(client, payload);
  }
  if (payload?.type === 4) {
    return new AutocompleteInteraction(client, payload);
  }
  return null;
}

/** Inline fallback so Discord NEVER times out ("The application did not respond"). */
function fallbackResponse(payload) {
  if (payload?.type === 4) {
    // InteractionResponseType.ApplicationCommandAutocompleteResult = 8
    return { status: 200, body: { type: 8, data: { choices: [] } } };
  }
  if (payload?.type === 3) {
    return { status: 200, body: { type: 4, data: { content: 'That button is no longer available.', flags: 64 } } };
  }
  return { status: 200, body: { type: 4, data: { content: 'Something went wrong running that command.', flags: 64 } } };
}

/**
 * Handle one raw HTTP interaction request end to end.
 * @param {object} opts
 * @param {string} opts.rawBody raw request body (utf8)
 * @param {string|undefined} opts.signature X-Signature-Ed25519 header (hex)
 * @param {string|undefined} opts.timestamp X-Signature-Timestamp header
 * @param {string|undefined} opts.publicKey DISCORD_PUBLIC_KEY (hex, from the Developer Portal)
 * @param {import('discord.js').Client} opts.client
 * @param {(interaction: import('discord.js').Interaction) => Promise<void>|void} opts.dispatch
 *   the same dispatch the gateway event listener runs
 * @returns {Promise<{status: number, body: object|null}>}
 */
export async function handleInteractionHttp({ rawBody, signature, timestamp, publicKey, client, dispatch }) {
  if (!publicKey) {
    console.warn('[APEX Bot] /interactions rejected: DISCORD_PUBLIC_KEY is not set on this service.');
    return { status: 401, body: null };
  }
  if (!verifyInteractionSignature({ timestamp, body: rawBody, signature, publicKeyHex: publicKey })) {
    console.warn('[APEX Bot] /interactions rejected: invalid signature.');
    return { status: 401, body: null };
  }
  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: null };
  }
  if (payload?.type === 1) {
    // Endpoint validation PING — must answer 200 + {type:1} for Save to succeed.
    console.log('[APEX Bot] Endpoint validation PING acknowledged.');
    return { status: 200, body: { type: 1 } };
  }
  let interaction;
  try {
    interaction = createInteractionFromPayload(client, payload);
  } catch (err) {
    console.error('[APEX Bot] Failed to build HTTP interaction:', err.message);
    return fallbackResponse(payload);
  }
  if (!interaction) {
    return { status: 200, body: { type: 4, data: { content: 'Unsupported interaction type.', flags: 64 } } };
  }
  try {
    await dispatch(interaction);
  } catch (err) {
    console.error('[APEX Bot] Interaction error:', err.message);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Something went wrong running that command.', ephemeral: true }).catch(() => {});
    }
  }
  if (interaction.replied || interaction.deferred || interaction.responded === true) {
    // Answered via POST /interactions/{id}/{token}/callback -> original request gets 202, no body.
    return { status: 202, body: null };
  }
  // Handler produced no response (stale button, unknown path) — answer inline so Discord never times out.
  console.warn('[APEX Bot] HTTP interaction was not answered by the handler; sending fallback response.');
  return fallbackResponse(payload);
}
