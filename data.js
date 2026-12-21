/* Everything that changes often lives in this one file.
   Edit a value, save, push. Nothing else needs touching. */
window.SITE = {
  running: {
    updated: "",             // e.g. "Dec 21, 2026"
    milesThisWeek: null,     // number, or null to hide
    lastRun: null,           // e.g. "5.2 mi at 8:41/mi"
    longestThisYear: null,   // e.g. "10.1 mi"
    paceSecondsPerMile: 540, // drives how fast the runner laps the track
    week: [0, 0, 0, 0, 0, 0, 0], // miles Mon..Sun, drawn as columns in the infield
    marathon: "2027"
  },
  films: ["Interstellar", "Inception", "Yeh Jawaani Hai Deewani", "The Odyssey"],
  cubeBest: 26.243,
  countries: 14,
  states: 20,
  // Globe pins: [name, longitude, latitude]. The first one is home.
  places: [
    ["Austin", -97.74, 30.27],
    ["Alaska", -149.9, 61.2], ["Las Vegas", -115.14, 36.17], ["Hawaii", -157.86, 21.31], ["Michigan", -83.05, 42.33],
    ["New York", -74.0, 40.71], ["New Jersey", -74.45, 40.06], ["Virginia", -77.05, 38.8], ["Boston", -71.06, 42.36],
    ["The Carolinas", -79.93, 32.78], ["Florida", -80.19, 25.76], ["Toronto", -79.38, 43.65], ["Puerto Rico", -66.1, 18.47],
    ["St. Thomas", -64.93, 18.34], ["St. John", -64.74, 18.33], ["St. Croix", -64.75, 17.73], ["Tortola", -64.62, 18.43],
    ["The Bahamas", -77.35, 25.05], ["Cancún", -86.85, 21.16], ["Honduras", -86.53, 16.32], ["Costa Rica", -84.09, 9.93],
    ["Lisbon", -9.14, 38.72], ["Madrid", -3.7, 40.42], ["Barcelona", 2.17, 41.39], ["Paris", 2.35, 48.86],
    ["Amsterdam", 4.9, 52.37], ["Rome", 12.5, 41.9], ["Athens", 23.73, 37.98], ["Dubai", 55.27, 25.2], ["New Delhi", 77.21, 28.61]
  ]
};
