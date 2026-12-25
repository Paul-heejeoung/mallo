// 신호음: 소리 장치는 한동안 조용하면 쉬고, 다음 신호음에 다시 깨어난다
import test from 'node:test';
import assert from 'node:assert/strict';
test('신호음이 끝나고 15초가 지나면 소리 장치를 쉬게 하고, 그 전에 다시 울리면 그대로 둔다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const did = []; const node = () => ({ connect: (x) => x, start() {}, stop() {}, type: '', frequency: { setValueAtTime() {}, linearRampToValueAtTime() {} }, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } });
  globalThis.AudioContext = class { state = 'running'; currentTime = 0; destination = {}; createOscillator() { return node(); } createGain() { return node(); } async suspend() { did.push('쉼'); this.state = 'suspended'; } async resume() { did.push('깸'); this.state = 'running'; } };
  const { tone, awake } = await import('../ui/signals.js'); assert.equal(awake(), false); tone('heard'); assert.equal(awake(), true); t.mock.timers.tick(14000); assert.deepEqual(did, []); tone('done'); t.mock.timers.tick(14000); assert.deepEqual(did, [], '말씀을 나누는 동안에는 켜 둔다');
  t.mock.timers.tick(3000); assert.deepEqual(did, ['쉼']); assert.equal(awake(), false); tone('listen'); assert.deepEqual(did, ['쉼', '깸']); assert.equal(awake(), true); delete globalThis.AudioContext;
});
