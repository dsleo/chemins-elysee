import { years, type Year } from "./ensemble-data";

export function YearSwitch({ year, onChange }: { year: Year; onChange: (year: Year) => void }) {
  return <div className="possibility-controls"><div><span className="possibility-label">Élection</span><div className="year-switch" role="group" aria-label="Choisir une élection">{years.map(y => <button type="button" aria-pressed={year === y} key={y} onClick={() => onChange(y)}>{y}</button>)}</div></div></div>;
}
