import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStarboardEmbed, buildStarboardContent, decodeStarboardMarker } from '../src/starboard.js';

test('starboard embed is Dyno-style: the message only, no footer marker or timestamp', () => {
  const message = {
    id: '555555555555555555',
    content: 'Hello world',
    author: { tag: 'player#1', username: 'player', displayAvatarURL: () => 'https://cdn.example/a.png' },
    url: 'https://discord.com/channels/1/2/3',
    createdTimestamp: 1_700_000_000_000,
  };
  const embed = buildStarboardEmbed(message);
  assert.equal(embed.description, 'Hello world');
  assert.equal(embed.footer, undefined);
  assert.equal(embed.timestamp, undefined);
  assert.equal(embed.author.name, 'player#1');
  assert.equal(embed.image, undefined);
});

test('starboard posts carry an invisible source marker and clean visible content', () => {
  const content = buildStarboardContent(7, '111111111111111111', '555555555555555555');
  assert.equal(content.replace(/[\u200b\u200c]/g, ''), '⭐ **7** <#111111111111111111>');
  assert.equal(decodeStarboardMarker(content), '555555555555555555');
  assert.equal(decodeStarboardMarker('⭐ **7** <#111>'), null);
  assert.equal(decodeStarboardMarker(undefined), null);
});
