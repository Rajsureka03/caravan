'use client';
import { useEffect, useRef, useState } from 'react';
import { lib } from '@/lib/maps/loader';
import { mapStore, type Pin } from '@/lib/maps/store';

type AnyObj = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- Google Maps objects

/**
 * Jump to any place: Google's PlaceAutocompleteElement (Places API (New)). Picking a suggestion fetches its name,
 * address, location and viewport, drops a pin and fits the map to it. Hidden when Google's places can't load.
 */
export function PlaceSearch() {
  const host = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    let dead = false, el: AnyObj = null;
    (async () => {
      try {
        const places = await lib<AnyObj>('places');
        if (dead || !host.current) return;
        const u = mapStore.get().user;
        el = new places.PlaceAutocompleteElement({ includedRegionCodes: ['us'], locationBias: { center: { lat: u.lat, lng: u.lng }, radius: 30000 } });
        el.setAttribute('placeholder', 'Search for a place');
        el.setAttribute('aria-label', 'Search for a place on the map');
        el.addEventListener('gmp-select', async (ev: AnyObj) => {
          try {
            const place = ev.placePrediction.toPlace();
            await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location', 'viewport'] });
            if (!place.location) return;
            const pin: Pin = { id: `ac-${place.id}`, kind: 'result', label: place.displayName ?? 'Place', sub: place.formattedAddress ?? undefined, lat: place.location.lat(), lng: place.location.lng() };
            mapStore.setPins('search', [pin]);
            if (place.viewport) mapStore.fit(place.viewport.toJSON(), pin.id); else mapStore.focus(pin, 16, pin.id);
            mapStore.setDrawer({ title: pin.label });
          } catch { /* a failed lookup leaves the map as it was */ }
        });
        host.current.replaceChildren(el);
      } catch { if (!dead) setOk(false); }
    })();
    return () => { dead = true; el?.remove(); };
  }, []);
  if (!ok) return null;
  return <div ref={host} className="min-h-11 min-w-0 flex-1" />;
}
