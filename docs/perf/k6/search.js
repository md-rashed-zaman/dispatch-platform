// Search: 200 dispatchers searching nearby technicians back to back (no think time), so the numbers are the
// app's ceiling for this endpoint, not a realistic day. GET /api/technicians/nearby, 20 per page.
import http from 'k6/http';
import { check } from 'k6';
import { API, auth, login, randomSite, randomSkills } from './lib.js';

const VUS = Number(__ENV.VUS || 200);

export const options = {
  scenarios: {
    search: {
      executor: 'ramping-vus',
      stages: [
        { duration: '20s', target: VUS },
        { duration: __ENV.HOLD || '90s', target: VUS },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: { 'http_req_failed{name:nearby}': ['rate<0.01'] },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  return { token: login('dispatcher.meghna') };
}

export default function (data) {
  const site = randomSite();
  const skills = randomSkills().map((s) => `&skill=${s}`).join('');
  const res = http.get(
    `${API}/api/technicians/nearby?latitude=${site.latitude}&longitude=${site.longitude}${skills}`,
    auth(data.token, 'nearby'),
  );
  check(res, { '200': (r) => r.status === 200 });
}
