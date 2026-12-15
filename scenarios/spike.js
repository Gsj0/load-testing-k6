// Spike: the traffic jump a campaign or a push notification creates.
// 0 -> 50 virtual users in 5 seconds, hold, then drop. What matters is whether
// the API recovers after the spike rather than falling over permanently.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from '../lib/config.js';

export const options = {
  scenarios: {
    sudden_spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5s', target: 50 },
        { duration: '15s', target: 50 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
  },
};

export default function () {
  const response = http.get(`${BASE_URL}/products?limit=10`);
  check(response, { 'list returns 200': (r) => r.status === 200 });
  sleep(0.3);
}
