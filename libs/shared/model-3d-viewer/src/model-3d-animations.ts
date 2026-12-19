export const DEFAULT_ANIMATION = 'Stand';

// The viewer appends this to every model's animation list; it is not an animation of the model.
const VIEWER_ONLY_ANIMATIONS = ['DressingRoom'];

/**
 * Animation (AnimationData.dbc name) played by each emote (Emotes.dbc AnimID, 3.3.5a client).
 * The stand state emotes (sleep, sit, dead, kneel) have no AnimID: the client plays them through the stand state,
 * so they map to the looping animation of that state.
 */
export const EMOTE_ANIMATION: Readonly<Record<number, string>> = {
  0: 'Stand',
  1: 'EmoteTalk',
  2: 'EmoteBow',
  3: 'EmoteWave',
  4: 'EmoteCheer',
  5: 'EmoteTalkExclamation',
  6: 'EmoteTalkQuestion',
  7: 'EmoteEat',
  10: 'EmoteDance',
  11: 'EmoteLaugh',
  12: 'Sleep',
  13: 'SitGround',
  14: 'EmoteRude',
  15: 'EmoteRoar',
  16: 'EmoteKneel',
  17: 'EmoteKiss',
  18: 'EmoteCry',
  19: 'EmoteChicken',
  20: 'EmoteBeg',
  21: 'EmoteApplaud',
  22: 'EmoteShout',
  23: 'EmoteFlex',
  24: 'EmoteShy',
  25: 'EmotePoint',
  26: 'Stand',
  27: 'ReadyUnarmed',
  28: 'EmoteWork',
  29: 'EmotePoint',
  30: 'Stand',
  33: 'CombatWound',
  34: 'CombatCritical',
  35: 'AttackUnarmed',
  36: 'Attack1H',
  37: 'Attack2H',
  38: 'Attack2HL',
  39: 'ParryUnarmed',
  43: 'ShieldBlock',
  44: 'ReadyUnarmed',
  45: 'Ready1H',
  48: 'ReadyBow',
  50: 'SpellPrecast',
  51: 'SpellCast',
  53: 'BattleRoar',
  54: 'Special1H',
  60: 'Kick',
  61: 'AttackThrown',
  64: 'Stun',
  65: 'Dead',
  66: 'EmoteSalute',
  68: 'KneelLoop',
  69: 'EmoteUseStanding',
  70: 'EmoteWave',
  71: 'EmoteCheer',
  92: 'EmoteEatNoSheathe',
  93: 'EmoteStunNoSheathe',
  94: 'EmoteDance',
  113: 'EmoteSaluteNoSheathe',
  133: 'EmoteUseStandingNoSheathe',
  153: 'EmoteLaugh',
  173: 'EmoteWorkNoSheathe',
  193: 'SpellPrecast',
  213: 'ReadyRifle',
  214: 'ReadyRifle',
  233: 'EmoteWorkNoSheathe',
  234: 'EmoteWorkNoSheathe',
  253: 'EmoteApplaud',
  254: 'LiftOff',
  273: 'EmoteYes',
  274: 'EmoteNo',
  275: 'EmoteTrain',
  293: 'Land',
  313: 'Stand',
  333: 'Ready1H',
  353: 'SpellKneelStart',
  373: 'Submerged',
  374: 'Submerge',
  375: 'Ready2H',
  376: 'ReadyBow',
  377: 'MountSpecial',
  378: 'EmoteTalk',
  379: 'FishingLoop',
  380: 'FishingCast',
  381: 'Loot',
  382: 'Whirlwind',
  383: 'Drowned',
  384: 'HoldBow',
  385: 'HoldRifle',
  386: 'HoldThrown',
  387: 'Drown',
  388: 'DragonStomp',
  389: 'AttackOff',
  390: 'AttackOffPierce',
  391: 'EmoteRoar',
  392: 'EmoteLaugh',
  393: 'CreatureSpecial',
  394: 'JumpLandRun',
  395: 'JumpEnd',
  396: 'EmoteTalkNoSheathe',
  397: 'EmotePointNoSheathe',
  398: 'Cannibalize',
  399: 'JumpStart',
  400: 'EmoteDanceSpecial',
  401: 'EmoteDanceSpecial',
  402: 'CustomSpell01',
  403: 'CustomSpell02',
  404: 'CustomSpell03',
  405: 'CustomSpell04',
  406: 'CustomSpell05',
  407: 'CustomSpell06',
  408: 'CustomSpell07',
  409: 'CustomSpell08',
  410: 'CustomSpell09',
  411: 'CustomSpell10',
  412: 'EmoteTalkExclamation',
  413: 'Stand',
  415: 'SitChairMed',
  416: 'CustomSpell01',
  417: 'CustomSpell02',
  418: 'EmoteEat',
  419: 'CustomSpell04',
  420: 'CustomSpell03',
  421: 'CustomSpell05',
  422: 'Hold',
  423: 'EmoteEatNoSheathe',
  424: 'Mount',
  425: 'Ready2HL',
  426: 'SitChairHigh',
  427: 'Fall',
  428: 'LootHold',
  429: 'Submerged',
  430: 'Cower',
  431: 'Cower',
  432: 'EmoteUseStanding',
  433: 'StealthStand',
  434: 'SpellCastOmni',
  435: 'AttackBow',
  436: 'AttackRifle',
  437: 'SwimIdle',
  438: 'AttackUnarmed',
  439: 'SpellCast',
  440: 'Dodge',
  441: 'Parry1H',
  442: 'Parry2H',
  443: 'Ready2HL',
  444: 'FlyFall',
  445: 'FlyDeath',
  446: 'FlyFall',
  447: 'FlySitGroundDown',
  448: 'FlySitGroundUp',
  449: 'Emerge',
  450: 'DragonSpit',
  451: 'SpecialUnarmed',
  452: 'FlyGrab',
  453: 'FlyGrabClosed',
  454: 'FlyGrabThrown',
  455: 'FlySitGround',
  456: 'Walkbackwards',
  457: 'FlyEmoteTalk',
  458: 'FlyAttack1H',
  459: 'CustomSpell08',
  460: 'FlyDragonSpit',
  461: 'SitChairLow',
  462: 'Stun',
  463: 'SpellCastOmni',
  465: 'ReadyThrown',
  466: 'EmoteWork',
  467: 'EmoteWork',
  468: 'ChannelCastOmni',
  469: 'ChannelCastDirected',
  470: 'Stand',
  471: 'ReadyJoust',
  473: 'Strangulate',
  474: 'ReadySpellOmni',
  475: 'HoldJoust',
  476: 'EmoteCry',
};

export function getEmoteAnimation(emote: number | null | undefined): string {
  return (emote != null && EMOTE_ANIMATION[emote]) || DEFAULT_ANIMATION;
}

/** "AttackUnarmed" -> "Attack Unarmed", "Attack1H" -> "Attack 1H" */
export function getAnimationLabel(animation: string): string {
  return animation.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
}

export interface AnimatedModel {
  method(name: string, args?: unknown[]): unknown;
}

/** Calls a ZamModelViewer method; the viewer throws when the model is destroyed or not loaded yet. */
export function callModelMethod<T>(model: AnimatedModel | undefined, name: string, args: unknown[] = []): T | undefined {
  try {
    return model?.method(name, args) as T | undefined;
  } catch {
    return undefined;
  }
}

/** Names of the animations of a loaded model, without duplicates, sorted by label. */
export function getModelAnimations(model: AnimatedModel): string[] {
  const count = callModelMethod<number>(model, 'getNumAnimations') ?? 0;
  const names = new Set<string>();

  for (let i = 0; i < count; i++) {
    const name = callModelMethod<string>(model, 'getAnimation', [i]);
    if (name && !VIEWER_ONLY_ANIMATIONS.includes(name)) {
      names.add(name);
    }
  }

  return [...names].sort((a, b) => getAnimationLabel(a).localeCompare(getAnimationLabel(b)));
}
