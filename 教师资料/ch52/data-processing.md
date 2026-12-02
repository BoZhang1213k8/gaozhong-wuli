# ch52 数据加工：保原表，另表加工

依据冻结v2合同。**本说明只介绍操作，不预先宣称学生下载或拟合结果。** 仅将真实下载的主CSV交给模板，实际执行结果另存。不得用自己生成的模拟CSV冒充已下载数据。

## 1. 输入与身份

输入仅一个当前run的真实主导出：492条数据记录×33列（另加表头）；引号内换行不增加CSV记录数。共12条完整trial，A六条各51样本=306，B样本11/21/31/41/51/31=186。每trial按科学t=0,0.1,…,T取样；科学t不是有效观察秒、wall时间或媒体钟。取消/离拍不完整、迁移、独立边界、旧run留在JSON，不拼入该CSV。

固定列序如下，原492×33格不得改：

```text
session_id,run_id,attempt_id,attempt_seq,scope,target_slot,completed_slot,prediction_id,prediction_choice,prediction_reason,setting_name,setting_value,setting_unit,condition_id,t_s,T_s,U_V,I_A,R_ohm,r_ohm,Pin_W,Pheat_W,Pmechanical_W,W_J,Q_J,Emechanical_J,eta,G_S,observed_effective_s,wall_elapsed_s,record_state,model_id,sample_index
```

- attempt_id是记录身份；target/completed_slot保槽身份，重复R/T不是同一次实验。只保一个session/run，不按参数值去重、平均或覆盖。
- A六槽R=6/8/12/16/24/12 Ω；B六槽T=1/2/3/4/5/3 s。A第3/6与B第3/6各留两点。
- null为空格，真0保0；B整体R/G、A的r/eta等不适用量不能填0。原字段名和model_id身份不改。
- 文本CSV已加安全盾时不脱盾、不trim；理由原文应看JSON（包括前后空白、TAB、逗号、引号、换行）。不得把CSV盾字符当学生原话，也不“修复”回原表。数值负号不是字符串盾。

## 2. 仅12个终点作两组拟合

以attempt_id分组，在原顺序逐组核查科学t网格/样本唯一性，取唯一t_s=T_s终点。模板不猜sample_index从0还是1，也不猜合同未封的record_state枚举；保原文本并核样本完整性。源表异常时报告并停止，不补采样/重排修复/重新生成科学数值。

|组|横坐标x|纵坐标y|点数|模型|单位|
|---|---|---|---:|---|---|
|A|原导出G_S|原导出Q_J|6|Q=aG+b，自由b|x S；y J；a J·Ω；b J|
|B|原导出T_s|另列D=W_J−Q_J|6|D=aT+b，自由b|x s；y J；a W；b J|

自由截距：a=Σ[(x−x̄)(y−ȳ)]/Σ(x−x̄)²，b=ȳ−a x̄；ŷ=ax+b，残差e=y−ŷ。不能强制过原点，也不能先把理论值写进原能量格。A读取导出G而非重算替换；B差额只是派生列，绝不改成原Q。

模板标准库Decimal精度60，不经float。用有限十进制导出值时的数值舍入不是仪器不确定度；不加噪声求残差、不作置信区间或“实验验证定律”的宣称。理论参考另在教师答案，不是本次执行结果。

## 3. 模板使用方法

```sh
python site/gaozhong-wuli/ch52/fit-template.py /ABSOLUTE/PATH/TO/REAL-DOWNLOAD.csv /ABSOLUTE/PATH/TO/NEW-OUTPUT
```

输出目录必须新建；拒绝覆盖旧处理/失败。结构和采样校验失败直接报错，不自动重试求绿；不调用kernel、UI或其它科学产品。脚本只做原数据的统计加工，不重新实现主模型。

输出（不表示已有任何一次运行）：

1. `source-original.csv`：与输入完全相同的原字节，SHA256记入报告；不覆盖输入。
2. `endpoints.csv`：12个终点各保原33格，RFC4180重新编码可能与原字节片段不同，但每格文本相同。原表全部492×33格仍在原字节副本。
3. `derived-and-residuals.csv`：另表保session/run/attempt/seq/scope/target_slot/completed_slot/prediction/condition/model身份、源SHA、源CSV记录序号（含表头计第1条，不是物理行号）、源sample_index、x/y及单位、拟合值、残差。新表所有string先加盾再RFC4180引用，Decimal/int按数值写；不解析/修改原学生理由。
4. `fit-summary.json`：两组斜率/自由截距/SSE及单位、每组完整选点attempt ID、源SHA/路径、算术和限制。JSON身份文本保源导出表示，不冒充未加盾的原理由；原文另查真实产品JSON。

## 4. 人的解释与限制

学生手抄可漏记或不确定，留空/注明不能可靠读，不以0补。加工用真实下载的模型样本，手抄笔记另保，不覆盖CSV。教师需对照原ID追问“为什么此条件下趋势这样、换条件还成立吗”，不能把数值匹配或拟合线性当理解认证。

边界open/stalled/ideal_short与纸笔额外损耗情境不属于主拟合；纸笔新情境也不改主参数或添加第三主自由变量。正常稳态计量起点不是电机启动，W−Q仅在忽略其它损耗和净储能变化时作为机械输出；新增摩擦须另扣。不得由能量曲线拟造温度/转速/负载动力学。

配套资料已发布，教师参考算术已与封存前置参考对照。已有桌面与390px模拟截图审阅，但未作实际打印、设备触控或课堂验收；浏览器、媒体、真实CSV加工的执行范围另见本课验收记录，不能由本说明推定通过。
