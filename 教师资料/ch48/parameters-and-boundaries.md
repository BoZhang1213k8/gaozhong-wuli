# 参数与适用边界

唯一合同physics-contract.md及geometry-blueprint.md；末尾10条精确定义优先。kernel-ready.json绑定6847字节纯科学前缀；UI可追加而不改科学字节。

|项目|A voltage|B section|
|---|---|---|
|唯一参数|U=[−12,−9,−6,−3,0,3,6,9,12] V|S=[0,.5,1,1.5,2,2.5,3,3.5,4] mm²|
|默认/步长|6 V / 3 V|1 mm² / .5 mm²|
|固定|ρ/L/n/e/T及S1 mm²|ρ/L/n/e/T及U6 V|
|event与phase|ohmic，含U0|正S steady；S0 open-gap|
|完整指定序列|[−6,0,3,6,12,6]|[0,.5,1,2,4,1]|

model23字段、sample17字段、CSV31字段精确顺序见kernel-ready.json；settings9字段固定mode,label,unit,min,max,step,defaultValue,values。所有API严查arity（2/1/2/1/2），primitive模式与canonical数值，模型WeakSet身份、全返回深冻。−0规范+0。sample参数是primitive整数j0..100，不是秒，t=j/5 s，j100=20 s；不提供连续秒API。

U0：有导体，R材料10 Ω；U/I null，平均微观量与Q/W为+0。S0：无该导体微观域，U6 V而I/G/P/Q/W=+0；R/E/x/v/a/三F均null，包括j0 x。null不画电子或箭头；不存在Infinity、负粒子数或缺质量的K。

CSV：BOM；31列标题及每格双引号，内部双引号翻倍；CRLF并保末尾CRLF。数值String(number)全precision，null为空。文本完全保留，只在检测去前导ECMAScript空白/C0/C1后危险首符= + - @ − ＝ ＋ － ＠时，在原文最前加ASCII单引号；数值负号不受盾影响。完整scope固定latest-session-summary; not contemporaneous per trial。summary任意primitive string，包括空字符串，不解析JSON。

toCSV数组内每entry必须非null非数组object，否则throw；complete不严格等于primitive true的object只读complete并跳过，不读其它属性。完整trial五文本字段primitive string、id非空、sequence正safe整数；mode/p合法；重新建model/samples，不读trial.samples；重复、原序、sequence缺号允许。空数组返回仅头。

固定SI图尺：位置轴y275，原点x320，100000px/m，视窗±.0024m；v1e6px/(m/s)，F1.25e20px/N，共同原点920；能量0..288 J映射470px。带高24S，截面示意面积与S成比例；不是直径实尺。I-U范围±12 V/±1.2 A，I-S为0..4 mm²/0..2.4 A；Q-t为0..20 s，A±24 C、B0..48 C。只显示已完成/当前已观察参数，Q曲线只到当前j。顶栏明确下一试次设置；图内回看显示真实参数。

均匀恒温欧姆导体、稳态理想电源是外部约束；不模拟温升、热运动、散射随机过程、接通建立、内阻、隙场、位移电流或超导。ρ为教学设定，不标作具体真实材料实验值。W由晶格传至恒温环境，非K或无限升温。

18模型×101样本与指定1212行属于合同预定域；实施者未执行这些产品计算。九值控件存在不等于完成18次试次。
