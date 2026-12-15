// Stress: keep adding virtual users until the API starts to complain.
// The point is not to pass. The point is to find the point where latency and
// errors leave the acceptable band, and to write that number down.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from '../lib/config.js';

export const options = {
  scenarios: {
    find_the_knee: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '15s', target: 50 },
        { duration: '20s', target: 150 },
        { duration: '20s', target: 300 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    // Deliberately generous: this run is allowed to degrade. It fails only if
    // the API collapses completely, which would mean the knee is below 25 VUs.
    http_req_failed: ['rate<0.25'],
  },
};

export default function () {
  const response = http.get(`${BASE_URL}/products?limit=10`);
  check(response, { 'list returns 200': (r) => r.status === 200 });
  sleep(0.5);
}
