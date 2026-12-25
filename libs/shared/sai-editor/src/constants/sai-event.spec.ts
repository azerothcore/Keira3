import { SAI_EVENT_CATEGORIES, SAI_EVENTS_KEYS } from './sai-event';

describe('SAI_EVENT_CATEGORIES', () => {
  it('should contain every key of SAI_EVENTS_KEYS exactly once', () => {
    const flattened = SAI_EVENT_CATEGORIES.flatMap((category) => category.keys);

    expect(new Set(flattened).size).toBe(flattened.length);
    expect(flattened.slice().sort((a, b) => a - b)).toEqual(SAI_EVENTS_KEYS.slice().sort((a, b) => a - b));
  });

  it('should have a non-empty label for every category', () => {
    for (const category of SAI_EVENT_CATEGORIES) {
      expect(category.label.length).toBeGreaterThan(0);
      expect(category.keys.length).toBeGreaterThan(0);
    }
  });
});
