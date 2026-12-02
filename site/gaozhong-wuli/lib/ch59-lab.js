/* Chapter 59: prescribed vacuum plane wave and a labelled crest, not a network simulator. */
(() => {
  'use strict';
  function freeze(value) {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  }
  const fail = code => freeze({ok:false,code});
  const allowed = ['core','frequency_MHz','receiver_distance_m','amplitude_V_per_m','t_ns'];
  function evaluate(request) {
    if (!request || typeof request!=='object' || Array.isArray(request)) return fail('invalid_request');
    if (Object.keys(request).some(key=>!allowed.includes(key))) return fail('unsupported_parameter');
    const {core,frequency_MHz:f,receiver_distance_m:L,amplitude_V_per_m:E0,t_ns:t} = request;
    if (!['A','B'].includes(core)) return fail('invalid_core');
    if (typeof f!=='number' || ![50,100,150,200,400].includes(f)) return fail('unsupported_frequency');
    if (typeof L!=='number' || ![0,3,6,9,12].includes(L)) return fail('unsupported_distance');
    if (typeof E0!=='number' || ![1,2].includes(E0)) return fail('unsupported_amplitude');
    if (typeof t!=='number' || !Number.isFinite(t) || t<0 || t>40) return fail('invalid_time');
    if (core==='A' && (L!==6 || E0===2&&f!==100)) return fail('outside_core_domain');
    if (core==='B' && (E0!==1 || f!==100&&!(f===200&&L===6))) return fail('outside_core_domain');
    const c=300000000,frequency=f*1000000,wavelength=c/frequency,period_ns=1000/f;
    const delay_s=L/c,delay_ns=L/.3,phase=f*(t-5)/1000,quarter=4*phase;
    const raw=Math.cos(2*Math.PI*phase);
    const exactQuarter=Number.isInteger(t) && t%5===0 && Number.isInteger(quarter);
    const cosine=exactQuarter?[1,0,-1,0][((quarter%4)+4)%4]:raw;
    const E=E0*cosine,B=E/c,ratio=L===0?null:L/delay_s;
    return freeze({ok:true,schema_id:'ch59.vacuum-wave.v1',source_kind:'given_deterministic_model',
      condition:{core,frequency_MHz:f,frequency_Hz:frequency,receiver_distance_m:L,
        amplitude_V_per_m:E0,vacuum_speed_m_per_s:c,probe_x_m:1.5,
        propagation_direction_unit:[1,0,0],electric_axis_unit:[0,1,0],magnetic_axis_unit:[0,0,1]},
      t_ns:t,frequency_Hz:frequency,inverse_frequency_s:1/frequency,wavelength_m:wavelength,
      period_ns,vacuum_speed_m_per_s:c,marked_crest_x_m:.3*t,
      receiver_distance_m:L,ideal_one_way_time_s:delay_s,ideal_one_way_time_ns:delay_ns,
      ordinary_distance_time_ratio_m_per_s:ratio,ordinary_ratio_applicable:L!==0,
      ordinary_ratio_reason:L===0?'zero_path_zero_time_quotient_undefined':null,
      marked_crest_has_reached_receiver:t>=delay_ns,
      probe_x_m:1.5,probe_phase_turns:phase,probe_raw_cosine_binary64:raw,
      probe_exact_quadrant_used:exactQuarter,probe_phase_cosine:cosine,
      probe_cosine_raw_minus_evaluated:raw-cosine,
      probe_Ey_V_per_m:E,probe_Bz_T:B,probe_E_V_per_m:[0,E,0],probe_B_T:[0,0,B],
      peak_E_V_per_m:E0,peak_B_T:E0/c,
      relative_peak_field_energy_density:E0*E0,relative_probe_field_energy_density:E*E,
      relative_energy_reference:'same_vacuum_peak_E0_1_V_per_m',
      absolute_energy_density_J_per_m3:null,radiation_dose:null,
      limitations:['prescribed_plane_wave_not_antenna_or_medium','marked_crest_not_particle_or_first_wavefront',
        'one_way_path_time_not_network_latency','relative_field_energy_not_dose',
        'five_time_samples_for_marked_crest_not_frequency_estimation']});
  }
  globalThis.Ch59Science=Object.freeze({evaluate});
})();
/* CH59_KERNEL_END_v1 */
