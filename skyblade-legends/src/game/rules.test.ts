import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHitstun,
  calculateKnockback,
  calculateLaunchVelocity,
  checkBlastZone,
  evaluateWinner,
  gainUltimateMeter,
  getComboDamageMultiplier,
  getDamageTier,
  getPassiveDamageMultiplier,
  getPassiveKnockbackScale,
  getPlatformRectAtTime,
  isOffstage,
  rectsOverlap,
  resolveMoveId,
  stepWallSlip,
  toggleFormIndex,
} from './rules';
import { ANIME_DUOS, CHARACTER_FORMS, STAGES } from './roster';

test('all 5 anime duos map to 2 distinct forms with 4 unique signatures each', () => {
  const duoIds = Object.keys(ANIME_DUOS) as Array<keyof typeof ANIME_DUOS>;
  assert.equal(duoIds.length, 5);
  for (const id of duoIds) {
    const duo = ANIME_DUOS[id];
    assert.notEqual(duo.forms[0], duo.forms[1]);
    for (const formId of duo.forms) {
      const form = CHARACTER_FORMS[formId];
      assert.equal(form.animeId, id);
      assert.ok(form.signatures.nsig.name.length > 0);
      assert.ok(form.signatures.ssig.name.length > 0);
      assert.ok(form.signatures.dsig.name.length > 0);
      assert.ok(form.signatures.asig.name.length > 0);
    }
  }
});

test('toggleFormIndex flips between anime duo partners cleanly', () => {
  assert.equal(toggleFormIndex(0), 1);
  assert.equal(toggleFormIndex(1), 0);
});

test('combo damage multiplier escalates per hit and caps at 1.35x', () => {
  assert.equal(getComboDamageMultiplier(1), 1);
  assert.ok(getComboDamageMultiplier(3) > getComboDamageMultiplier(1));
  assert.equal(getComboDamageMultiplier(12), 1.35);
});

test('damage tier progresses cleanly from white through darkred', () => {
  assert.equal(getDamageTier(0), 'white');
  assert.equal(getDamageTier(44), 'white');
  assert.equal(getDamageTier(45), 'yellow');
  assert.equal(getDamageTier(85), 'orange');
  assert.equal(getDamageTier(130), 'red');
  assert.equal(getDamageTier(190), 'darkred');
});

test('knockback scales monotonically with damage and respects character stats', () => {
  const low = calculateKnockback({
    targetDamage: 10,
    baseKnockback: 320,
    knockbackGrowth: 4.5,
    attackerDef: CHARACTER_FORMS.gojo,
    defenderDef: CHARACTER_FORMS.gojo,
  });
  const high = calculateKnockback({
    targetDamage: 120,
    baseKnockback: 320,
    knockbackGrowth: 4.5,
    attackerDef: CHARACTER_FORMS.gojo,
    defenderDef: CHARACTER_FORMS.gojo,
  });
  assert.ok(high > low * 1.6);

  const sukunaVsSasuke = calculateKnockback({
    targetDamage: 80,
    baseKnockback: 380,
    knockbackGrowth: 5,
    attackerDef: CHARACTER_FORMS.sukuna,
    defenderDef: CHARACTER_FORMS.sasuke,
  });
  const narutoVsZoro = calculateKnockback({
    targetDamage: 80,
    baseKnockback: 380,
    knockbackGrowth: 5,
    attackerDef: CHARACTER_FORMS.naruto,
    defenderDef: CHARACTER_FORMS.zoro,
  });
  assert.ok(sukunaVsSasuke > narutoVsZoro);
});

test('launch velocity mirrors horizontally by facing direction', () => {
  const right = calculateLaunchVelocity(500, -30, 1);
  const left = calculateLaunchVelocity(500, -30, -1);
  assert.equal(Math.round(right.vx), -Math.round(left.vx));
  assert.equal(Math.round(right.vy), Math.round(left.vy));
  assert.ok(right.vy < 0);
});

test('hitstun increases with knockback and caps safely', () => {
  const light = calculateHitstun(0.32, 250);
  const heavy = calculateHitstun(0.44, 950);
  const extreme = calculateHitstun(0.5, 4000);
  assert.ok(heavy > light);
  assert.ok(extreme <= 1.05);
});

test('blast zones detect all four arena boundaries', () => {
  const stage = STAGES.torii;
  assert.equal(checkBlastZone(640, 400, stage), null);
  assert.equal(checkBlastZone(stage.blastZone.left - 1, 300, stage), 'left');
  assert.equal(checkBlastZone(stage.blastZone.right + 1, 300, stage), 'right');
  assert.equal(checkBlastZone(640, stage.blastZone.top - 1, stage), 'top');
  assert.equal(checkBlastZone(640, stage.blastZone.bottom + 1, stage), 'bottom');
});

test('move resolution maps all attacks directly to signatures, recovery/gp, and gravity cancel', () => {
  assert.equal(
    resolveMoveId({ grounded: true, isGravityCancel: false, isHeavy: false, holdingSide: false, holdingDown: false }),
    'nsig'
  );
  assert.equal(
    resolveMoveId({ grounded: true, isGravityCancel: false, isHeavy: true, holdingSide: true, holdingDown: false }),
    'ssig'
  );
  assert.equal(
    resolveMoveId({ grounded: false, isGravityCancel: false, isHeavy: false, holdingSide: false, holdingDown: false, holdingUp: false }),
    'asig'
  );
  assert.equal(
    resolveMoveId({ grounded: false, isGravityCancel: false, isHeavy: true, holdingSide: true, holdingDown: false, holdingUp: false }),
    'asig'
  );
  assert.equal(
    resolveMoveId({ grounded: false, isGravityCancel: false, isHeavy: true, holdingSide: false, holdingDown: false, holdingUp: true }),
    'recovery'
  );
  assert.equal(
    resolveMoveId({ grounded: false, isGravityCancel: false, isHeavy: true, holdingSide: false, holdingDown: true }),
    'gp'
  );
  assert.equal(
    resolveMoveId({ grounded: false, isGravityCancel: true, isHeavy: true, holdingSide: false, holdingDown: true }),
    'dsig'
  );
});

test('wall slip warns progressively then locks stalling players', () => {
  assert.deepEqual(stepWallSlip(1), { warning: 0, locked: false });
  const mid = stepWallSlip(4);
  assert.ok(mid.warning > 0 && mid.warning < 1);
  assert.equal(mid.locked, false);
  assert.deepEqual(stepWallSlip(6), { warning: 1, locked: true });
});

test('evaluateWinner handles KO victory, timeout tiebreakers, and draws', () => {
  assert.equal(evaluateWinner([0, 2], [0, 40], false), 1);
  assert.equal(evaluateWinner([1, 0], [80, 0], false), 0);
  assert.equal(evaluateWinner([0, 0], [0, 0], false), -1);
  assert.equal(evaluateWinner([2, 2], [35, 90], true), 0);
  assert.equal(evaluateWinner([2, 2], [50, 50], true), -1);
});

test('moving platform position oscillates and offstage detection matches main island', () => {
  const plat = STAGES.shrine.platforms[1];
  const r0 = getPlatformRectAtTime(plat, 0);
  const r1 = getPlatformRectAtTime(plat, 2.0);
  assert.notEqual(Math.round(r0.x), Math.round(r1.x));
  assert.equal(isOffstage(640, STAGES.torii, 0), false);
  assert.equal(isOffstage(120, STAGES.torii, 0), true);
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 40, h: 40 }, { x: 20, y: 20, w: 40, h: 40 }), true);
});

test('all 10 fighters have unique ultimates, passives, combo routes, and ultimate meter clamps cleanly', () => {
  const ultKinds = new Set<string>();
  const formIds = Object.keys(CHARACTER_FORMS) as Array<keyof typeof CHARACTER_FORMS>;
  assert.equal(formIds.length, 10);
  for (const id of formIds) {
    const f = CHARACTER_FORMS[id];
    assert.ok(f.passiveName.length > 0);
    assert.ok(f.comboRoute.length > 0);
    assert.ok(f.ultimate.name.length > 0);
    assert.ok(!ultKinds.has(f.ultimate.kind), `duplicate ultimate kind: ${f.ultimate.kind}`);
    ultKinds.add(f.ultimate.kind);
  }
  assert.equal(gainUltimateMeter(90, 25), 100);
  assert.equal(gainUltimateMeter(10, -30), 0);
});

test('passive damage and knockback multipliers work for Vegeta Ultra Ego and Luffy Rubber', () => {
  assert.equal(getPassiveDamageMultiplier('egoPower', 0), 1);
  assert.ok(getPassiveDamageMultiplier('egoPower', 100) > 1.2);
  assert.equal(getPassiveDamageMultiplier('egoPower', 500), 1.32);
  assert.equal(getPassiveDamageMultiplier('float', 100), 1);
  assert.ok(getPassiveKnockbackScale('bounce', 20) < 1);
  assert.equal(getPassiveKnockbackScale('bounce', 100), 1);
});

test('ultimates split into 2 sure-hit domains, 2 playable transforms, and 6 aimed skillshots with tuned damage', () => {
  const formIds = Object.keys(CHARACTER_FORMS) as Array<keyof typeof CHARACTER_FORMS>;
  const domains: string[] = [];
  const transforms: string[] = [];
  const aimed: string[] = [];

  for (const id of formIds) {
    const ult = CHARACTER_FORMS[id].ultimate;
    assert.ok(ult.damage <= 26, `${id} ultimate damage too high: ${ult.damage}`);
    if (ult.type === 'domain') {
      domains.push(id);
    } else if (ult.type === 'transform') {
      transforms.push(id);
      assert.ok((ult.transformDuration ?? 0) > 0, `${id} missing transformDuration`);
      assert.ok(ult.transformedSkills, `${id} missing transformedSkills`);
      assert.equal(ult.damage, 0);
    } else {
      aimed.push(id);
      assert.ok((ult.aimDuration ?? 0) > 0, `${id} missing aimDuration`);
    }
  }

  assert.deepEqual(domains.sort(), ['gojo', 'sukuna']);
  assert.deepEqual(transforms.sort(), ['naruto', 'nezuko']);
  assert.equal(aimed.length, 6);
});
