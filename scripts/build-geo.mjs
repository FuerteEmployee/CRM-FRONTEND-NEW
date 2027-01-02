// Builds small location files for the Country > State > City pickers from the
// country-state-city package, so the browser never downloads its 8.6 MB bundle:
//   public/geo/countries.json       [{ n: name, c: ISO2, s: [[stateName, stateCode], ...] }]
//   public/geo/cities/<ISO2>.json   { "<stateCode>": [cityName, ...] }
// Re-run after upgrading country-state-city:  node scripts/build-geo.mjs
import fs from "fs";
import path from "path";
import { Country, State, City } from "country-state-city";

const out = path.resolve("public/geo");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "cities"), { recursive: true });

const byName = (a, b) => a.localeCompare(b);
const countries = Country.getAllCountries().map((c) => ({
  n: c.name,
  c: c.isoCode,
  s: State.getStatesOfCountry(c.isoCode).map((s) => [s.name, s.isoCode]).sort((a, b) => byName(a[0], b[0])),
}));
fs.writeFileSync(path.join(out, "countries.json"), JSON.stringify(countries));

let files = 0;
for (const c of countries) {
  const map = {};
  for (const city of City.getCitiesOfCountry(c.c) || []) {
    (map[city.stateCode || ""] ||= new Set()).add(city.name);
  }
  const obj = Object.fromEntries(Object.entries(map).map(([k, v]) => [k, [...v].sort(byName)]));
  if (Object.keys(obj).length) {
    fs.writeFileSync(path.join(out, "cities", `${c.c}.json`), JSON.stringify(obj));
    files++;
  }
}
console.log(`countries: ${countries.length}, city files: ${files}`);
