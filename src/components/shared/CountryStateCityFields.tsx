import { useEffect, useMemo, useState } from "react";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { tr } from "@/lib/i18nText";

// Linked Country → State → City pickers. Data comes from small JSON files in
// public/geo (built from the country-state-city package by
// scripts/build-geo.mjs): countries.json (all countries + their states) loads
// once; a country's cities load only when that country is picked. Values are
// stored as plain names (e.g. "India", "Gujarat", "Rajkot"). A name that is
// not in the list (old data, a small town) stays selectable, and the user can
// type their own with "Use …". India is listed first.

type GeoCountry = { n: string; c: string; s: [string, string][] };
type CityMap = Record<string, string[]>;

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
let countriesPromise: Promise<GeoCountry[]> | null = null;
const loadCountries = () =>
  (countriesPromise ||= fetch(`${BASE}geo/countries.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .catch((e) => { countriesPromise = null; throw e; }));
const cityCache = new Map<string, Promise<CityMap>>();
const loadCities = (iso: string) => {
  if (!cityCache.has(iso)) {
    cityCache.set(iso, fetch(`${BASE}geo/cities/${iso}.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => { cityCache.delete(iso); return {}; }));
  }
  return cityCache.get(iso)!;
};

const useCountries = () => {
  const [list, setList] = useState<GeoCountry[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadCountries().then((l) => alive && setList(l)).catch(() => alive && setList([]));
    return () => { alive = false; };
  }, []);
  return list;
};

const useCities = (iso?: string) => {
  const [map, setMap] = useState<CityMap>({});
  useEffect(() => {
    if (!iso) { setMap({}); return; }
    let alive = true;
    loadCities(iso).then((m) => alive && setMap(m));
    return () => { alive = false; };
  }, [iso]);
  return map;
};

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const toOptions = (names: string[], current?: string, first?: string) => {
  const list = Array.from(new Set(names)).sort((a, b) =>
    first ? Number(b === first) - Number(a === first) || a.localeCompare(b) : a.localeCompare(b));
  if (current && !list.some((n) => same(n, current))) list.unshift(current);
  return list.map((n) => ({ label: n, value: n }));
};

export interface LocationValue {
  country?: string;
  state?: string;
  city?: string;
}

interface Props extends LocationValue {
  onChange: (patch: LocationValue) => void;
  /** Which fields to render and in what order (parent grid controls layout). */
  fields?: ("country" | "state" | "city")[];
  disabled?: boolean;
  /** Extra classes so the fields match the form they sit in. */
  labelClassName?: string;
  triggerClassName?: string;
}

export function CountryStateCityFields({
  country,
  state,
  city,
  onChange,
  fields = ["country", "state", "city"],
  disabled,
  labelClassName,
  triggerClassName,
}: Props) {
  const countries = useCountries();
  const loading = countries === null;
  const countryRow = useMemo(() => (countries && country ? countries.find((c) => same(c.n, country)) : undefined), [countries, country]);
  const states = countryRow?.s || [];
  const stateRow = useMemo(() => states.find((st) => same(st[0], state)), [states, state]);
  const cityMap = useCities(countryRow?.c);

  const countryOptions = useMemo(() => toOptions((countries || []).map((c) => c.n), country, "India"), [countries, country]);
  const stateOptions = useMemo(() => toOptions(states.map((st) => st[0]), state), [states, state]);
  const cityOptions = useMemo(() => {
    const names = stateRow ? cityMap[stateRow[1]] || [] : states.length === 0 ? Object.values(cityMap).flat() : [];
    return toOptions(names, city);
  }, [cityMap, stateRow, states.length, city]);

  // Changing the country clears a state/city that does not belong to it;
  // changing the state clears a city that does not belong to it.
  const pickCountry = (val: string) => {
    if (same(val, country)) return onChange({ country: val });
    const next = countries?.find((c) => same(c.n, val));
    const keepState = !!next && !!state && next.s.some((st) => same(st[0], state));
    onChange(keepState ? { country: val } : { country: val, state: "", city: "" });
  };
  const pickState = (val: string) => {
    if (same(val, state)) return onChange({ state: val });
    const next = states.find((st) => same(st[0], val));
    const keepCity = !!next && !!city && (cityMap[next[1]] || []).some((c) => same(c, city));
    onChange(keepCity ? { state: val } : { state: val, city: "" });
  };

  const blocks = {
    country: (
      <div className="space-y-2" key="country">
        <Label className={labelClassName}>{tr("Country")}</Label>
        <SearchableSelect
          allowCustom
          disabled={disabled}
          className={triggerClassName}
          options={countryOptions}
          placeholder={loading ? tr("Loading…") : tr("Select country")}
          value={country || ""}
          onValueChange={pickCountry}
        />
      </div>
    ),
    state: (
      <div className="space-y-2" key="state">
        <Label className={labelClassName}>{tr("State")}</Label>
        <SearchableSelect
          allowCustom
          disabled={disabled}
          className={triggerClassName}
          options={stateOptions}
          placeholder={country ? tr("Select state") : tr("Select a country first")}
          value={state || ""}
          onValueChange={pickState}
        />
      </div>
    ),
    city: (
      <div className="space-y-2" key="city">
        <Label className={labelClassName}>{tr("City")}</Label>
        <SearchableSelect
          allowCustom
          disabled={disabled}
          className={triggerClassName}
          options={cityOptions}
          placeholder={state || (countryRow && states.length === 0) ? tr("Select city") : tr("Select a state first")}
          value={city || ""}
          onValueChange={(val: string) => onChange({ city: val })}
        />
      </div>
    ),
  };

  return <>{fields.map((f) => blocks[f])}</>;
}
