'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface AutocompleteOption {
  id: string;
  label: string;
}

interface ItemAutocompleteProps {
  options: AutocompleteOption[];
  value: string;
  onChange: (id: string, label: string) => void;
  placeholder?: string;
  required?: boolean;
}

export function ItemAutocomplete({
  options,
  value,
  onChange,
  placeholder = 'Search item...',
  required = false,
}: ItemAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!value) {
      setQuery('');
      return;
    }
    const found = options.find((o) => o.id === value);
    if (found) setQuery(found.label);
  }, [value, options]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const q = query.trim().toLowerCase();
  const matches = options
    .filter((o) => !q || o.label.toLowerCase().includes(q))
    .slice(0, 150);

  return (
    <div ref={wrapRef} className="relative w-full">
      <input
        type="text"
        className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm focus:outline-none focus:border-blue-500"
        value={query}
        placeholder={placeholder}
        required={required && !value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          onChange('', '');
          setOpen(true);
        }}
      />
      {open && (
        <ul className="absolute left-0 right-0 top-full mt-0.5 z-50 max-h-60 overflow-y-auto bg-white border border-slate-300 rounded shadow-lg text-sm">
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-slate-400 italic">No matching item found</li>
          ) : (
            matches.map((item) => (
              <li
                key={item.id}
                className="px-3 py-2 cursor-pointer hover:bg-sky-50 hover:text-sky-700 border-b border-slate-100 last:border-b-0"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setQuery(item.label);
                  onChange(item.id, item.label);
                  setOpen(false);
                }}
              >
                {item.label}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
