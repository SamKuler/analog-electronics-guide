// Bias sets: current in mA, transconductance in mS, resistances in kΩ.
const biasPoints = {
  CH7: { tail: 1, gm: 19.3, rc: 4.7 },
  "D27-Q": { tail: 2, gm: 40, rc: 4.7 },
  "S-03": { tail: 1.2, gm: 600 / 25.9, rc: 3.9 },
};

const common = { bias: "CH7", tailResistance: 20, mismatch: 0, vcm: 10, vid: 0 };
export const pairCases = {
  "S-02": { label: "S-02 · 有限尾阻与失配", values: common },
  "S-01": { label: "S-01 · 输入坐标", values: { ...common, vcm: 0, vid: 10 } },
  "S-03": {
    label: "S-03 · 理想尾源",
    values: { ...common, bias: "S-03", tailResistance: Infinity, vcm: 0, vid: 1 },
  },
  "D27-Q": {
    label: "D27-Q · 差模分流",
    values: { ...common, bias: "D27-Q", vcm: 0, vid: 10 },
  },
};

export function pairModel({ bias, tailResistance, mismatch }) {
  const { tail, gm, rc } = biasPoints[bias];
  const rc1 = rc * (1 + mismatch / 100);
  const rc2 = rc;
  const gc = gm / (1 + 2 * gm * tailResistance);
  const ad1 = -rc1 * gm / 2;
  const ac1 = -rc1 * gc;
  const ad = -(rc1 + rc2) * gm / 2;
  const ac = (rc2 - rc1) * gc;
  const iq = tail / 2;
  const offset = (rc2 - rc1) * iq * 1000;
  return { gm, gc, iq, rc1, rc2, offset, ad1, ac1, ad, ac };
}

// Voltages are in mV. mS × mV gives µA, and µA × kΩ gives mV.
export function pairSample({ gm, gc, iq, rc1, rc2 }, vcm, vid) {
  const shared = gc * vcm;
  const split = gm * vid / 2;
  const di1 = shared + split;
  const di2 = shared - split;
  const vo1 = -rc1 * di1;
  const vo2 = -rc2 * di2;
  return {
    v1: 1200 + vcm + vid / 2, v2: 1200 + vcm - vid / 2,
    ve: vcm - shared / gm, di1, di2, i1: iq + di1 / 1000, i2: iq + di2 / 1000,
    vo1, vo2, vod: vo1 - vo2,
  };
}
