// Accept storm: every technician offered the jobs of one publish run taps "accept" on all of them at the same
// moment. With 100 jobs at one site, the same 10 technicians hold all the offers: 1000 accepts at once, and
// exactly one per job may win (200); the rest must get 409 already-taken, never a 500 or a second winner.
//
//   SITE=23.793,90.413 SKILLS=cctv JOBS=100 LABEL=storm-publish docs/perf/k6/run.sh publish.js
//   docs/perf/k6/technicians.sh storm-publish
//   PUBLISHED=storm-publish docs/perf/k6/run.sh accept.js
//   ... psql -v run=storm-publish < docs/perf/k6/accept-check.sql
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';
import { API, auth, login } from './lib.js';

const RUN = __ENV.PUBLISHED;
const TECHNICIANS = open(`results/${RUN}-technicians.txt`).split('\n').filter(Boolean);
const won = new Counter('accept_won');
const taken = new Counter('accept_already_taken');
http.setResponseCallback(http.expectedStatuses(200, 409)); // losing the race is a correct answer

export const options = {
  scenarios: {
    storm: { executor: 'per-vu-iterations', vus: TECHNICIANS.length, iterations: 1, maxDuration: '2m' },
  },
  batchPerHost: 200, // each technician sends all their accepts in parallel
  setupTimeout: '2m',
  thresholds: { 'http_req_failed{name:accept}': ['rate==0'], checks: ['rate==1'] },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  const title = `Load test ${RUN}: CCTV and network check`;
  return TECHNICIANS.map((id) => {
    const token = login(`load-${id}`);
    const offers = http.get(`${API}/api/me/offers?limit=100`, auth(token, 'my-offers')).json('items');
    return { token, offers: offers.filter((o) => o.title === title).map((o) => o.id) };
  });
}

export default function (technicians) {
  const me = technicians[__VU - 1];
  const responses = http.batch(
    me.offers.map((id) => ['POST', `${API}/api/offers/${id}/accept`, null, auth(me.token, 'accept')]),
  );
  for (const res of responses) {
    check(res, { 'won (200) or already taken (409)': (r) => r.status === 200 || r.status === 409 });
    if (res.status === 200) won.add(1);
    if (res.status === 409) taken.add(1);
  }
}
