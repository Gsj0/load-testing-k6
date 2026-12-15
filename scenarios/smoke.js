// Smoke: one virtual user, a handful of iterations, every check must pass.
// This is the gate that runs first. If the API is broken, nothing else matters.
import http from 'k6/http';
import { check, group } from 'k6';
import { BASE_URL } from '../lib/config.js';

export const options = {
  vus: 1,
  iterations: 10,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
  },
};

export default function () {
  group('health', () => {
    const response = http.get(`${BASE_URL}/health`);
    check(response, {
      'health returns 200': (r) => r.status === 200,
      'health says ok': (r) => r.json('status') === 'ok',
    });
  });

  group('read a page of products', () => {
    const response = http.get(`${BASE_URL}/products?limit=5`);
    check(response, {
      'list returns 200': (r) => r.status === 200,
      'list has 5 products': (r) => r.json('products').length === 5,
      'list echoes the limit': (r) => r.json('limit') === 5,
      'list total is a number': (r) => typeof r.json('total') === 'number',
    });
  });

  group('read one product', () => {
    const response = http.get(`${BASE_URL}/products/7`);
    check(response, {
      'product returns 200': (r) => r.status === 200,
      'product id matches the request': (r) => r.json('id') === 7,
      'product has a positive price': (r) => r.json('price') > 0,
    });
  });

  group('a missing product is a 404, not a 500', () => {
    const response = http.get(`${BASE_URL}/products/999999`, {
      responseCallback: http.expectedStatuses(404),
    });
    check(response, {
      'missing product returns 404': (r) => r.status === 404,
    });
  });

  group('place an order', () => {
    const response = http.post(
      `${BASE_URL}/orders`,
      JSON.stringify({ productId: 7, quantity: 1 }),
      { headers: { 'Content-Type': 'application/json' } }
    );
    check(response, {
      'order returns 201': (r) => r.status === 201,
      'order has an id': (r) => typeof r.json('orderId') === 'number',
    });
  });

  group('an order without a product is rejected', () => {
    const response = http.post(`${BASE_URL}/orders`, JSON.stringify({}), {
      headers: { 'Content-Type': 'application/json' },
      responseCallback: http.expectedStatuses(422),
    });
    check(response, {
      'empty order returns 422': (r) => r.status === 422,
    });
  });
}
