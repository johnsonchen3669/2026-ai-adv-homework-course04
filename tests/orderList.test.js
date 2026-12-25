const { app, request, registerUser } = require('./setup');
const db = require('../src/database');

let sequence = 0;

// Insert orders directly so created_at and status are predictable
function insertOrder(userId, { status = 'pending', createdAt = '2026-01-01 00:00:00' } = {}) {
  sequence += 1;
  const id = `order-list-${sequence}`;
  db.prepare(
    `INSERT INTO orders (
       id, order_no, user_id, recipient_name, recipient_email, recipient_address,
       subtotal, total_amount, status, created_at
     ) VALUES (?, ?, ?, '收件人', 'list@example.com', '台北市', 100, 220, ?, ?)`
  ).run(id, `ORD-LIST-${sequence}`, userId, status, createdAt);
  return id;
}

function listOrders(token, query = '') {
  return request(app).get(`/api/orders${query}`).set('Authorization', `Bearer ${token}`);
}

const idsOf = res => res.body.data.orders.map(order => order.id);

describe('GET /api/orders filter and pagination', () => {
  let member;

  beforeEach(async () => {
    member = await registerUser();
  });

  it('defaults to page 1 with 10 orders, newest first', async () => {
    const ids = [];
    for (let day = 1; day <= 12; day++) {
      ids.push(insertOrder(member.user.id, { createdAt: `2026-01-${String(day).padStart(2, '0')} 00:00:00` }));
    }

    const res = await listOrders(member.token);

    expect(res.status).toBe(200);
    expect(res.body.error).toBeNull();
    expect(idsOf(res)).toEqual(ids.reverse().slice(0, 10));
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 10, total: 12, totalPages: 2 });
  });

  it('returns every order exactly once across pages, even when created in the same second', async () => {
    const ids = Array.from({ length: 12 }, () => insertOrder(member.user.id));

    const pages = [];
    for (const page of [1, 2, 3]) {
      pages.push(await listOrders(member.token, `?page=${page}&limit=5`));
    }

    expect(pages.map(res => idsOf(res).length)).toEqual([5, 5, 2]);
    expect(pages[2].body.data.pagination).toEqual({ page: 3, limit: 5, total: 12, totalPages: 3 });
    expect(pages.flatMap(idsOf)).toEqual(ids.reverse());
  });

  it('returns an empty page past the end and for members without orders', async () => {
    const none = await listOrders(member.token);
    expect(none.body.data).toEqual({ orders: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });

    insertOrder(member.user.id);
    const past = await listOrders(member.token, '?page=2');
    expect(past.status).toBe(200);
    expect(past.body.data).toEqual({ orders: [], pagination: { page: 2, limit: 10, total: 1, totalPages: 1 } });
  });

  it.each(['pending', 'paid', 'failed'])('filters by status=%s and counts only matching orders', async (status) => {
    const ids = {};
    for (const each of ['pending', 'paid', 'failed']) ids[each] = insertOrder(member.user.id, { status: each });

    const res = await listOrders(member.token, `?status=${status}`);

    expect(res.status).toBe(200);
    expect(idsOf(res)).toEqual([ids[status]]);
    expect(res.body.data.pagination.total).toBe(1);
  });

  it.each([['50', 50], ['51', 50], ['100', 50], ['99999999999999999999', 50]])('treats limit=%s as %i', async (limit, expected) => {
    const res = await listOrders(member.token, `?limit=${limit}`);

    expect(res.status).toBe(200);
    expect(res.body.data.pagination.limit).toBe(expected);
  });

  it.each([
    'status=unknown', 'status=', 'status=PAID', 'status=paid&status=pending',
    'page=0', 'page=-1', 'page=1.5', 'page=abc', 'page=', 'page=1&page=2', 'page=99999999999999999999',
    'limit=0', 'limit=-1', 'limit=1.5', 'limit=10abc', 'limit='
  ])('rejects ?%s with 400', async (query) => {
    const res = await listOrders(member.token, `?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ data: null, error: 'VALIDATION_ERROR', message: expect.any(String) });
  });

  it("never returns or counts another member's orders", async () => {
    const other = await registerUser();
    const mine = insertOrder(member.user.id, { status: 'paid' });
    insertOrder(other.user.id, { status: 'paid' });

    for (const query of ['', '?status=paid']) {
      const res = await listOrders(member.token, query);
      expect(idsOf(res)).toEqual([mine]);
      expect(res.body.data.pagination.total).toBe(1);
    }
  });
});
