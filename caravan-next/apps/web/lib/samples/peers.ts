/**
 * Sample international students for the connection module (Dec 14, 2026): students in the U.S. (F-1 / J-1, incoming or
 * current) and students abroad (exchange, study abroad, alumni). Every profile is made up and labelled Sample outside the
 * preview. Privacy (student-privacy-and-clarity): first names only, city-level places, no contact details.
 */
export type Region = 'us' | 'abroad';

export interface Peer {
  id: string;
  name: string;
  flag: string;
  /** Home country. */
  home: string;
  /** Where they are now: city and region. */
  city: string;
  country: string;
  region: Region;
  university: string;
  major: string;
  /** F-1, J-1, Exchange, Study abroad, Alumni, Incoming. */
  status: string;
  languages: string[];
  interests: string[];
  /** One line: what they can help with. */
  helps: string;
}

export const PEERS: Peer[] = [
  { id: 'p-aarav', name: 'Aarav', flag: '🇮🇳', home: 'India', city: 'Atlanta', country: 'United States', region: 'us', university: 'Georgia Tech', major: 'Computer Science', status: 'F-1', languages: ['Hindi', 'English'], interests: ['cricket', 'hackathons', 'cooking'], helps: 'OPT timelines and first-week errands' },
  { id: 'p-chiamaka', name: 'Chiamaka', flag: '🇳🇬', home: 'Nigeria', city: 'Atlanta', country: 'United States', region: 'us', university: 'Emory', major: 'Health', status: 'F-1', languages: ['Igbo', 'English'], interests: ['choir', 'public health', 'jollof nights'], helps: 'Finding a church choir and student health insurance' },
  { id: 'p-mei', name: 'Mei', flag: '🇨🇳', home: 'China', city: 'Atlanta', country: 'United States', region: 'us', university: 'Georgia State', major: 'Data Science', status: 'Incoming', languages: ['Mandarin', 'English'], interests: ['bubble tea', 'badminton', 'photography'], helps: 'Shared housing near MARTA' },
  { id: 'p-lucas', name: 'Lucas', flag: '🇧🇷', home: 'Brazil', city: 'New York', country: 'United States', region: 'us', university: 'NYU', major: 'Business', status: 'F-1', languages: ['Portuguese', 'Spanish', 'English'], interests: ['football', 'startups', 'samba'], helps: 'Spring subleases in Brooklyn' },
  { id: 'p-jiwoo', name: 'Ji-woo', flag: '🇰🇷', home: 'South Korea', city: 'Boston', country: 'United States', region: 'us', university: 'Northeastern', major: 'Engineering', status: 'J-1', languages: ['Korean', 'English'], interests: ['k-pop dance', 'robotics', 'hiking'], helps: 'Co-op search and winter gear' },
  { id: 'p-fatima', name: 'Fatima', flag: '🇵🇰', home: 'Pakistan', city: 'Chicago', country: 'United States', region: 'us', university: 'UChicago', major: 'Economics', status: 'F-1', languages: ['Urdu', 'Punjabi', 'English'], interests: ['debate', 'chai', 'Eid potlucks'], helps: 'Halal groceries and quiet study spots' },
  { id: 'p-diego', name: 'Diego', flag: '🇲🇽', home: 'Mexico', city: 'Austin', country: 'United States', region: 'us', university: 'UT Austin', major: 'Computer Science', status: 'F-1', languages: ['Spanish', 'English'], interests: ['tacos', 'gaming', 'climbing'], helps: 'Language exchange (Spanish ↔ English)' },
  { id: 'p-amara', name: 'Amara', flag: '🇬🇭', home: 'Ghana', city: 'Seattle', country: 'United States', region: 'us', university: 'University of Washington', major: 'Design', status: 'Incoming', languages: ['Twi', 'English'], interests: ['afrobeats', 'illustration', 'markets'], helps: 'Arriving in January: let’s compare checklists' },
  { id: 'p-priya', name: 'Priya', flag: '🇮🇳', home: 'India', city: 'London', country: 'United Kingdom', region: 'abroad', university: 'UCL', major: 'Data Science', status: 'Study abroad', languages: ['Tamil', 'Hindi', 'English'], interests: ['Diwali nights', 'theatre', 'running'], helps: 'Graduate route visa and London housing' },
  { id: 'p-emma', name: 'Emma', flag: '🇺🇸', home: 'United States', city: 'London', country: 'United Kingdom', region: 'abroad', university: 'LSE', major: 'Economics', status: 'Exchange', languages: ['English', 'French'], interests: ['museums', 'rowing', 'podcasts'], helps: 'Semester exchange from a U.S. campus' },
  { id: 'p-tobi', name: 'Tobi', flag: '🇳🇬', home: 'Nigeria', city: 'Toronto', country: 'Canada', region: 'abroad', university: 'University of Toronto', major: 'Engineering', status: 'Alumni', languages: ['Yoruba', 'English'], interests: ['startups', 'basketball', 'mentoring'], helps: 'Mentoring new arrivals in Canada' },
  { id: 'p-hana', name: 'Hana', flag: '🇯🇵', home: 'Japan', city: 'Berlin', country: 'Germany', region: 'abroad', university: 'TU Munich', major: 'Engineering', status: 'Exchange', languages: ['Japanese', 'German', 'English'], interests: ['techno', 'cycling', 'ramen'], helps: 'Studying in Germany in English' },
  { id: 'p-sofia', name: 'Sofía', flag: '🇨🇴', home: 'Colombia', city: 'Madrid', country: 'Spain', region: 'abroad', university: 'Universidad Complutense', major: 'Law', status: 'Study abroad', languages: ['Spanish', 'English'], interests: ['salsa', 'film', 'tapas tours'], helps: 'Spanish language partner' },
  { id: 'p-minjun', name: 'Min-jun', flag: '🇰🇷', home: 'South Korea', city: 'Seoul', country: 'South Korea', region: 'abroad', university: 'Yonsei', major: 'Business', status: 'Incoming', languages: ['Korean', 'English'], interests: ['k-pop', 'basketball', 'cafés'], helps: 'Heading to Boston in the fall' },
  { id: 'p-wei', name: 'Wei', flag: '🇸🇬', home: 'Singapore', city: 'Singapore', country: 'Singapore', region: 'abroad', university: 'NUS', major: 'Computer Science', status: 'Alumni', languages: ['Mandarin', 'English', 'Malay'], interests: ['hawker food', 'AI', 'sailing'], helps: 'Global alumni network in Asia' },
  { id: 'p-layla', name: 'Layla', flag: '🇱🇧', home: 'Lebanon', city: 'Paris', country: 'France', region: 'abroad', university: 'Sciences Po', major: 'Economics', status: 'Exchange', languages: ['Arabic', 'French', 'English'], interests: ['poetry', 'Ramadan iftars', 'jazz'], helps: 'Arabic or French conversation' },
];
