const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    if (!Auth.requireAuth()) return {};

    const orders = ref([]);
    const loading = ref(true);

    const statusMap = {
      pending: { label: '待付款', cls: 'bg-apricot/20 text-apricot' },
      paid: { label: '已付款', cls: 'bg-sage/20 text-sage' },
      failed: { label: '付款失敗', cls: 'bg-red-100 text-red-600' },
    };

    // The API is paginated; this page has no pager, so load every page
    async function loadAllOrders() {
      const loaded = [];
      let page = 1;
      let totalPages;
      do {
        const res = await apiFetch('/api/orders?limit=50&page=' + page);
        loaded.push(...res.data.orders);
        totalPages = res.data.pagination.totalPages;
        page += 1;
      } while (page <= totalPages);
      return loaded;
    }

    onMounted(async function () {
      try {
        orders.value = await loadAllOrders();
      } catch (e) {
        orders.value = [];
      } finally {
        loading.value = false;
      }
    });

    return { orders, loading, statusMap, formatDate };
  }
}).mount('#app');
