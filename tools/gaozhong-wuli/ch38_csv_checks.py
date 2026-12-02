"""Checks actual complete downloaded CSV; exact integer/e and strict SI, separate from Fraction oracle."""
import math
E=1.6e-19
INTS=['departed','arrived','carrierCount','NA','NB','NC','Ntotal','QA_e','QB_e','QC_e','Qt_e','Qpair_e','Qt0_e']
def close(actual,expected,si=False):
    tolerance=max(1e-33,1e-12*abs(expected))if si else max(1e-12,1e-12*abs(expected))
    assert math.isfinite(actual)and abs(actual-expected)<=tolerance,(actual,expected,tolerance)
def expected(mode,value,p):
    a=value if mode=='total'else 0;b=-2 if mode=='total'else 0;n=value if mode=='transfer'else 4;k=abs(n);na0=16-a;nb0=16-b
    D=sum((2*j-1)/17<=p for j in range(1,k+1));R=sum(2*j/17<=p for j in range(1,k+1));nc=D-R
    na=na0+(-D if n>0 else R if n<0 else 0);nb=nb0+(R if n>0 else-D if n<0 else 0);qa=16-na;qb=16-nb;qc=-nc;qt=qa+qb+qc
    out=dict(n=n,QA0_e=a,QB0_e=b,NA0=na0,NB0=nb0,progress=p,departed=D,arrived=R,carrierCount=nc,NA=na,NB=nb,NC=nc,Ntotal=na+nb+nc,QA_e=qa,QB_e=qb,QC_e=qc,Qt_e=qt,Qpair_e=qa+qb,Qt0_e=a+b)
    for key in ['QA','QB','QC','Qt','Qpair','Qt0']:out[key+'_C']=E*out[key+'_e']
    out.update(carrierPosition=(p-(2*D-1)/17)/(2*D/17-(2*D-1)/17)if nc else None,carrierCharge_e=-1 if nc else None,carrierCharge_C=-E if nc else None)
    events={0:('initial','initial'),1:('final','final')}
    for j in range(1,k+1):events[(2*j-1)/17]=('depart',f'depart-{j}');events[2*j/17]=('arrive',f'arrive-{j}')
    kind,event=events.get(p,('uniform',''));out.update(sampleKind=kind,eventId=event)
    return out

def validate(rows,mode,values):
    assert rows and all(None not in row and None not in row.values()for row in rows)
    groups={};integer_checks=0;si_checks=0;other_checks=0
    for row in rows:
        assert len(row)==35 and row['mode']==mode
        assert row['summaryPolicy']=='latest-session-summary; not contemporaneous per progress'
        groups.setdefault(row['trial'],[]).append(row)
    assert len(groups)==len(values)
    for trial,value in zip(groups.values(),values):
        n=value if mode=='transfer'else 4;times=sorted(set([i/80 for i in range(81)]+[j/17 for j in range(1,2*abs(n)+1)]))
        assert len(trial)==81+2*abs(n)and [float(row['progress'])for row in trial]==times
        assert len(set(row['learningSummary']for row in trial))==1
        for row,p in zip(trial,times):
            assert float(row['control'])==value
            for key,e in expected(mode,value,p).items():
                actual=row[key]
                if e is None:assert actual==''
                elif isinstance(e,str):assert actual==e,(key,actual,e)
                elif key in INTS or key in ['n','QA0_e','QB0_e','NA0','NB0','carrierCharge_e']:
                    assert float(actual)==e and float(actual).is_integer(),(key,actual,e);integer_checks+=1
                else:close(float(actual),e,key.endswith('_C'));si_checks+=key.endswith('_C');other_checks+=not key.endswith('_C')
            assert int(row['NC'])in[0,1]and int(row['Ntotal'])==int(row['NA0'])+int(row['NB0'])
            assert int(row['Qt_e'])==int(row['Qt0_e'])and int(row['Qpair_e'])+int(row['QC_e'])==int(row['Qt_e'])
            close(float(row['QA_C'])+float(row['QB_C'])+float(row['QC_C']),float(row['Qt_C']),True)
    return {'mode':mode,'passed':True,'columns':35,'rows':len(rows),'trials':len(groups),'exact_integer_e_checks':integer_checks,'strict_SI_checks':si_checks,'progress_position_checks':other_checks,'not_actual_measurement':True}
