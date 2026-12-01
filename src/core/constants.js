export const PALETTE = {
  parchment: 0xf1e4c3,
  parchmentDark: 0xd8c392,
  brown: 0x5a3a22,
  brownDark: 0x3a2415,
  gold: 0xd4a73a,
  violet: 0x7b4bc4,
  violetDark: 0x3d2466,
  ink: 0x14101a
};

export const SAVE_SCENES = {
  INTRO: 'IntroScene',
  NEXUS: 'NexusScene',
  REALM1: 'Realm1Scene'
};

export const realmScene = (id) => `Realm${id}Scene`;

export const hexToNumber = (hex) => parseInt(hex.slice(1), 16);
