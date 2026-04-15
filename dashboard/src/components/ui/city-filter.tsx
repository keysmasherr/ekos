"use client";

interface CityFilterProps {
  cities: Array<{ id: string; name: string }>;
  selected: string | null;
  onChange: (cityId: string | null) => void;
}

export function CityFilter({ cities, selected, onChange }: CityFilterProps) {
  return (
    <select
      value={selected ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="rounded border px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <option value="">All Cities</option>
      {cities.map((c) => (
        <option key={c.id} value={c.id}>{c.name}</option>
      ))}
    </select>
  );
}
