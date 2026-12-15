"""A small stand-in API for load testing.

Real target APIs are shared public demos, so hammering them is rude and the
results depend on someone else's traffic. This server gives the k6 scripts a
stable target with a realistic shape: JSON payloads, paging, a 404 path, a
write path, and a configurable artificial delay so latency thresholds mean
something.

Run it: python3 mock-api/server.py --port 8081 --delay-ms 5
"""
import argparse
import json
import random
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

CATEGORIES = ["beauty", "fragrances", "furniture", "groceries"]
PRODUCTS = [
    {
        "id": i,
        "title": f"Product {i}",
        "category": CATEGORIES[i % len(CATEGORIES)],
        "price": round(5 + i * 1.37, 2),
        "stock": 10 + i,
        "rating": round(2 + (i % 30) / 10, 1),
    }
    for i in range(1, 101)
]

DELAY_MS = 5


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    # Send small responses in one packet; without this the delayed-ACK dance
    # adds ~40ms to every request and the latency numbers stop meaning anything.
    disable_nagle_algorithm = True

    def do_GET(self):
        parsed = urlparse(self.path)
        query = parse_qs(parsed.query)
        time.sleep((DELAY_MS + random.uniform(0, 3)) / 1000)

        if parsed.path == "/health":
            return self._json(200, {"status": "ok"})

        if parsed.path == "/products":
            limit = int(query.get("limit", ["10"])[0])
            skip = int(query.get("skip", ["0"])[0])
            page = PRODUCTS[skip : skip + limit]
            return self._json(
                200,
                {"products": page, "total": len(PRODUCTS), "skip": skip, "limit": limit},
            )

        if parsed.path.startswith("/products/"):
            raw = parsed.path.rsplit("/", 1)[-1]
            for product in PRODUCTS:
                if str(product["id"]) == raw:
                    return self._json(200, product)
            return self._json(404, {"message": f"Product with id '{raw}' not found"})

        if parsed.path == "/slow":
            ms = int(query.get("ms", ["200"])[0])
            time.sleep(ms / 1000)
            return self._json(200, {"waited_ms": ms})

        return self._json(404, {"message": "not found"})

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b"{}"
        time.sleep((DELAY_MS + random.uniform(0, 3)) / 1000)

        if parsed.path == "/orders":
            try:
                payload = json.loads(body or b"{}")
            except json.JSONDecodeError:
                return self._json(400, {"message": "invalid JSON"})
            if not payload.get("productId"):
                return self._json(422, {"message": "productId is required"})
            return self._json(
                201, {"orderId": random.randint(10000, 99999), "status": "created"}
            )

        return self._json(404, {"message": "not found"})

    def _json(self, code, body):
        payload = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8081)
    parser.add_argument("--delay-ms", type=int, default=5)
    args = parser.parse_args()
    DELAY_MS = args.delay_ms
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"mock API on http://127.0.0.1:{args.port} (base delay {DELAY_MS}ms)", flush=True)
    server.serve_forever()
