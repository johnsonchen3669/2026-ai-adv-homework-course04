const { applyCoupon } = require('../src/utils/coupon');

describe('Coupon module', () => {
  describe('未使用優惠碼', () => {
    it.each([[undefined], [null], [''], ['   ']])('couponCode 為 %j 時折扣為 0', (code) => {
      expect(applyCoupon({ subtotal: 1000, code })).toEqual({
        couponCode: null,
        discount: 0,
        discountedSubtotal: 1000,
        rejection: null
      });
    });
  });

  describe('FLOWER100', () => {
    it('小計剛好 800 元時折抵 100 元', () => {
      expect(applyCoupon({ subtotal: 800, code: 'FLOWER100' })).toEqual({
        couponCode: 'FLOWER100',
        discount: 100,
        discountedSubtotal: 700,
        rejection: null
      });
    });

    it('小計 799 元時未達門檻，不折抵', () => {
      const result = applyCoupon({ subtotal: 799, code: 'FLOWER100' });

      expect(result.rejection).toContain('800');
      expect(result.discount).toBe(0);
      expect(result.discountedSubtotal).toBe(799);
    });
  });

  describe('SPRING10', () => {
    it.each([
      [1, 0],
      [5, 1],
      [1000, 100],
      [1234, 123],
      [1235, 124],
      [2994, 299],
      [2995, 300],
      [3000, 300],
      [3001, 300],
      [3500, 300]
    ])('小計 %i 元時折抵 %i 元', (subtotal, discount) => {
      const result = applyCoupon({ subtotal, code: 'SPRING10' });

      expect(result.rejection).toBeNull();
      expect(result.discount).toBe(discount);
      expect(result.discountedSubtotal).toBe(subtotal - discount);
    });
  });

  it.each([
    ['已失效', 'SUMMER50'],
    ['已失效（小寫）', 'summer50'],
    ['不存在', 'NOT-A-COUPON'],
    ['物件內建屬性名稱', '__proto__'],
    ['同時輸入兩組', 'FLOWER100,SPRING10']
  ])('拒絕%s的優惠碼', (_label, code) => {
    const result = applyCoupon({ subtotal: 1000, code });

    expect(result.rejection).toEqual(expect.any(String));
    expect(result.couponCode).toBeNull();
    expect(result.discount).toBe(0);
  });

  it.each(['flower100', 'Flower100', ' FLOWER100 '])('%j 視為 FLOWER100', (code) => {
    expect(applyCoupon({ subtotal: 800, code })).toMatchObject({
      couponCode: 'FLOWER100',
      discount: 100
    });
  });

  it.each([[-1], [NaN], ['800']])('小計為 %j 時拋出 TypeError', (subtotal) => {
    expect(() => applyCoupon({ subtotal, code: 'SPRING10' })).toThrow(TypeError);
  });
});
