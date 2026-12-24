const EXCLUDED_ORDER_STATUSES = [
  'Cancelled',
  'Rejected',
  'Returned',
  'Refunded',
  'Payment Failed',
];

const isSuccessfulOrder = (order) =>
  order &&
  order.paymentStatus === 'Paid' &&
  !EXCLUDED_ORDER_STATUSES.includes(order.orderStatus);

const getCustomerKey = (order) => {
  if (order.user) return `u:${String(order.user)}`;
  const phone = String(order.shippingAddress?.phone || '').trim();
  if (phone) return `p:${phone}`;
  return null;
};

const computeCustomerRetentionAnalytics = (
  allOrders = [],
  { start, end, prevStart, prevEnd }
) => {
  const successfulOrders = allOrders
    .filter(isSuccessfulOrder)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  // Track each unique purchasing customer's lifetime successful orders
  const customerMap = new Map();
  const seenOrderIds = new Set();

  for (const ord of successfulOrders) {
    const oid = String(ord._id || ord.orderId || '');
    if (oid && seenOrderIds.has(oid)) continue;
    if (oid) seenOrderIds.add(oid);

    const custKey = getCustomerKey(ord);
    if (!custKey) continue;

    const dt = new Date(ord.createdAt);
    const amount = Number(ord.totalAmount) || 0;

    if (!customerMap.has(custKey)) {
      customerMap.set(custKey, {
        firstOrderDate: dt,
        orders: [],
        totalRevenue: 0,
      });
    }
    const entry = customerMap.get(custKey);
    if (dt < entry.firstOrderDate) entry.firstOrderDate = dt;
    entry.orders.push({ date: dt, amount });
    entry.totalRevenue += amount;
  }

  const analyzePeriod = (pStart, pEnd) => {
    let firstTimeCustomers = 0;
    let repeatCustomers = 0;
    let purchasingCustomers = 0;
    let periodRevenue = 0;

    for (const entry of customerMap.values()) {
      const ordersUpToEnd = entry.orders.filter((o) => o.date <= pEnd);
      const ordersInPeriod = entry.orders.filter(
        (o) => o.date >= pStart && o.date <= pEnd
      );
      if (ordersInPeriod.length === 0) continue;

      purchasingCustomers += 1;
      for (const o of ordersInPeriod) periodRevenue += o.amount;

      if (entry.firstOrderDate >= pStart && entry.firstOrderDate <= pEnd) {
        firstTimeCustomers += 1;
      }
      if (ordersUpToEnd.length >= 2) {
        repeatCustomers += 1;
      }
    }

    const repeatPurchaseRate =
      purchasingCustomers > 0
        ? Math.round((repeatCustomers / purchasingCustomers) * 1000) / 10
        : 0;

    return {
      firstTimeCustomers,
      repeatCustomers,
      purchasingCustomers,
      repeatPurchaseRate,
      periodRevenue,
    };
  };

  const current = analyzePeriod(start, end);
  const previous = analyzePeriod(prevStart, prevEnd);

  const totalPurchasingCustomers = customerMap.size;
  let totalLifetimeRevenue = 0;
  for (const entry of customerMap.values()) {
    totalLifetimeRevenue += entry.totalRevenue;
  }
  const averageClv =
    totalPurchasingCustomers > 0
      ? Math.round(totalLifetimeRevenue / totalPurchasingCustomers)
      : 0;

  const repeatRateChangePct =
    previous.repeatPurchaseRate > 0
      ? Math.round(
          ((current.repeatPurchaseRate - previous.repeatPurchaseRate) /
            previous.repeatPurchaseRate) *
            100
        )
      : current.repeatPurchaseRate > 0
      ? 100
      : 0;

  // Daily trend within [start, end]
  const trendMap = new Map();
  const seenCustUpToDay = new Map();

  for (const ord of successfulOrders) {
    const dt = new Date(ord.createdAt);
    const custKey = getCustomerKey(ord);
    if (!custKey) continue;

    const priorCount = seenCustUpToDay.get(custKey) || 0;
    seenCustUpToDay.set(custKey, priorCount + 1);

    if (dt < start || dt > end) continue;
    const dayKey = dt.toISOString().slice(0, 10);
    if (!trendMap.has(dayKey)) {
      trendMap.set(dayKey, {
        label: dayKey,
        firstTime: 0,
        repeat: 0,
        totalCustomers: 0,
        repeatRate: 0,
        _firstSet: new Set(),
        _repeatSet: new Set(),
        _allSet: new Set(),
      });
    }
    const bucket = trendMap.get(dayKey);
    bucket._allSet.add(custKey);
    if (priorCount === 0) {
      bucket._firstSet.add(custKey);
    } else {
      bucket._repeatSet.add(custKey);
    }
  }

  const retentionTrend = Array.from(trendMap.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((b) => {
      const total = b._allSet.size;
      const rep = b._repeatSet.size;
      return {
        label: b.label,
        firstTime: b._firstSet.size,
        repeat: rep,
        totalCustomers: total,
        repeatRate: total > 0 ? Math.round((rep / total) * 1000) / 10 : 0,
      };
    });

  return {
    kpis: {
      firstTimeCustomers: current.firstTimeCustomers,
      repeatCustomers: current.repeatCustomers,
      purchasingCustomers: current.purchasingCustomers,
      repeatPurchaseRate: current.repeatPurchaseRate,
      repeatRateChangePct,
      averageClv,
      totalLifetimeRevenue,
      totalPurchasingCustomers,
    },
    charts: {
      firstVsRepeat: [
        { name: 'First-time', count: current.firstTimeCustomers },
        { name: 'Repeat', count: current.repeatCustomers },
      ],
      retentionTrend,
    },
  };
};

const computeStorePerformanceAnalytics = (
  events = [],
  purchasingCustomersInPeriod = 0
) => {
  const uniqueVisitors = new Set();
  const totalSessions = new Set();
  const uniqueProductViews = new Set();
  const uniqueCartVisitors = new Set();

  let totalProductViews = 0;
  let totalAddToCart = 0;
  let totalCheckouts = 0;

  const productViewCounts = new Map();
  const productCartCounts = new Map();
  const sourceVisitors = new Map();
  const sourceSessions = new Map();
  const trendMap = new Map();

  for (const ev of events) {
    const vid = String(ev.visitorId || '');
    const sid = String(ev.sessionId || '');
    if (vid) uniqueVisitors.add(vid);
    if (sid) totalSessions.add(sid);

    const src = ev.trafficSource || 'Direct';
    if (!sourceVisitors.has(src)) sourceVisitors.set(src, new Set());
    if (!sourceSessions.has(src)) sourceSessions.set(src, new Set());
    if (vid) sourceVisitors.get(src).add(vid);
    if (sid) sourceSessions.get(src).add(sid);

    const dayKey = new Date(ev.createdAt || Date.now()).toISOString().slice(0, 10);
    if (!trendMap.has(dayKey)) {
      trendMap.set(dayKey, {
        label: dayKey,
        _visitors: new Set(),
        _sessions: new Set(),
        productViews: 0,
        addToCart: 0,
      });
    }
    const dayBucket = trendMap.get(dayKey);
    if (vid) dayBucket._visitors.add(vid);
    if (sid) dayBucket._sessions.add(sid);

    if (ev.eventType === 'product_view') {
      totalProductViews += 1;
      dayBucket.productViews += 1;
      const pid = ev.productId ? String(ev.productId) : ev.productName || 'unknown';
      if (vid) uniqueProductViews.add(`${vid}:${pid}`);
      if (!productViewCounts.has(pid)) {
        productViewCounts.set(pid, {
          productId: pid,
          productName: ev.productName || 'Product',
          views: 0,
          _visitors: new Set(),
        });
      }
      const pv = productViewCounts.get(pid);
      pv.views += 1;
      if (vid) pv._visitors.add(vid);
    } else if (ev.eventType === 'add_to_cart') {
      totalAddToCart += 1;
      dayBucket.addToCart += 1;
      if (vid) uniqueCartVisitors.add(vid);
      const pid = ev.productId ? String(ev.productId) : ev.productName || 'unknown';
      if (!productCartCounts.has(pid)) {
        productCartCounts.set(pid, {
          productId: pid,
          productName: ev.productName || 'Product',
          count: 0,
        });
      }
      productCartCounts.get(pid).count += 1;
    } else if (ev.eventType === 'checkout_start') {
      totalCheckouts += 1;
    }
  }

  const visitorCount = uniqueVisitors.size;
  const conversionRate =
    visitorCount > 0
      ? Math.round((purchasingCustomersInPeriod / visitorCount) * 1000) / 10
      : 0;

  const cartVisitorsCount = uniqueCartVisitors.size;
  const cartAbandonmentRate =
    cartVisitorsCount > 0
      ? Math.max(
          0,
          Math.round(
            ((cartVisitorsCount - purchasingCustomersInPeriod) / cartVisitorsCount) *
              1000
          ) / 10
        )
      : 0;

  const mostViewedProducts = Array.from(productViewCounts.values())
    .map((p) => ({
      productId: p.productId,
      productName: p.productName,
      views: p.views,
      uniqueViews: p._visitors.size,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 6);

  const mostAddedProducts = Array.from(productCartCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const trafficSources = Array.from(sourceVisitors.entries())
    .map(([source, vSet]) => ({
      source,
      visitors: vSet.size,
      sessions: sourceSessions.get(source)?.size || 0,
    }))
    .sort((a, b) => b.visitors - a.visitors);

  const trafficTrend = Array.from(trendMap.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((d) => ({
      label: d.label,
      visitors: d._visitors.size,
      sessions: d._sessions.size,
      productViews: d.productViews,
      addToCart: d.addToCart,
    }));

  return {
    kpis: {
      uniqueVisitors: visitorCount,
      totalSessions: totalSessions.size,
      totalProductViews,
      uniqueProductViews: uniqueProductViews.size,
      totalAddToCart,
      uniqueCartUsers: cartVisitorsCount,
      totalCheckouts,
      cartAbandonmentRate,
      conversionRate,
    },
    mostViewedProducts,
    mostAddedProducts,
    trafficSources,
    trafficTrend,
  };
};

module.exports = {
  isSuccessfulOrder,
  computeCustomerRetentionAnalytics,
  computeStorePerformanceAnalytics,
};
