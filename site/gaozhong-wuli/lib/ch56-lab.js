/* Chapter 56: given-calibration, steady long-wire teaching model; not measured data. */
(() => {
  'use strict';
  function freeze(value) {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  }
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const fail = code => freeze({ok:false,code});
  function field(request) {
    if (!request || typeof request !== 'object' || Array.isArray(request)) return fail('invalid_request');
    const {current_A:I,x_m:x,y_m:y,background_uT:background} = request;
    if (!finite(I) || Math.abs(I)>10) return fail('invalid_current');
    // Only the two explicitly calibrated observation points are supported.
    if (!((x===0 && y===.1) || (x===.1 && y===0))) return fail('unsupported_point');
    if (!Array.isArray(background) || background.length!==2 || !background.every(v=>finite(v) && Math.abs(v)<=20)) return fail('invalid_background');
    const wire = x===0 ? [-2*I,0] : [0,2*I];
    const total = wire.map((v,i)=>v+background[i]);
    const magnitude = Math.hypot(...total), defined = magnitude!==0;
    const direction = !defined ? null : total[1]===0 ? total[0]>0?'right':'left' : total[0]===0 ? total[1]>0?'up':'down' : 'oblique';
    return freeze({ok:true,schema_id:'ch56.field.v1',source_kind:'fictional_deterministic_model',
      condition:{current_A:I,x_m:x,y_m:y,r_m:.1,background_uT:[...background]},
      wire_uT:wire,total_uT:total,magnitude_uT:magnitude,direction_defined:defined,direction,
      angle_deg:defined?Math.atan2(total[1],total[0])*180/Math.PI:null,
      composition_residual_uT:total.map((v,i)=>v-wire[i]-background[i]),
      limits:'Given calibration at radius 0.10 m; +z out of page. Independent steady states; fixed needle pivot, stable-equilibrium direction only. No transient, trajectory, force or needle dynamics; no local geomagnetic measurement.'});
  }
  globalThis.Ch56Science=Object.freeze({field});
})();
/* CH56_KERNEL_END_v1 */
