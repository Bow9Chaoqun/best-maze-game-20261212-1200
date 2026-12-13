// The five floors of the descent. Each floor is wider, darker and meaner:
// more spike traps, faster oil burn, and a longer walk to the brass key.

export const LEVELS = [
  { name: "The Gatehouse Cellar", cols: 11, rows: 9,  oil: 100, burn: 0.85, traps: 2,  coins: 8,  flasks: 2, braid: 0.10, tint: "#2c4a63" },
  { name: "Flooded Galleries",    cols: 13, rows: 10, oil: 100, burn: 1.00, traps: 4,  coins: 10, flasks: 2, braid: 0.12, tint: "#274b52" },
  { name: "The Chalk Warrens",    cols: 15, rows: 11, oil: 105, burn: 1.12, traps: 6,  coins: 12, flasks: 3, braid: 0.14, tint: "#3a3f63" },
  { name: "Ember Vaults",         cols: 17, rows: 12, oil: 110, burn: 1.25, traps: 9,  coins: 14, flasks: 3, braid: 0.15, tint: "#54383c" },
  { name: "The Sunken Door",      cols: 19, rows: 13, oil: 115, burn: 1.38, traps: 12, coins: 16, flasks: 4, braid: 0.16, tint: "#46325e" },
];

export const SCORE = {
  coin: 50,
  flask: 15,
  key: 200,
  floorClear: 500,
  oilBonusPerPoint: 4,   // leftover oil converts to score at the door
  trapPenalty: 40,
};

export const TOOLS = {
  pulseOilCost: 4,       // a compass pulse burns a splash of oil
  pulseCooldown: 6,      // seconds between pulses
  pulseReveal: 2.6,      // seconds the true route glows
  chalkLimit: 24,        // marks you can leave per floor
  trapOilLoss: 11,
  flaskOilGain: 34,
};

export function levelConfig(index) {
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}
