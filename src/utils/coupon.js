// Coupon rules. `discount` returns the raw amount; applyCoupon rounds it.
const COUPONS = new Map([
  ['FLOWER100', { active: true, minSubtotal: 800, discount: () => 100 }],
  ['SPRING10', { active: true, minSubtotal: 0, discount: (subtotal) => Math.min((subtotal * 10) / 100, 300) }],
  ['SUMMER50', { active: false, minSubtotal: 0, discount: () => 50 }]
]);

function normalizeCode(code) {
  return (code ?? '').trim().toUpperCase();
}

function findRejection(coupon, subtotal) {
  if (!coupon) return '優惠碼無效';
  if (!coupon.active) return '優惠碼已失效';
  if (subtotal < coupon.minSubtotal) {
    return `商品小計需滿 ${coupon.minSubtotal} 元才能使用此優惠碼`;
  }
  return null;
}

/**
 * Apply one optional coupon code to an order subtotal.
 * A code that cannot be used is reported in `rejection` with no discount;
 * callers must not create the order in that case.
 * Shipping is never discounted: pass `discountedSubtotal` to calculateShipping
 * so the free-shipping threshold uses the amount after discount.
 */
function applyCoupon({ subtotal, code }) {
  if (!Number.isFinite(subtotal) || subtotal < 0) {
    throw new TypeError('subtotal 必須為非負有限數');
  }

  const couponCode = normalizeCode(code);
  const coupon = COUPONS.get(couponCode);
  const rejection = couponCode ? findRejection(coupon, subtotal) : null;

  if (!couponCode || rejection) {
    return Object.freeze({ couponCode: null, discount: 0, discountedSubtotal: subtotal, rejection });
  }

  const discount = Math.round(coupon.discount(subtotal));
  return Object.freeze({
    couponCode,
    discount,
    discountedSubtotal: subtotal - discount,
    rejection: null
  });
}

module.exports = { applyCoupon };
