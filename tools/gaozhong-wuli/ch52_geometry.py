"""Audit native ch52 SVG attrs against independent energy/power values; never loads scientific product."""
import math,re

def number(node,key):return float(node['attributes'][key])
def close(actual,truth,tolerance=.003):assert math.isfinite(actual) and abs(actual-truth)<=tolerance,(actual,truth)
def audit(nodes,core,setting,t):
    # The expected energy is computed independently from fixed classroom conditions.
    duration=5 if core=='A'else setting
    heat=(144/setting if core=='A'else 8)*t
    W=(144/setting if core=='A'else 24)*t
    E=0 if core=='A'else 16*t
    assert 0<=t<=duration
    for node in nodes.values():
        assert not node['attributes'].get('transform') and not any(a['transform']for a in node['ancestors']),'Scientific SVG transform not audited by direct coordinates'
    for key,value in [('W',W),('Q',heat),('E',E)]:
        node=nodes['ch52-energy-'+key];assert node['tag']=='rect'
        close(number(node,'x'),580);close(number(node,'width'),value/120*320)
        close(number(node,'height'),22)
        dot=nodes['ch52-time-'+key+'-point'];close(number(dot,'cx'),90+785*t/5);close(number(dot,'cy'),650-240*value/120)
        path=nodes['ch52-time-'+key];values=[float(x)for x in re.findall(r'-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?',path['attributes']['d'])]
        assert re.fullmatch(r'[ML0-9eE+.,\s-]+',path['attributes']['d']),'Unexpected curve path commands'
        assert len(values)>=2 and len(values)%2==0
        pairs=list(zip(values[::2],values[1::2]));close(pairs[-1][0],90+785*t/5);close(pairs[-1][1],650-240*value/120)
        sample_times=[j/10 for j in range(int(t*10+1e-9)+1)]
        if t-sample_times[-1]>1e-9:sample_times.append(t)
        assert len(pairs)==len(sample_times),'Curve must show actual crossed samples, not just an endpoint'
        power=(144/setting if core=='A'else 24)if key=='W'else (144/setting if core=='A'else 8)if key=='Q'else(0 if core=='A'else 16)
        for (x,y),sample_t in zip(pairs,sample_times):
            close(x,90+785*sample_t/5);close(y,650-240*(power*sample_t)/120)
        assert all(x<=90+785*t/5+.003 for x,y in pairs),'future trajectory drawn'
        assert not node['attributes'].get('transform') and not any(a['transform']for a in node['ancestors'])
    assert nodes['ch52-time-x-label']['text']=='t / s'and nodes['ch52-time-y-label']['text']=='能量 / J'
    source=nodes['ch52-circuit-source'];assert source['tag']=='circle';close(number(source,'cx'),120);close(number(source,'cy'),200);close(number(source,'r'),34)
    load=nodes['ch52-circuit-'+('resistor'if core=='A'else'motor')]
    if core=='A':
        assert load['tag']=='rect';close(number(load,'x'),370);close(number(load,'y'),165);close(number(load,'width'),48);close(number(load,'height'),70)
    else:
        assert load['tag']=='circle';close(number(load,'cx'),394);close(number(load,'cy'),200);close(number(load,'r'),35)
    norm=lambda s:re.sub(r'\s+','',s)
    assert norm(nodes['ch52-wire-source-top']['attributes']['d'])==norm('M120 166 V140 H394 V165')
    assert norm(nodes['ch52-wire-load-bottom']['attributes']['d'])==norm('M394 235 V270 H120 V234')
    return {'core':core,'setting':setting,'scientific_t_s':t,'expected_energies_J':{'W':W,'Q':heat,'E':E},'axis_J':120,'native_attr_checked':True,'no_ancestor_scientific_transform':True,'all_sample_curve_vertices_checked':True,'future_curve_not_found':True,'tolerance_native_svg_units':.003,'scope':__doc__}


def audit_boundary(nodes,scope):
    for node in nodes.values():
        assert not node['attributes'].get('transform') and not any(a['transform']for a in node['ancestors'])
    if scope=='boundary.ideal_short':
        assert 'ch52-unsupported'in nodes and 'ch52-short-wire'in nodes
        assert 'ch52-science-results'not in nodes and not any(k.startswith('ch52-energy-')for k in nodes)
        return {'scope':scope,'no_quantitative_geometry':True,'unsupported_text':nodes['ch52-unsupported']['text']}
    maximum=360 if scope=='boundary.stalled'else 120
    for i in range(5):assert float(nodes['ch52-energy-tick-'+str(i)]['text'])==maximum*i/4
    for key in ['W','Q','E']:
        value=360 if scope=='boundary.stalled'and key!='E'else 0
        close(number(nodes['ch52-energy-'+key],'width'),value/maximum*320)
        close(number(nodes['ch52-time-'+key+'-point'],'cy'),650-240*value/maximum)
        close(number(nodes['ch52-time-'+key+'-point'],'cx'),875)
        assert float(nodes['ch52-energy-'+key+'-value']['text'].split()[0])==value
    if scope=='boundary.open':
        assert 'ch52-circuit-resistor'not in nodes and 'ch52-circuit-motor'not in nodes
        assert re.sub(r'\s+','',nodes['ch52-wire-source-top']['attributes']['d'])=='M120166V140H230'
        assert re.sub(r'\s+','',nodes['ch52-wire-open-right']['attributes']['d'])=='M270140H394V270'
        close(number(nodes['ch52-open-terminal-left'],'cx'),230);close(number(nodes['ch52-open-terminal-right'],'cx'),270)
        assert nodes['ch52-open-gap']['attributes']['stroke']=='none'
    else:assert 'ch52-circuit-resistor'in nodes and 'ch52-stalled-mapping'in nodes
    return {'scope':scope,'axis_J':maximum,'native_boundary_geometry_checked':True,'tolerance_native_svg_units':.003}
