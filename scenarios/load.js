// Load: the traffic the API is expected to take, held long enough to be boring.
// 0 -> 20 virtual users over 15s, hold for 20s, ramp back down.
// Thresholds are the acceptance criteria: this run fails if the API gets slow
// or starts returning errors, not only if k6 itself breaks.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from '../lib/config.js';

export const options = {
  scenarios: {
    expected_traffic: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '15s', target: 20 },
        { duration: '20s', target: 20 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],           // fewer than 1% errors
    http_req_duration: ['p(95)<300', 'p(99)<800'], // 95% under 300ms, 99% under 800ms
    checks: ['rate>0.99'],
  },
};

export default function () {
  const list = http.get(`${BASE_URL}/products?limit=10`);
  check(list, {
    'list returns 200': (r) => r.status === 200,
    'list has 10 products': (r) => r.json('products').length === 10,
  });

  const product = http.get(`${BASE_URL}/products/7`);
  check(product, {
    'product returns 200': (r) => r.status === 200,
    'product has a price': (r) => r.json('price') > 0,
  });

  // One in five users checks out, so the write path is under load too.
  if (Math.random() < 0.2) {
    const order = http.post(
      `${BASE_URL}/orders`,
      JSON.stringify({ productId: 7, quantity: 2 }),
      { headers: { 'Content-Type': 'application/json' } }
    );
    check(order, { 'order returns 201': (r) => r.status === 201 });
  }

  sleep(1);
}
