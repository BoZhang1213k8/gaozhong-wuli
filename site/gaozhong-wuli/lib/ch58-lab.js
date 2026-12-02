/* Chapter 58: stationary single turn, prescribed linear external field, independent loads. */
(() => {
  'use strict';
  function freeze(value) {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  }
  const clean = value => value === 0 ? 0 : value;
  const fail = code => freeze({ok:false,code});
  const loads = Object.freeze({R1:1,R2:2,R4:4,R8:8});
  const allowed = ['core','initial_Bz_T','external_B_rate_T_per_s','load_state','t_s'];
  function evaluate(request) {
    if (!request || typeof request!=='object' || Array.isArray(request)) return fail('invalid_request');
    if (Object.keys(request).some(key=>!allowed.includes(key))) return fail('unsupported_parameter');
    const {core,initial_Bz_T:B0,external_B_rate_T_per_s:k,load_state:load,t_s:t} = request;
    if (!['A','B'].includes(core)) return fail('invalid_core');
    if (typeof B0!=='number' || ![.5,2].includes(B0)) return fail('invalid_initial_field');
    if (typeof k!=='number' || ![-.4,-.2,0,.2,.4].includes(k)) return fail('unsupported_rate');
    if (typeof load!=='string' || ![...Object.keys(loads),'open'].includes(load)) return fail('invalid_load');
    if (typeof t!=='number' || !Number.isFinite(t) || t<0 || t>1) return fail('invalid_time');
    if (core==='A' && (load!=='R2' || B0===2&&k!==.2)) return fail('outside_core_domain');
    if (core==='B' && (B0!==.5 || k!==.2 && !(k===.4 && load==='open'))) return fail('outside_core_domain');
    const closed=load!=='open',R=closed?loads[load]:null,G=closed?1/R:0;
    const interior=t>0&&t<1,B=B0+k*t,phi=.02*B,slope=clean(.02*k);
    const c={core,initial_Bz_T:B0,external_B_rate_T_per_s:clean(k),area_m2:.02,load_state:load,
      total_resistance_ohm:R,conductance_S:G,circuit_closed:closed,positive_normal_unit:[0,0,1],
      positive_circulation_viewed_from:'+z',positive_current_circulation:'counterclockwise',
      valid_dynamic_interval_s:{lower:0,upper:1,lower_included:false,upper_included:false}};
    const endpoint='endpoint_transient_not_modeled';
    const m={ok:true,schema_id:'ch58.induction.v1',source_kind:'given_deterministic_model',condition:c,
      t_s:clean(t),dynamic_quantities_applicable:interior,endpoint_reason:interior?null:endpoint,
      external_Bz_T:B,external_B_T:[0,0,B],external_B_direction:'+z',flux_Wb:phi,
      segment_flux_slope_Wb_per_s:slope,instantaneous_flux_rate_Wb_per_s:interior?slope:null,
      circuit_closed:closed,open_circuit:!closed,load_state:load,total_resistance_ohm:R,conductance_S:G,
      emf_V:null,conduction_current_A:null,current_sign:null,current_circulation_direction:null,
      induced_field_direction:null,induced_field_direction_unit:null,load_dissipation_W:null,
      closed_load_I2R_W:null,closed_load_emf_I_W:null,closed_load_power_identity_applicable:interior&&closed,
      closed_load_power_identity_equal:null,source_total_input_power_W:null,
      source_power_reason:'source_storage_and_full_coupling_not_modeled',induced_field_magnitude_T:null,
      induced_field_magnitude_reason:'direction_only_strength_not_modeled',null_reasons:{}};
    if (!interior) {
      for(const key of ['instantaneous_flux_rate_Wb_per_s','emf_V','conduction_current_A','current_sign',
        'current_circulation_direction','induced_field_direction','induced_field_direction_unit',
        'load_dissipation_W','closed_load_I2R_W','closed_load_emf_I_W','closed_load_power_identity_equal']) m.null_reasons[key]=endpoint;
      return freeze(m);
    }
    const emf=clean(-slope),I=closed?clean(emf/R):0,sign=Math.sign(I);
    Object.assign(m,{emf_V:emf,conduction_current_A:I,current_sign:sign});
    if(sign) Object.assign(m,{current_circulation_direction:sign>0?'counterclockwise':'clockwise',
      induced_field_direction:sign>0?'+z':'-z',induced_field_direction_unit:[0,0,sign]});
    else for(const key of ['current_circulation_direction','induced_field_direction','induced_field_direction_unit'])
      m.null_reasons[key]=closed?'zero_current_no_direction':'open_circuit_no_sustained_conduction_current';
    if(closed) {
      // Two independently evaluated expressions are retained, including binary64 rounding.
      Object.assign(m,{load_dissipation_W:I*I*R,closed_load_I2R_W:I*I*R,closed_load_emf_I_W:emf*I,
        closed_load_power_identity_equal:true});
    } else {
      m.load_dissipation_W=0;
      for(const key of ['closed_load_I2R_W','closed_load_emf_I_W','closed_load_power_identity_equal'])
        m.null_reasons[key]='closed_load_identity_not_applicable_open';
    }
    return freeze(m);
  }
  globalThis.Ch58Science=Object.freeze({evaluate});
})();
/* CH58_KERNEL_END_v1 */
