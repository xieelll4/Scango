import { navBottomOffset } from '../../src/utils/navLayout';
import { Layout } from '../../src/theme/colors';

describe('navBottomOffset', () => {
  it('tucks the pill just above the home indicator on phones with a home bar', () => {
    expect(navBottomOffset(34, Layout)).toBe(20); // Face ID iPhones
    expect(navBottomOffset(21, Layout)).toBe(Layout.navBottom); // never closer than the small gap
  });

  it('keeps a small gap on phones without a home bar', () => {
    expect(navBottomOffset(0, Layout)).toBe(Layout.navBottom);
  });
});
