import { yearRange } from './constants';
import type { Filters, Genre, Industry, Movie } from './types';

type Seed = [
  title: string, year: number, industry: Industry, genres: Genre[], difficulty: Movie['difficulty'],
  director: string, actor: string, actress: string, story: string, c1: string, c2: string,
];

const SEEDS: Seed[] = [
  // Hollywood
  ['Titanic', 1997, 'hollywood', ['romance', 'drama'], 'easy', 'James Cameron', 'Leonardo DiCaprio', 'Kate Winslet',
    'A penniless artist and a society girl fall in love aboard a huge ship that is sailing into very cold water.', '#1e63d6', '#0a2a66'],
  ['The Dark Knight', 2008, 'hollywood', ['action', 'thriller'], 'easy', 'Christopher Nolan', 'Christian Bale', 'Maggie Gyllenhaal',
    'A masked vigilante faces a painted-faced agent of chaos who wants to watch a city burn.', '#2b2b3d', '#0b0b14'],
  ['Inception', 2010, 'hollywood', ['scifi', 'action', 'thriller'], 'medium', 'Christopher Nolan', 'Leonardo DiCaprio', 'Elliot Page',
    'A team of thieves slips into sleeping minds to plant an idea, dreaming inside dreams inside dreams.', '#3a5a8c', '#10182b'],
  ['Jurassic Park', 1993, 'hollywood', ['scifi', 'action'], 'easy', 'Steven Spielberg', 'Sam Neill', 'Laura Dern',
    'A theme park full of cloned giants goes badly wrong when the fences stop working.', '#2f9e44', '#0c3b1c'],
  ['The Matrix', 1999, 'hollywood', ['scifi', 'action'], 'easy', 'The Wachowskis', 'Keanu Reeves', 'Carrie-Anne Moss',
    'A hacker learns his whole world is a computer simulation and picks a colored pill.', '#10b34a', '#04170c'],
  ['Bridesmaids', 2011, 'hollywood', ['comedy'], 'medium', 'Paul Feig', 'Chris O\'Dowd', 'Kristen Wiig',
    'A woman with a messy life competes to be the best friend of the bride at a chaotic wedding.', '#ff8ac6', '#a8236a'],
  ['Get Out', 2017, 'hollywood', ['horror', 'thriller'], 'medium', 'Jordan Peele', 'Daniel Kaluuya', 'Allison Williams',
    'A weekend visit to meet the in-laws turns deeply unsettling, starting with a cup of tea.', '#5a2d82', '#14061f'],
  ['La La Land', 2016, 'hollywood', ['romance', 'drama', 'comedy'], 'medium', 'Damien Chazelle', 'Ryan Gosling', 'Emma Stone',
    'A jazz pianist and an aspiring actress sing and dance through love and ambition in sunny Los Angeles.', '#ff9d3c', '#5a2a8f'],
  ['Barbie', 2023, 'hollywood', ['comedy'], 'easy', 'Greta Gerwig', 'Ryan Gosling', 'Margot Robbie',
    'A doll living in a perfect pink world leaves for the real one and has an existential crisis.', '#ff4fa3', '#b3126a'],
  ['Oppenheimer', 2023, 'hollywood', ['drama', 'thriller'], 'medium', 'Christopher Nolan', 'Cillian Murphy', 'Emily Blunt',
    'A physicist leads a secret wartime project and then must live with what it unleashed.', '#e0752b', '#1c0d05'],
  // Bollywood
  ['3 Idiots', 2009, 'bollywood', ['comedy', 'drama'], 'easy', 'Rajkumar Hirani', 'Aamir Khan', 'Kareena Kapoor',
    'Three engineering college friends chase excellence, not marks, and go looking for a missing buddy years later.', '#ffb020', '#c2410c'],
  ['Dilwale Dulhania Le Jayenge', 1995, 'bollywood', ['romance', 'drama'], 'easy', 'Aditya Chopra', 'Shah Rukh Khan', 'Kajol',
    'Two young travelers fall in love across Europe, but her stern father has promised her to another man.', '#f9c846', '#d1457a'],
  ['Sholay', 1975, 'bollywood', ['action', 'drama'], 'medium', 'Ramesh Sippy', 'Dharmendra', 'Hema Malini',
    'Two petty crooks are hired by a retired policeman to catch a ruthless dacoit in a dusty village.', '#d9822b', '#5c2a0b'],
  ['Kahaani', 2012, 'bollywood', ['thriller', 'drama'], 'hard', 'Sujoy Ghosh', 'Nawazuddin Siddiqui', 'Vidya Balan',
    'A pregnant woman arrives in Kolkata searching for her missing husband and nobody has heard of him.', '#e0342c', '#2b0a0a'],
  ['Zindagi Na Milegi Dobara', 2011, 'bollywood', ['comedy', 'drama', 'romance'], 'medium', 'Zoya Akhtar', 'Hrithik Roshan', 'Katrina Kaif',
    'Three friends take a bachelor road trip across Spain and tick off adventures they feared.', '#2fb7ff', '#ff8a3d'],
  ['Pathaan', 2023, 'bollywood', ['action', 'thriller'], 'medium', 'Siddharth Anand', 'Shah Rukh Khan', 'Deepika Padukone',
    'An exiled secret agent returns to stop a private army from striking his homeland.', '#1d4ed8', '#111827'],
  // South Indian
  ['Baahubali: The Beginning', 2015, 'south', ['action', 'drama'], 'easy', 'S. S. Rajamouli', 'Prabhas', 'Anushka Shetty',
    'A village boy climbs a giant waterfall and discovers he belongs to a royal bloodline in a kingdom at war.', '#f59e0b', '#7c2d12'],
  ['RRR', 2022, 'south', ['action', 'drama'], 'easy', 'S. S. Rajamouli', 'N. T. Rama Rao Jr.', 'Alia Bhatt',
    'Two fierce revolutionaries from different worlds become unlikely friends in the days of the British Raj.', '#ef4444', '#1d4ed8'],
  ['KGF: Chapter 1', 2018, 'south', ['action', 'drama'], 'medium', 'Prashanth Neel', 'Yash', 'Srinidhi Shetty',
    'A poor boy from Bombay rises through the gold-mine underworld to become its feared ruler.', '#fbbf24', '#1c1917'],
  ['Premam', 2015, 'south', ['romance', 'drama', 'comedy'], 'hard', 'Alphonse Puthren', 'Nivin Pauly', 'Sai Pallavi',
    'A man falls in love three times, in school, in college and as an adult, with a teacher among them.', '#34d399', '#065f46'],
  ['Enthiran', 2010, 'south', ['scifi', 'action'], 'medium', 'Shankar', 'Rajinikanth', 'Aishwarya Rai',
    'A scientist builds a humanoid robot that develops feelings and goes seriously rogue.', '#38bdf8', '#312e81'],
  // Other Indian regional
  ['Pather Panchali', 1955, 'regional', ['drama'], 'hard', 'Satyajit Ray', 'Kanu Bannerjee', 'Karuna Banerjee',
    'A poor Bengali family and their young son growing up in a village, chasing a train across fields of kash flowers.', '#a3a3a3', '#262626'],
  ['Sairat', 2016, 'regional', ['romance', 'drama'], 'hard', 'Nagraj Manjule', 'Akash Thosar', 'Rinku Rajguru',
    'A fisherman\'s son and a landlord\'s daughter run away together, crossing every line society drew.', '#22c55e', '#9a3412'],
  // International
  ['Parasite', 2019, 'international', ['thriller', 'drama', 'comedy'], 'medium', 'Bong Joon-ho', 'Song Kang-ho', 'Cho Yeo-jeong',
    'A poor family slowly worms its way into the jobs of a wealthy household, with a secret in the basement.', '#65a30d', '#14532d'],
  ['Amélie', 2001, 'international', ['romance', 'comedy'], 'hard', 'Jean-Pierre Jeunet', 'Mathieu Kassovitz', 'Audrey Tautou',
    'A shy Parisian waitress secretly arranges small acts of kindness for the people around her.', '#dc2626', '#14532d'],
  ['Train to Busan', 2016, 'international', ['horror', 'action', 'thriller'], 'medium', 'Yeon Sang-ho', 'Gong Yoo', 'Jung Yu-mi',
    'A father and daughter fight to survive on a speeding train as a deadly outbreak spreads between carriages.', '#b91c1c', '#0f172a'],
];

export const MOVIES: Movie[] = SEEDS.map(([title, year, industry, genres, difficulty, director, actor, actress, story, c1, c2], i) => ({
  id: `m${i}`,
  title, year, industry, genres, difficulty, director, actor, actress,
  cast: [actor, actress],
  overview: story,
  story,
  tagline: genres.map((g) => g[0].toUpperCase() + g.slice(1)).join(' · '),
  rating: Math.round((7 + ((i * 7) % 20) / 10) * 10) / 10, // placeholder until TMDB
  runtime: 100 + ((i * 13) % 60),
  colors: [c1, c2],
}));

export function firstWord(title: string): string {
  return title.split(/\s+/)[0].replace(/[:,]/g, '');
}

export function matchesFilters(m: Movie, f: Filters): boolean {
  const [from, to] = yearRange(f);
  if (f.industries.length && !f.industries.includes(m.industry)) return false;
  if (m.year < from || m.year > to) return false;
  if (f.difficulty !== 'all' && m.difficulty !== f.difficulty) return false;
  if (f.genres.length && !m.genres.some((g) => f.genres.includes(g))) return false;
  return true;
}

/**
 * Picks a random unused movie matching the filters; relaxes the filters if that pool is exhausted.
 * Returns null once every movie has been used, so a room never repeats a movie.
 */
export function pickMovie(f: Filters, used: Set<string>): Movie | null {
  const strict = MOVIES.filter((m) => matchesFilters(m, f) && !used.has(m.id));
  const pool = strict.length ? strict : MOVIES.filter((m) => !used.has(m.id));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
