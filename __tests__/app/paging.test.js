import { visiblePages } from '../../src/utils/paging';

describe('page numbers', () => {
  test('few pages are all shown', () => {
    expect(visiblePages(0, 1)).toEqual([0]);
    expect(visiblePages(2, 5)).toEqual([0, 1, 2, 3, 4]);
  });

  test('many pages show the ends, the neighbours and gaps', () => {
    expect(visiblePages(0, 24)).toEqual([0, 1, 2, 'gap-right', 23]);
    expect(visiblePages(10, 24)).toEqual([0, 'gap-left', 9, 10, 11, 'gap-right', 23]);
    expect(visiblePages(23, 24)).toEqual([0, 'gap-left', 21, 22, 23]);
    expect(visiblePages(1, 24)).toEqual([0, 1, 2, 'gap-right', 23]);
  });
});
