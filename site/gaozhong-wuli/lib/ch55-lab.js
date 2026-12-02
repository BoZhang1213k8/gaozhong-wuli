/* Chapter 55: deterministic teaching models, not measured energy-system data. */
(() => {
  'use strict';
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  const failure = code => freeze({ok:false,code});

  function task(request) {
    if (!request || typeof request !== 'object' || Array.isArray(request)) return failure('invalid_request');
    const useful = request.useful_kJ, percent = request.eta_percent;
    if (!finite(useful) || useful <= 0 || useful > 1e6) return failure('invalid_useful_energy');
    if (!finite(percent) || percent < 0 || percent > 100) return failure('invalid_efficiency');
    const eta = percent / 100;
    const input = eta > 0 ? useful / eta : null;
    if (percent > 0 && (eta === 0 || !Number.isFinite(input) || !Number.isFinite(1 / eta))) return failure('arithmetic_nonfinite');
    const environment = input === null ? null : input - useful;
    return freeze({
      ok:true, schema_id:'ch55.task.v1', source_kind:'fictional_deterministic_model',
      condition:{useful_kJ:useful,eta_percent:percent}, eta,
      status:percent === 0 ? 'unattainable_finite_input' : percent === 100 ? 'ideal_lossless' : 'finite_input',
      useful_target_kJ:useful, input_kJ:input, environment_kJ:environment,
      delivered_useful_kJ:input === null ? null : useful,
      inverse_eta:eta > 0 ? 1 / eta : null,
      balance_residual_kJ:input === null ? null : input - useful - environment,
      exergy_kJ:null,
      limits:'Generic energy converter; not a heat-engine or heat-pump model. No temperature or recoverable-work calculation.'
    });
  }

  function day(request) {
    if (!request || typeof request !== 'object' || Array.isArray(request)) return failure('invalid_request');
    const capacity = request.capacity_kWh, initial = request.initial_kWh;
    const chargeEta = request.charge_efficiency, dischargeEta = request.discharge_efficiency;
    const generation = request.generation_kWh, demand = request.demand_kWh;
    if (!finite(capacity) || capacity < 0 || capacity > 100) return failure('invalid_capacity');
    if (!finite(initial) || initial < 0 || initial > capacity) return failure('invalid_initial_inventory');
    if (!finite(chargeEta) || chargeEta <= 0 || chargeEta > 1 || !finite(dischargeEta) || dischargeEta <= 0 || dischargeEta > 1) return failure('invalid_storage_efficiency');
    if (![generation,demand].every(values => Array.isArray(values) && values.length === 4 && values.every(v => finite(v) && v >= 0 && v <= 1e6))) return failure('invalid_profile');
    const rows = [];
    let stock = initial;
    for (let i = 0; i < 4; i++) {
      const g = generation[i], d = demand[i], start = stock;
      const direct = Math.min(g,d), surplus = g - direct, deficit = d - direct;
      // Bound actual energy flows before conversion; a multiply/divide round trip
      // must not create negative curtailment or withdraw more than the inventory.
      const chargeInput = Math.min(surplus,(capacity - start) / chargeEta);
      const chargeStored = Math.min(capacity - start,chargeInput * chargeEta);
      const curtailed = surplus - chargeInput;
      const dischargeWithdrawal = Math.min(start,deficit / dischargeEta);
      const dischargeOutput = Math.min(deficit,dischargeWithdrawal * dischargeEta);
      const chargeLoss = chargeInput - chargeStored;
      const dischargeLoss = dischargeWithdrawal - dischargeOutput;
      stock = start + chargeStored - dischargeWithdrawal;
      const served = direct + dischargeOutput, unmet = d - served;
      const row = {
        period:i + 1,start_h:i * 6,end_h:(i + 1) * 6,duration_h:6,
        generation_kWh:g,demand_kWh:d,generation_average_kW:g / 6,demand_average_kW:d / 6,
        stock_start_kWh:start,direct_kWh:direct,charge_input_kWh:chargeInput,
        charge_stored_kWh:chargeStored,charge_loss_kWh:chargeLoss,
        discharge_output_kWh:dischargeOutput,discharge_withdrawal_kWh:dischargeWithdrawal,
        discharge_loss_kWh:dischargeLoss,curtailed_kWh:curtailed,
        served_kWh:served,unmet_kWh:unmet,stock_end_kWh:stock,
        balance_residual_kWh:g + start - served - curtailed - chargeLoss - dischargeLoss - stock,
        demand_residual_kWh:d - served - unmet
      };
      if (!Object.values(row).every(Number.isFinite)) return failure('arithmetic_nonfinite');
      rows.push(row);
    }
    const sum = key => rows.reduce((total,row) => total + row[key],0);
    const totals = {};
    for (const key of ['generation_kWh','demand_kWh','direct_kWh','charge_input_kWh','charge_stored_kWh','charge_loss_kWh','discharge_output_kWh','discharge_withdrawal_kWh','discharge_loss_kWh','curtailed_kWh','served_kWh','unmet_kWh']) totals[key] = sum(key);
    totals.stock_initial_kWh = initial;
    totals.stock_final_kWh = stock;
    totals.loss_kWh = totals.charge_loss_kWh + totals.discharge_loss_kWh;
    totals.balance_residual_kWh = totals.generation_kWh + initial - totals.served_kWh - totals.curtailed_kWh - totals.loss_kWh - stock;
    totals.demand_residual_kWh = totals.demand_kWh - totals.served_kWh - totals.unmet_kWh;
    return freeze({
      ok:true,schema_id:'ch55.day.v1',source_kind:'fictional_deterministic_model',
      condition:{capacity_kWh:capacity,initial_kWh:initial,charge_efficiency:chargeEta,discharge_efficiency:dischargeEta,generation_kWh:[...generation],demand_kWh:[...demand]},
      rows,totals,
      limits:'Four uniform 6-hour blocks, no grid/backup, no self-discharge, no charge/discharge power limits. Curtailed energy is unallocated generation budget, not vanished energy. No emissions/cost or real-site prediction.'
    });
  }

  globalThis.Ch55Science = Object.freeze({task,day});
})();
/* CH55_KERNEL_END_v1 */
