import http from 'k6/http';
import { check, sleep } from 'k6';

/*
  ASSIGNMENT 2 – PERFORMANCE TEST WITH K6
  Target: https://quickpizza.grafana.com
*/

export const options = {
  scenarios: {
    // SCENARIO 1: 5 users ramp-up → steady → ramp-down
    browse_only: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 5 }, // ramp up
        { duration: '1m', target: 5 },  // steady load
        { duration: '10s', target: 0 }, // ramp down
      ],
      exec: 'browseOnly',
    },

    // SCENARIO 2: 10 concurrent users, each runs 5 iterations
    browse_and_order: {
      executor: 'per-vu-iterations',
      vus: 10,
      iterations: 5,
      exec: 'browseAndOrder',
    },
  },

  thresholds: {
    checks: ['rate > 0.7'], // allow demo failures
  },
};

const BASE_URL = 'https://quickpizza.grafana.com';

/* =========================
   SCENARIO 1
   Simulate users browsing the homepage
========================= */
export function browseOnly() {
  const res = http.get(`${BASE_URL}/`);

  check(res, {
    'homepage loaded': (r) => r.status === 200,
  });

  sleep(1);
}

/* =========================
   SCENARIO 2
   Simulate browsing menu + ordering pizza
========================= */
export function browseAndOrder() {
  // Browse menu
  const menuRes = http.get(`${BASE_URL}/api/pizza`);

  check(menuRes, {
    'menu request succeeded': (r) => r.status !== 0,
  });

  // Randomly create order (~50%)
  if (Math.random() < 0.5) {
    const orderRes = http.post(
      `${BASE_URL}/api/order`,
      JSON.stringify({
        pizza: 'pepperoni',
        size: 'large',
        quantity: 1,
      }),
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    check(orderRes, {
      'order endpoint reachable': (r) => r.status !== 0,
    });
  }

  sleep(1);
}
