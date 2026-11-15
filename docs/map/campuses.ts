/**
 * Campus anchors for CaravanMapView (Nov 11, 2026).
 * A campus anchor is the point the map is scoped around, plus the student housing that must sit inside the starting view.
 * Housing locations: OpenStreetMap (buildings tagged as dormitories on campus, plus the apartment-style halls by name),
 * looked up once via the Overpass API on Nov 11, 2026. OpenStreetMap data is © OpenStreetMap contributors, ODbL.
 * Add a school by adding another CampusAnchor; the map works out its coverage radius from the housing list.
 */
export interface LatLng { lat: number; lng: number }
export interface HousingSpot extends LatLng { name: string }
export interface CampusAnchor {
  id: string;
  name: string;
  short: string;
  center: LatLng;               // the campus core: where the map opens and "Back to campus" returns
  housing: HousingSpot[];       // residence halls and official housing: always inside the starting view
  baseRadiusMiles?: number;     // the starting view covers at least this radius (default 1.5)
}

export const GEORGIA_TECH: CampusAnchor = {
  id: 'gatech',
  name: 'Georgia Institute of Technology',
  short: 'Georgia Tech',
  center: { lat: 33.7756, lng: -84.3963 },
  baseRadiusMiles: 1.5,
  housing: [
    { name: "Armstrong Residence Hall", lat: 33.77916, lng: -84.40359 },
    { name: "Arthur Hanson Residence Hall", lat: 33.77420, lng: -84.39093 },
    { name: "Caldwell Residence Hall", lat: 33.77891, lng: -84.40442 },
    { name: "Center Street Apartments", lat: 33.78006, lng: -84.40206 },
    { name: "Clark Howell Residence Hall", lat: 33.77212, lng: -84.39098 },
    { name: "Donigan Dean Towers Residence Hall", lat: 33.77343, lng: -84.39099 },
    { name: "Eighth Street Apartments East", lat: 33.78016, lng: -84.40460 },
    { name: "Eighth Street Apartments South", lat: 33.77993, lng: -84.40513 },
    { name: "Eighth Street Apartments West", lat: 33.78016, lng: -84.40555 },
    { name: "Floyd Field Residence Hall", lat: 33.77421, lng: -84.39165 },
    { name: "Folk Residence Hall", lat: 33.77891, lng: -84.40485 },
    { name: "Fulmer Residence Hall", lat: 33.77863, lng: -84.40388 },
    { name: "George W. and Irene K. Woodruff Residence Hall North", lat: 33.77937, lng: -84.40656 },
    { name: "George W. and Irene K. Woodruff Residence Hall South", lat: 33.77885, lng: -84.40654 },
    { name: "Graduate Living Center", lat: 33.78201, lng: -84.39667 },
    { name: "Harold E. Montag Residence Hall", lat: 33.77786, lng: -84.40391 },
    { name: "Harris Residence Hall", lat: 33.77208, lng: -84.39165 },
    { name: "Harrison Residence Hall", lat: 33.77276, lng: -84.39101 },
    { name: "Hayes and Gray Houses", lat: 33.77485, lng: -84.39159 },
    { name: "Hefner Residence Hall", lat: 33.77915, lng: -84.40394 },
    { name: "Isaac Stiles Hopkins Residence Hall", lat: 33.77407, lng: -84.39129 },
    { name: "Jack C. Stein and Goldin Houses", lat: 33.77531, lng: -84.39159 },
    { name: "John M. Smith Residence Hall", lat: 33.77169, lng: -84.39126 },
    { name: "John Patrick Crecine Apartments", lat: 33.78011, lng: -84.40356 },
    { name: "Josiah Cloudman Residence Hall", lat: 33.77283, lng: -84.39161 },
    { name: "Julis L. Brown Residence Hall", lat: 33.77168, lng: -84.39182 },
    { name: "Kenneth Gordon Matheson Residence Hall", lat: 33.77452, lng: -84.39155 },
    { name: "Louise M. Fitten Hall", lat: 33.77823, lng: -84.40372 },
    { name: "Nelson-Shell Residence Hall", lat: 33.77814, lng: -84.40542 },
    { name: "North Avenue Apartments East", lat: 33.76948, lng: -84.39094 },
    { name: "North Avenue Apartments North", lat: 33.77063, lng: -84.39121 },
    { name: "North Avenue Apartments South", lat: 33.76944, lng: -84.39155 },
    { name: "North Avenue Apartments West", lat: 33.77058, lng: -84.39184 },
    { name: "Perry Residence Hall", lat: 33.77449, lng: -84.39105 },
    { name: "Tenth and Home", lat: 33.78244, lng: -84.39591 },
    { name: "William H. Glenn Residence Hall", lat: 33.77342, lng: -84.39161 },
    { name: "William R. and Jeanette S. Maulding Residence Hall", lat: 33.77698, lng: -84.40554 },
    { name: "Y. Frank Freeman Residence Hall", lat: 33.77756, lng: -84.40393 },
    { name: "Zbar Residence Hall", lat: 33.77751, lng: -84.40480 },
  ],
};
