/* Chapter 57: independent static conditions in a given uniform external field. */
(() => {
  'use strict';
  function freeze(value) {
    if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
    return value;
  }
  const clean = value => value === 0 ? 0 : value;
  const fail = code => freeze({ok:false,code});
  const requestObject = value => value && typeof value === 'object' && !Array.isArray(value);
  function force(request) {
    if (!requestObject(request)) return fail('invalid_request');
    const {current_A:I,alignment} = request;
    if (typeof I !== 'number' || !Number.isInteger(I) || Math.abs(I)>4) return fail('invalid_current');
    if (!['perpendicular','parallel'].includes(alignment)) return fail('invalid_alignment');
    const perpendicular = alignment==='perpendicular';
    // +x wire, +z external B: magnetic force is -y for positive I. This is not net force.
    const Fy = perpendicular ? clean(-I/10) : 0, magnitude = Math.abs(Fy);
    const valid = perpendicular && I!==0;
    const axis = perpendicular ? [1,0,0] : [0,0,1];
    return freeze({ok:true,schema_id:'ch57.force.v1',source_kind:'given_deterministic_model',
      condition:{current_A:clean(I),alignment,external_B_T:[0,0,.5],length_m:.2,wire_axis_unit:axis},
      force_B_N:[0,Fy,0],force_B_magnitude_N:magnitude,
      force_B_direction:Fy===0?null:Fy>0?'+y':'-y',
      current_flow_direction:I===0?null:axis.map(v=>clean(v*Math.sign(I))),
      external_B_T:[0,0,.5],external_B_magnitude_T:.5,
      perpendicular_to_B:perpendicular,perpendicular_B_estimate_valid:valid,
      ordinary_quotient_T:I===0?null:magnitude/(Math.abs(I)*.2),
      B_from_perpendicular_ratio_T:valid?magnitude/(Math.abs(I)*.2):null,
      ratio_invalid_reason:valid?null:I===0?'zero_current_0_over_0':'outside_perpendicular_formula_domain',
      limits:'Given B and fixed support. F_B is magnetic force, not net force. No motion, self-field, reaction or switching transient; perpendicular estimator needs nonzero I and a perpendicular wire.'});
  }
  const trig = Object.freeze({0:[0,1],60:[Math.sqrt(3)/2,.5],90:[1,0],120:[Math.sqrt(3)/2,-.5],180:[0,-1]});
  function flux(request) {
    if (!requestObject(request)) return fail('invalid_request');
    const {base_theta_deg:theta,normal_sign:sign} = request;
    if (typeof theta !== 'number' || !Object.hasOwn(trig,theta)) return fail('unsupported_angle');
    if (sign!==1 && sign!==-1) return fail('invalid_normal_sign');
    const [s,c] = trig[theta],normal=[s,0,c],u=[c,0,clean(-s)],v=[0,1,0];
    const selected = normal.map(value=>clean(sign*value));
    // Geometry depends on the base plane, never on the chosen normal convention.
    const corners = [[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>u.map((value,i)=>clean(a*.1*value+b*.05*v[i])));
    const cosine = clean(sign*c),signedArea = clean(.02*cosine),phi = clean(.01*cosine);
    return freeze({ok:true,schema_id:'ch57.flux.v1',source_kind:'given_deterministic_model',
      condition:{base_theta_deg:theta,normal_sign:sign,external_B_T:[0,0,.5],area_m2:.02},
      formula_angle_deg:sign===1?theta:180-theta,cos_theta:cosine,
      base_normal:normal,selected_normal:selected,base_surface_u:u,base_surface_v:v,
      surface_corners_m:corners,oriented_area_vector_m2:selected.map(value=>clean(.02*value)),
      geometric_projection_area_m2:Math.abs(signedArea),signed_projection_area_m2:signedArea,
      flux_Wb:phi,flux_magnitude_Wb:Math.abs(phi),external_B_magnitude_T:.5,
      surface_parallel_to_B:c===0,base_u_cross_v_equals_selected_normal:sign===1,
      limits:'Single geometric surface, independent static orientations in uniform given B. Normal reversal changes sign, not plane. No turn count, induced current, emf or time sequence; geometry basis stays tied to base normal.'});
  }
  globalThis.Ch57Science=Object.freeze({force,flux});
})();
/* CH57_KERNEL_END_v1 */
