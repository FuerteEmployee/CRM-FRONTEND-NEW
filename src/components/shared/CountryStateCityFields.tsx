import { useEffect, useMemo, useState } from "react";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { tr } from "@/lib/i18nText";

// Linked Country → State → City pickers backed by the country-state-city
// dataset (~250 countries, their states and cities). The dataset is large, so
// it is loaded with a dynamic import() the first time a form shows these
// fields and never sits in the first page load. Values are stored as plain
// names (e.g. "India", "Gujarat", "Rajkot"), same as before. A name that is
// not in the list (old data, a small town) stays selectable, and the user can
// type their own with "Use …".

type Geo = typeof import("country-state-city");
let geoPromise: Promise<Geo> | null = null;
const loadGeo = () => (geoPromise ||= import("country-state-city"));

const useGeo = () => {
  const [geo, setGeo] = useState<Geo | null>(null);
  useEffect(() => {
    let alive = true;
    loadGeo().then((g) => alive && setGeo(g)).catch(() => { /* fields still accept typed text */ });
    return () => { alive = false; };
  }, []);
  return geo;
};

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const toOptions = (names: string[], current?: string) => {
  const list = Array.from(new Set(names)).sort((a, b) => a.localeCompare(b));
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
}

export function CountryStateCityFields({
  country,
  state,
  city,
  onChange,
  fields = ["country", "state", "city"],
  disabled,
}: Props) {
  const geo = useGeo();

  const countryRow = useMemo(
    () => (geo && country ? geo.Country.getAllCountries().find((c) => same(c.name, country)) : undefined),
    [geo, country]
  );
  const states = useMemo(
    () => (geo && countryRow ? geo.State.getStatesOfCountry(countryRow.isoCode) : []),
    [geo, countryRow]
  );
  const stateRow = useMemo(() => states.find((s) => same(s.name, state)), [states, state]);

  const countryOptions = useMemo(
    () => toOptions(geo ? geo.Country.getAllCountries().map((c) => c.name) : [], country),
    [geo, country]
  );
  const stateOptions = useMemo(() => toOptions(states.map((s) => s.name), state), [states, state]);
  const cityOptions = useMemo(() => {
    if (!geo || !countryRow) return toOptions([], city);
    const rows = stateRow
      ? geo.City.getCitiesOfState(countryRow.isoCode, stateRow.isoCode)
      : states.length === 0
        ? geo.City.getCitiesOfCountry(countryRow.isoCode) || []
        : [];
    return toOptions(rows.map((c) => c.name), city);
  }, [geo, countryRow, stateRow, states.length, city]);

  // Changing the country clears a state/city that does not belong to it;
  // changing the state clears a city that does not belong to it.
  const pickCountry = (val: string) => {
    if (same(val, country)) return onChange({ country: val });
    let keepState = false;
    if (geo && state) {
      const c = geo.Country.getAllCountries().find((x) => same(x.name, val));
      keepState = !!c && geo.State.getStatesOfCountry(c.isoCode).some((s) => same(s.name, state));
    }
    onChange(keepState ? { country: val } : { country: val, state: "", city: "" });
  };
  const pickState = (val: string) => {
    if (same(val, state)) return onChange({ state: val });
    let keepCity = false;
    if (geo && countryRow && city) {
      const s = states.find((x) => same(x.name, val));
      keepCity = !!s && geo.City.getCitiesOfState(countryRow.isoCode, s.isoCode).some((c) => same(c.name, city));
    }
    onChange(keepCity ? { state: val } : { state: val, city: "" });
  };

  const blocks = {
    country: (
      <div className="space-y-2" key="country">
        <Label>{tr("Country")}</Label>
        <SearchableSelect
          allowCustom
          disabled={disabled}
          options={countryOptions}
          placeholder={geo ? tr("Select country") : tr("Loading…")}
          value={country || ""}
          onValueChange={pickCountry}
        />
      </div>
    ),
    state: (
      <div className="space-y-2" key="state">
        <Label>{tr("State")}</Label>
        <SearchableSelect
          allowCustom
          disabled={disabled}
          options={stateOptions}
          placeholder={country ? tr("Select state") : tr("Select a country first")}
          value={state || ""}
          onValueChange={pickState}
        />
      </div>
    ),
    city: (
      <div className="space-y-2" key="city">
        <Label>{tr("City")}</Label>
        <SearchableSelect
          allowCustom
          disabled={disabled}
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
