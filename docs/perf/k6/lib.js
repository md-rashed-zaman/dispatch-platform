// Shared by the k6 scenarios in this folder. Run them with docs/perf/k6/run.sh (it sets API and KEYCLOAK).
import http from 'k6/http';

export const API = __ENV.API || 'http://localhost:8080';
const TOKEN_URL = (__ENV.KEYCLOAK || 'http://localhost:8180') + '/realms/dispatch/protocol/openid-connect/token';

// A seed user's access token (password grant on the dev client). Tokens live 5 minutes: keep runs shorter.
export function login(username) {
  const res = http.post(TOKEN_URL, {
    grant_type: 'password',
    client_id: 'dispatch-dev-cli',
    username,
    password: 'password',
  });
  if (res.status !== 200) {
    throw new Error(`login ${username}: HTTP ${res.status} ${res.body}`);
  }
  return res.json('access_token');
}

export function auth(token, name) {
  return { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, tags: { name } };
}

// City centres where the seed puts technicians (45% in Dhaka), so searches and jobs land where people are.
const CITIES = [
  [23.7925, 90.4125, 45], // Dhaka
  [22.3569, 91.7832, 15], // Chattogram
  [24.8949, 91.8687, 8], // Sylhet
  [22.8456, 89.5403, 8], // Khulna
  [24.3745, 88.6042, 8], // Rajshahi
  [22.701, 90.3535, 6], // Barishal
  [25.7439, 89.2752, 5], // Rangpur
  [24.7471, 90.4203, 5], // Mymensingh
];
const SKILLS = ['electrical', 'solar', 'ac-repair', 'networking', 'printer', 'generator', 'atm', 'access-control',
  'cctv', 'pos-terminal'];

export function randomSite() {
  let pick = Math.random() * 100;
  for (const [lat, lon, weight] of CITIES) {
    if ((pick -= weight) < 0) {
      return { latitude: lat + (Math.random() - 0.5) * 0.1, longitude: lon + (Math.random() - 0.5) * 0.1 };
    }
  }
  return { latitude: CITIES[0][0], longitude: CITIES[0][1] };
}

// One or two different skills.
export function randomSkills() {
  const first = SKILLS[Math.floor(Math.random() * SKILLS.length)];
  const second = SKILLS[Math.floor(Math.random() * SKILLS.length)];
  return Math.random() < 0.5 || first === second ? [first] : [first, second];
}
