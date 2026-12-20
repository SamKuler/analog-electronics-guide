// 电阻用 kΩ，电流用 mA，频率用 kHz；诊断模式以器件给出的输出范围为限。
export const feedbackCases = {
  "O-03": {
    label: "O-03 · 反相器全边界",
    values: {
      experiment: "limits", mode: "inverting", inputAmplitude: 1.2, frequency: 8,
      inputResistance: 8.2, feedbackResistance: 39, loadResistance: 4.7,
      outputRange: 8.5, commonMode: 8, currentLimit: 8, gbw: 800, slewRate: 0.6,
    },
  },
  "O-12": {
    label: "O-12 · 综合反相器诊断",
    values: {
      experiment: "limits", mode: "inverting", inputAmplitude: 0.8, frequency: 20,
      inputResistance: 10, feedbackResistance: 100, loadResistance: 1,
      outputRange: 10, commonMode: 9, currentLimit: 5, gbw: 1100, slewRate: 0.3,
    },
  },
};

export function calculateFeedback(params) {
  const { mode, inputAmplitude, inputResistance, feedbackResistance, openLoopGain } = params;
  const inverting = mode === "inverting";
  const ratio = feedbackResistance / inputResistance;
  const noiseGain = 1 + ratio;
  const idealGain = inverting ? -ratio : noiseGain;
  const idealPeak = Math.abs(idealGain) * inputAmplitude;
  if (params.experiment === "basic") {
    const finiteGain = idealGain * openLoopGain / (openLoopGain + noiseGain);
    const requestedOutputPeak = Math.abs(finiteGain) * inputAmplitude;
    return {
      ...params, idealGain, idealPeak, finiteGain, requestedOutputPeak,
      clipped: requestedOutputPeak > params.supplyRail,
    };
  }

  const commonModePeak = inverting ? 0 : inputAmplitude;
  const loadCurrent = idealPeak / params.loadResistance;
  const feedbackCurrent = idealPeak / (inverting ? feedbackResistance : feedbackResistance + inputResistance);
  const outputCurrent = loadCurrent + feedbackCurrent;
  const bandwidth = params.gbw / noiseGain;
  const slewRequired = 2 * Math.PI * params.frequency * idealPeak / 1000;
  const frequencyRatio = params.frequency / bandwidth;
  const checks = {
    swing: [idealPeak, params.outputRange],
    commonMode: [commonModePeak, params.commonMode],
    current: [outputCurrent, params.currentLimit],
    bandwidth: [params.frequency, bandwidth],
    slew: [slewRequired, params.slewRate],
  };
  const failed = Object.keys(checks).filter(key => checks[key][0] > checks[key][1]);
  return {
    ...params, idealGain, idealPeak, commonModePeak, noiseGain, loadCurrent, feedbackCurrent,
    outputCurrent, bandwidth, slewRequired, checks, failed,
    smallSignalPeak: idealPeak / Math.hypot(1, frequencyRatio),
    lagDegrees: Math.atan(frequencyRatio) * 180 / Math.PI,
  };
}

export function outputAt(model, phaseRadians) {
  const input = model.inputAmplitude * Math.sin(phaseRadians);
  if (model.experiment === "limits") return model.idealGain * input;
  return Math.max(-model.supplyRail, Math.min(model.supplyRail, model.finiteGain * input));
}
