/* Chapter60: given same-frequency photon count in a fixed window, not a detector experiment. */
(() => {
  'use strict';
  function freeze(value) {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  }
  const fail = code => freeze({ok:false,code});
  const keys = ['core','frequency_THz','photon_count','window_s'];
  function evaluate(request) {
    if (!request || typeof request!=='object' || Array.isArray(request)) return fail('invalid_request');
    if (Object.keys(request).length!==keys.length || Object.keys(request).some(key=>!keys.includes(key))) return fail('invalid_fields');
    const {core,frequency_THz:f,photon_count:N,window_s:window} = request;
    if (!['A','B'].includes(core)) return fail('invalid_core');
    if (typeof f!=='number' || !Number.isFinite(f) || ![200,300,400,500,600,1000].includes(f)) return fail('unsupported_frequency');
    if (typeof N!=='number' || !Number.isInteger(N) || ![0,1,2,4,8].includes(N)) return fail('unsupported_count');
    if (typeof window!=='number' || window!==1) return fail('unsupported_window');
    if (core==='A' && !(f!==1000 && N===4 || f===500 && N===8)) return fail('outside_core_domain');
    if (core==='B' && !(f===500 || f===1000 && N===4)) return fail('outside_core_domain');
    const h=6.63e-34,frequency=f*1e12,epsilon=h*frequency,total=N*epsilon,power=total/window;
    return freeze({ok:true,schema_id:'ch60.photon-window.v1',source_kind:'given_deterministic_model',
      condition:{core,frequency_THz:f,frequency_Hz:frequency,photon_count:N,window_s:window,h_J_s:h},
      h_J_s:h,frequency_THz:f,frequency_Hz:frequency,photon_count:N,window_s:window,
      photon_energy_J:epsilon,total_energy_J:total,window_average_power_W:power,
      energy_per_count_J:N===0?null:total/N,energy_per_count_defined:N!==0,
      undefined_reason:N===0?'no_photons_in_window':null,
      conditional_photon_energy_is_hypothetical:N===0,
      h_policy:'course_approximation_not_exact_SI',
      limitations:['given_monochromatic_count_not_detection_measurement','window_average_not_instantaneous_power',
        'count_symbols_not_trajectories_sizes_or_arrival_times','not_blackbody_spectrum_or_photoelectric_current',
        'photon_count_not_atomic_level_index','no_motion_time_series_or_mechanical_vectors']});
  }
  globalThis.Ch60Science=Object.freeze({evaluate});
})();
/* CH60_KERNEL_END_v1 */
