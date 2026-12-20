import { calculateAverageRating } from './reports.service';

describe('calculateAverageRating', () => {
  it('returns null when there is no feedback', () => {
    expect(calculateAverageRating([])).toBeNull();
  });

  it('rounds to two decimal places', () => {
    expect(calculateAverageRating([5, 4, 4])).toBe(4.33);
    expect(calculateAverageRating([5, 5, 4])).toBe(4.67);
    expect(calculateAverageRating([4, 5])).toBe(4.5);
    expect(calculateAverageRating([3])).toBe(3);
  });

  it('rounds exact halves up (107 / 40 = 2.675 -> 2.68)', () => {
    const ratings = [...Array(27).fill(3), ...Array(13).fill(2)]; // 81 + 26 = 107 over 40 ratings
    expect(calculateAverageRating(ratings)).toBe(2.68);
  });
});
