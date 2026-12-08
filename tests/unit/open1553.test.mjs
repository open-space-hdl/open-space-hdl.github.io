// Open1553 in the Composer: the clock frequency generic and its rules, the transceiver and strap pins at the top level,
// the interfaces that follow the optional parts of the core, and the timing exceptions of its asynchronous inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addInstance, createDesign, setGeneric, updateDomain } from '../../assets/composer/js/model/design.js';
import { resolve } from '../../assets/composer/js/model/resolver.js';
import { loadCatalog } from './helpers.mjs';

const cat = loadCatalog();

/**
 * One core in a clock domain of the given frequency, with the given generics.
 * @param {number} hz
 * @param {Record<string, unknown>} [generics]
 */
function core(hz, generics = {}) {
  let d = addInstance(createDesign('t'), cat, 'open1553/o1553_core', { x: 0, y: 0 }).design;
  d = updateDomain(d, d.clockDomains[0].id, { frequencyHz: hz });
  for (const [name, value] of Object.entries(generics)) d = setGeneric(d, cat, 'mil0', name, value).design;
  return resolve(cat, d);
}

/** @param {ReturnType<typeof resolve>} r @param {string} rule */
const checksOf = (r, rule) => r.checks.filter((c) => c.rule === rule);

test('ClkFreq_g follows the clock, and the clock is a multiple of 2 MHz from 16 MHz to 400 MHz', () => {
  for (const hz of [16e6, 100e6, 150e6, 400e6]) {
    const r = core(hz);
    assert.equal(r.byId.get('mil0')?.generics.ClkFreq_g, hz);
    assert.deepEqual(r.checks.filter((c) => c.severity === 'error').map((c) => c.message), [], `${hz} Hz`);
  }
  const odd = checksOf(core(125e6), 'clock_freq_multiple');
  assert.equal(odd.length, 1);
  assert.equal(odd[0].severity, 'error');
  assert.match(odd[0].message, /^mil0: Clk runs at 125 MHz; it must lie within 0 % of a multiple of 2 MHz\.$/);
  for (const hz of [14e6, 402e6]) {
    const range = checksOf(core(hz), 'generic_range');
    assert.equal(range.length, 1, `${hz} Hz`);
    assert.equal(range[0].severity, 'error');
    assert.match(range[0].message, /ClkFreq_g = \d+ must be from 16000000 to 400000000/);
  }
});

test('below 20 MHz the bus monitor beside the data block transfer engine gives a warning', () => {
  const both = { IncludeBm_g: true, IncludeDbt_g: true };
  const low = checksOf(core(18e6, both), 'generic_range');
  assert.equal(low.length, 1);
  assert.equal(low[0].severity, 'warning');
  assert.match(low[0].message, /ClkFreq_g = 18000000 must be at least 20000000 \(with the bus monitor and the data block transfer engine/);
  assert.deepEqual(checksOf(core(20e6, both), 'generic_range'), []);
  assert.deepEqual(checksOf(core(18e6, { IncludeDbt_g: true }), 'generic_range'), []);
  assert.deepEqual(checksOf(core(18e6, { IncludeBm_g: true }), 'generic_range'), []);
});

test('a scrub period is 0 or at least 1 ms', () => {
  assert.deepEqual(checksOf(core(100e6, { ScrubPeriod_g: 0.001 }), 'generic_range'), []);
  const short = checksOf(core(100e6, { ScrubPeriod_g: 0.0005 }), 'generic_range');
  assert.equal(short.length, 1);
  assert.equal(short[0].severity, 'error');
});

test('the transceivers and the address straps are pins of the top level, with false paths into the synchronisers', () => {
  const r = core(100e6);
  const pins = r.topPorts.filter((p) => p.kind === 'interface').map((p) => `${p.name} ${p.dir}`);
  assert.deepEqual(pins, [
    'mil0_Bus_TxP out', 'mil0_Bus_TxN out', 'mil0_Bus_TxInh out', 'mil0_Bus_RxEn out', 'mil0_Bus_RxP in', 'mil0_Bus_RxN in',
    'mil0_Rt_Addr in', 'mil0_Rt_AddrParity in',
  ]);
  const fp = r.constraints.filter((c) => c.kind === 'false_path');
  assert.deepEqual(fp.map((c) => c.from), [['mil0_Bus_RxP', 'mil0_Bus_RxN', 'mil0_Rt_Addr', 'mil0_Rt_AddrParity']]);
  const io = r.constraints.filter((c) => c.kind === 'io_register');
  assert.deepEqual(io.map((c) => c.ports), [['mil0_Bus_TxP', 'mil0_Bus_TxN', 'mil0_Bus_TxInh']]);
});

test('the interfaces of the bus controller and the bus monitor exist only with their generics', () => {
  const names = (/** @type {Record<string, unknown>} */ g) => {
    const b = cat.block('open1553/o1553_core');
    return cat.ports(b, cat.genericValues(b, g)).map((p) => p.itf.name);
  };
  const rt = names({});
  for (const n of ['BcTick', 'BcFrame', 'BcFrameNum', 'ErrInjRole', 'ErrInjBm']) assert.ok(!rt.includes(n), n);
  for (const n of ['S_AxiLite', 'Irq', 'Bus', 'RtAddr', 'RtInd', 'RtSyncData', 'ErrInj']) assert.ok(rt.includes(n), n);
  const bc = names({ IncludeBc_g: true });
  for (const n of ['BcTick', 'BcFrame', 'BcFrameNum', 'ErrInjRole']) assert.ok(bc.includes(n), n);
  assert.ok(!bc.includes('ErrInjBm'));
  assert.ok(names({ IncludeBm_g: true }).includes('ErrInjBm'));
});
