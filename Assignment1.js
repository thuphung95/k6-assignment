import http from 'k6/http';
import { sleep } from 'k6';
import { check } from 'k6';
import { parseHTML } from 'k6/html';
import { SharedArray } from 'k6/data';

/* =========================
   LOAD USER DATA (LOGIN)
========================= */
const users = new SharedArray('users', function () {
  return open('./users.csv')
    .split('\n')
    .slice(1)
    .map(line => {
      const [email, password] = line.split(',');
      return { email, password };
    });
});

const BASE_URL = 'http://localhost:5000';

/* =========================
   SCENARIOS
========================= */
export const options = {
  scenarios: {
    register_users: {
      executor: 'ramping-vus',
      exec: 'registerUser',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 5 }, // ramp-up
        { duration: '1m', target: 5 },  // steady load
        { duration: '10s', target: 0 }, // ramp-down
      ],
    },

    login_and_browse: {
      executor: 'per-vu-iterations',
      exec: 'loginAndBrowse',
      vus: 10,
      iterations: 5,
    },
  },
};

/* =========================
   UTILS
========================= */
function getAntiForgeryToken(html) {
  const match = html.match(
    /name="__RequestVerificationToken" type="hidden" value="([^"]+)"/
  );
  return match ? match[1] : null;
}

function getRandomCategory(html) {
  const doc = parseHTML(html);
  const links = doc.find('.top-menu a');
  const categories = [];

  for (let i = 0; i < links.size(); i++) {
    const href = links.eq(i).attr('href');
    if (href && href !== '/') {
      categories.push(href);
    }
  }

  return categories.length > 0
    ? categories[Math.floor(Math.random() * categories.length)]
    : null;
}

/* =========================
   SCENARIO 1: REGISTER
========================= */
export function registerUser() {
  const registerPage = http.get(`${BASE_URL}/register`);
  const token = getAntiForgeryToken(registerPage.body);

  check(token, {
    'register token found': t => t !== null,
  });

  const random = Math.floor(Math.random() * 100000);
  const email = `user${random}@test.com`;

  const payload = {
    Gender: 'M',
    FirstName: 'User',
    LastName: `${random}`,
    Email: email,
    Password: 'Matkhau@1',
    ConfirmPassword: 'Matkhau@1',
    __RequestVerificationToken: token,
    'register-button': '',
  };

  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
  };

  const res = http.post(`${BASE_URL}/register`, payload, { headers });

  check(res, {
    'register success': r => r.status === 200,
  });

  sleep(1); // simulate think time
}

/* =========================
   SCENARIO 2: LOGIN + BROWSE + ADD CART
========================= */
export function loginAndBrowse() {
  const user = users[(__VU - 1) % users.length];

  // Load login page
  const loginPage = http.get(`${BASE_URL}/login`);
  const token = getAntiForgeryToken(loginPage.body);

    check(token, {
        'login token found': t => t !== null,
    });


  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
  };

  // Login
  const loginRes = http.post(
    `${BASE_URL}/login`,
    {
      Email: user.email,
      Password: user.password,
      RememberMe: 'false',
      __RequestVerificationToken: token,
    },
    { headers }
  );

  check(loginRes, {
    'login success': r => r.status === 200,
  });

  // Browse homepage
  const home = http.get(`${BASE_URL}/`);

  // Browse random category
  const category = getRandomCategory(home.body);
  if (category) {
    http.get(`${BASE_URL}${category}`);
  }

  // Random add to cart (~40% users)
  if (Math.random() < 0.4) {
    const productIds = [1, 2, 3, 4, 5];
    const productId =
      productIds[Math.floor(Math.random() * productIds.length)];

    http.post(
        `${BASE_URL}/addproducttocart/catalog/${productId}/1/1`,
        { quantity: 1 }
    );

  }

  sleep(1); // simulate think time
}
