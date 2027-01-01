// Everything about the business is here. Money is in ngwee (100 = K1).
export const SHOP = {
  name: "Isla Water", zone: "Africa/Lusaka", days: [1, 2, 3, 4, 5, 6], office: [7, 17], most: 20, ahead: 7, places: 8,
  parts: { morning: { from: 8, to: 12, close: 7 }, afternoon: { from: 13, to: 17, close: 12 } },
  products: { refill: { one: "refill", many: "refills", about: "20 litres, we swap your empty bottle", price: 3500 }, bottle: { one: "new bottle", many: "new bottles", about: "20 litres with a new bottle", price: 15000 }, pump: { one: "hand pump", many: "hand pumps", about: "fits every 20 litre bottle", price: 18000 } },
  areas: { "Town centre": { fee: 1000, words: /\b(town|cent(re|er)|cbd)\b/ }, Riverside: { fee: 2000, words: /\briverside\b/ }, Parklands: { fee: 2000, words: /\bparklands?\b/ }, Hillview: { fee: 3000, words: /\bhill ?view\b/ } },
};
export const money = (n) => `K${n % 100 ? (n / 100).toFixed(2) : n / 100}`;
