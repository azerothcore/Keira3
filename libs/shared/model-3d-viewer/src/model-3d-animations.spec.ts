import { vi } from 'vitest';
import {
  AnimatedModel,
  callModelMethod,
  DEFAULT_ANIMATION,
  getAnimationLabel,
  getEmoteAnimation,
  getModelAnimations,
} from './model-3d-animations';

describe('model-3d-animations', () => {
  describe('getEmoteAnimation', () => {
    it('returns the animation of the emote', () => {
      expect(getEmoteAnimation(10)).toBe('EmoteDance');
      expect(getEmoteAnimation(36)).toBe('Attack1H');
    });

    it('returns the looping animation of the stand state emotes', () => {
      expect(getEmoteAnimation(12)).toBe('Sleep');
      expect(getEmoteAnimation(13)).toBe('SitGround');
      expect(getEmoteAnimation(65)).toBe('Dead');
      expect(getEmoteAnimation(68)).toBe('KneelLoop');
    });

    it('returns Stand for no emote or an unknown one', () => {
      expect(getEmoteAnimation(0)).toBe(DEFAULT_ANIMATION);
      expect(getEmoteAnimation(99999)).toBe(DEFAULT_ANIMATION);
      expect(getEmoteAnimation(null)).toBe(DEFAULT_ANIMATION);
      expect(getEmoteAnimation(undefined)).toBe(DEFAULT_ANIMATION);
    });
  });

  it('getAnimationLabel splits the words', () => {
    expect(getAnimationLabel('AttackUnarmed')).toBe('Attack Unarmed');
    expect(getAnimationLabel('Attack1H')).toBe('Attack 1H');
    expect(getAnimationLabel('Stand')).toBe('Stand');
  });

  describe('callModelMethod', () => {
    it('returns the result of the method', () => {
      const model: AnimatedModel = { method: vi.fn().mockReturnValue(3) };

      expect(callModelMethod(model, 'getNumAnimations')).toBe(3);
      expect(model.method).toHaveBeenCalledWith('getNumAnimations', []);
    });

    it('returns undefined without a model or when the viewer throws', () => {
      const model: AnimatedModel = {
        method: () => {
          throw new Error('not loaded');
        },
      };

      expect(callModelMethod(undefined, 'isLoaded')).toBeUndefined();
      expect(callModelMethod(model, 'isLoaded')).toBeUndefined();
    });
  });

  describe('getModelAnimations', () => {
    function mockModel(names: string[] | undefined): AnimatedModel {
      return {
        method: (name: string, args?: unknown[]) => (name === 'getNumAnimations' ? names?.length : names?.[(args as number[])[0]]),
      };
    }

    it('returns the animations sorted by label, without duplicates and without the viewer-only ones', () => {
      expect(getModelAnimations(mockModel(['Walk', 'Stand', 'Attack1H', 'Stand', '', 'DressingRoom', 'AttackUnarmed']))).toEqual([
        'Attack1H',
        'AttackUnarmed',
        'Stand',
        'Walk',
      ]);
    });

    it('returns an empty list when the model has no animations', () => {
      expect(getModelAnimations(mockModel(undefined))).toEqual([]);
    });
  });
});
