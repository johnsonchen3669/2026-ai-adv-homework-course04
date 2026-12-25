const fs = require('fs');
const path = require('path');
const vm = require('vm');

const script = fs.readFileSync(path.join(__dirname, '../public/js/pages/orders.js'), 'utf8');

// Run the page script with stubbed browser globals and wait for it to load
async function loadPage(apiFetch) {
  let state;
  let mounted;
  vm.runInNewContext(script, {
    Vue: {
      ref: value => ({ value }),
      onMounted: callback => { mounted = callback; },
      createApp: ({ setup }) => ({ mount: () => { state = setup(); } })
    },
    Auth: { requireAuth: () => true },
    formatDate: value => value,
    apiFetch
  });
  await mounted();
  return state;
}

function pagedApi(total) {
  const all = Array.from({ length: total }, (_, index) => ({ id: index + 1 }));
  return vi.fn(async (url) => {
    const query = new URL(url, 'http://localhost').searchParams;
    const page = Number(query.get('page'));
    const limit = Number(query.get('limit'));
    return {
      data: {
        orders: all.slice((page - 1) * limit, page * limit),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
      }
    };
  });
}

describe('Orders page script', () => {
  it.each([[0, 1], [12, 1], [50, 1], [120, 3]])('shows all %i orders using %i request(s)', async (total, requests) => {
    const apiFetch = pagedApi(total);
    const state = await loadPage(apiFetch);

    expect(state.orders.value.map(order => order.id)).toEqual(Array.from({ length: total }, (_, index) => index + 1));
    expect(apiFetch).toHaveBeenCalledTimes(requests);
    expect(state.loading.value).toBe(false);
  });

  it('stops loading and shows no orders when the API fails', async () => {
    const state = await loadPage(vi.fn().mockRejectedValue({ status: 500 }));

    expect(state.orders.value).toHaveLength(0);
    expect(state.loading.value).toBe(false);
  });
});
