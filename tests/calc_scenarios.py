# Python reference implementation matching engine.js (corrected model), reading scenarios JSON from argv[1]
import json, sys, math
from datetime import date, timedelta

RULES = dict(pullsPerWell=300, pinkPerWell=10, pullsPerPink=10, crystalsPerPull=300, firePerPack=200, paid10Bonus=10, crystalsPerFire=10, bigCanFire=10)
BIRTHDAYS=[(1,8),(1,27),(1,30),(2,10),(2,17),(3,2),(3,19),(4,19),(4,30),(5,9),(5,17),(5,25),(6,24),(7,20),(7,26),(8,11),(8,27),(8,31),(9,9),(10,5),(10,27),(11,5),(11,12),(12,6),(12,27),(12,27)]
CATS={
 'card':[('c0',0,0,0,0,{}),('c1',20,360,0,18,{}),('c2',40,610,0,30,{}),('c3',100,2860,0,138,{})],
 'fufu':[('f0',0,0,0,0,{}),('f1',0,1380,9,68,{})],
 'pass':[('p0',0,0,0,0,{}),('p1',4200,1390,0,68,{}),('p2',5000,4400,0,98,{}),('p3',0,2010,500,98,{}),('p4',5000,6410,500,166,{})],
 'greenpack':[('g0',0,0,0,0,{}),('g1',6000,0,0,136,{})],
 'weeklypull':[('w0',0,0,0,0,{}),('w1',300,0,0,6,{})],
 'badge':[('y1',0,0,0,0,{'weeklyExchange':True}),('y0',0,0,0,0,{})],
 'birthday':[('b0',0,0,0,0,{}),('b1',420,0,20,12,{}),('b2',630,0,0,18,{}),('b3',1050,0,20,30,{}),('b4',1050,0,40,60,{}),('b5',1050,0,20,30,{})],
 'firepack':[('fp0',0,0,0,0,{}),('fp1',0,-1500,200,0,{'autoPacks':True})],
 'paid10':[('j0',0,0,0,0,{}),('j1',0,-1500,0,0,{'bonus10':True})],
 'webpack':[('k0',0,0,0,0,{}),('k1',0,0,50,18,{})],
}
def d(s): 
    y,m,dd=map(int,s.split('-')); return date(y,m,dd)
def calc(s):
    base=d(s['baseDate'])
    gap_unknown = s.get('gap') == 'unknown'
    if gap_unknown:
        try:
            event = base.replace(year=base.year + 1)
        except ValueError:
            event = date(base.year + 1, 3, 1)
        gap = 0
    else:
        event = d(s['eventDate'])
        gap = s['gap']
    need=s['needFire']
    nums={k:s[k] for k in ['bigCan','smallCan','stamina','pink','green','freeWater','paidWater','pulls']}
    ch={}
    for k,opts in CATS.items():
        cid=(s.get('choices') or {}).get(k) or opts[0][0]
        o=[x for x in opts if x[0]==cid][0]
        ch[k]=dict(id=o[0],free=o[1],paid=o[2],fire=o[3],price=o[4],**o[5])
    C,F,P,G,W,BD,B,FP,J,K=[ch[k] for k in ['card','fufu','pass','greenpack','weeklypull','badge','birthday','firepack','paid10','webpack']]
    def wd(dt): return (dt.weekday()+1)%7+1
    def next_month_first(dt): return date(dt.year+(dt.month==12),(dt.month%12)+1,1)
    end=next_month_first(event)
    months=0 if base>=end else max(0,(end.year-base.year)*12+(end.month-base.month)-(1 if end.day<base.day else 0))
    weeks=max(0,int(((event+timedelta(days=7-wd(event)))-(base+timedelta(days=7-wd(base)))).days/7))
    days=max(0,(event-base).days)
    yfac=max(1,days//365+1)
    nb=0
    for m,dd in BIRTHDAYS:
        for y in range(base.year,event.year+1):
            try: t=date(y,m,dd)
            except ValueError: continue
            if base<=t<=event: nb+=1
    pulls=nums['pulls']
    fw={'pass':P['free']*months,'card':C['free']*days,'exchange':min(weeks*500,yfac*30*500) if BD.get('weeklyExchange') else 0,'events':1200*gap,'login':50*days,'challenge':220*weeks,'birthday':B['free']*nb,'boxes':180*gap}
    freeGain=sum(fw.values())
    fp={'fufu':P['fire']*months,'exchange':10*weeks if BD.get('weeklyExchange') else 0,'share':min(5*weeks,yfac*30*5),'events':10*gap,'birthday':B['fire']*nb,'convert':9*days}
    fireGrind=sum(fp.values())
    currentFire=nums['smallCan']+nums['stamina']+10*nums['bigCan']
    shortBefore=need-currentFire-fireGrind
    webFire=K['fire']*weeks
    packs=0
    if FP.get('autoPacks'):
        needPacks=need-currentFire-fireGrind-webFire
        packs=max(0,min(math.ceil(max(0,needPacks)/200),weeks))
    packFire=packs*200
    fireStart=currentFire+fireGrind+webFire+packFire
    fireShort=max(0,need-fireStart)
    crystals=fireShort*10
    fireLeft=max(0,fireStart-need)
    pw={'card':C['paid']*months,'fufu':F['paid']*months,'pass':P['paid']*months,'paid10':J['paid'],'firepack':FP['paid']*packs}
    paidNet=sum(pw.values())
    paidBalance=nums['paidWater']+paidNet
    greenPackWater=0 if pulls==0 else G['free']*months
    greenEarned=round((greenPackWater+W['free']*weeks)/300)
    greenTotal=nums['green']+greenEarned
    wells=pulls//300
    pinkTickets=min(nums['pink'],wells*10)
    pinkPulls=pinkTickets*10
    paid10Bonus=10 if J.get('bonus10') else 0
    covered=greenTotal+pinkPulls+paid10Bonus
    rem=max(0,pulls-covered)
    pullCost=rem*300
    greenLeft=max(0,greenTotal-pulls)
    freeBalance=freeGain+nums['freeWater']-pullCost-crystals
    freeShort=max(0,-freeBalance)
    extra=max(0,freeShort-paidBalance)
    paidAfter=max(0,paidBalance-freeShort)
    spend=B['price']*nb+W['price']*weeks+G['price']*months+P['price']*months+F['price']*months+C['price']*months+K['price']*weeks
    return dict(ok=True,eventDate=event.isoformat(),gapUnknown=gap_unknown,badgeWeekly=bool(BD.get('weeklyExchange')),months=months,weeks=weeks,days=days,yearsFactor=yfac,birthdayCount=nb,
      freeGain=freeGain,freeParts=fw,pullCost=pullCost,freeBalance=freeBalance,freeShort=freeShort,
      fireGrind=fireGrind,fireParts=fp,currentFire=currentFire,webFire=webFire,packs=packs,fireStart=fireStart,fireShort=fireShort,crystals=crystals,fireLeft=fireLeft,shortBefore=shortBefore,
      paidNet=paidNet,paidParts=pw,paidBalance=paidBalance,extraTopUp=extra,paidAfter=paidAfter,
      greenEarned=greenEarned,greenTotal=greenTotal,pinkTickets=pinkTickets,paid10Bonus=paid10Bonus,covered=covered,remaining=rem,greenLeft=greenLeft,wells=wells,
      spendTotal=spend)
if __name__=='__main__':
    data=json.load(open(sys.argv[1]))
    out=[calc(s) for s in data]
    json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
