// Shared settings for every scenario.
// BASE_URL points the scripts at the local mock API by default; set it to test
// another environment without touching the scripts.

export const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8081';

// A browse flow that mixes reads with the occasional write, which is what a
// storefront actually does to its API.
export function browseFlow() {
  return [
    { weight: 60, path: '/products?limit=10', name: 'GET /products' },
    { weight: 30, path: '/products/7', name: 'GET /products/:id' },
    { weight: 10, path: '/products?skip=20&limit=10', name: 'GET /products?skip' },
  ];
}
