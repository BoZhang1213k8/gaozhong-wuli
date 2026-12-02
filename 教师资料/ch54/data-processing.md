# ch54 数据加工｜模板已发布，尚未运行拟合

输入只能是今后学生真实下载、同一当前run的主CSV。此轮没有预造CSV、拟合结果或新实验数据。配套JSON从boot可下载，保存空/错/全部attempt、entry修订、所钉引用、首猜/差值、旧run/首题score；CSV只在当前12行完整后开放。请先及时保存两者，刷新可能丢本机内存，无导入续课/云存承诺。

## 原始边界与只读规则

主表12×41＝492原数据格，不是492样本或492×33。严格41列表头见template的FIELDS，与contract-v1完全同序：A五槽14/6.5/4/2.75/6.5 Ω；B七槽9000/8000/7000/5000/4000/3000/5000 Ω。record_seq是首次合格原提交的attempt_seq，不是1—12槽序；早稿/拒绝/修订可造成间隔，不能重编号。重复保留，source_kind/source_id/condition_id与原record_id/first_entry/latest_entry保留；修订不增主行。主表不混迁移、教师、失败attempt、旧run或重构计算。

模板读取原字节，另存source-original.csv及SHA；不排序/去重/trim/反盾/改数值精度、不重写源文件。字符串已有公式盾应原样保留；null为空格子（零字符），不是字符串null/空格/0。JSON保持原文未加盾。不得用表格软件保存覆盖原CSV，也不因本模板能解析就宣称电子表格公式安全全覆盖。

A学生量程内误读照保，可含I0/U0；B正有限误抄照保，>300 μA保警示，绝不替成源卡I。B source_U/student_U为空，不把IR冒V读数。student_Ubox/invI可能null（如binary64派生溢出）；原格不补写。离线Decimal按学生R/I另算派生值列，精度60，其有限性与JS Number不同，不能拿它回填或改产品判据。

## 三份自由截距描述（不是新的独立验证）

|输出视图|原行|另算x/y|斜率/截距单位|解释|
|---|---|---|---|---|
|A-ui|A五行|I_A / U_V|Ω / V|r̂=−a，Ê=b|
|B-inverse|B七行|R_ohm / (1/I_A)|V⁻¹ / A⁻¹|Ê=1/m，r̂=b/m−100 Ω，m0则未定义|
|B-ubox|B七行|I_A / (R_ohm·I_A)|Ω / V|Ê=b，r̂=−a−100 Ω|

使用自由截距a=Σ[(x−x均)(y−y均)]/Σ(x−x均)²、b=y均−a x均，残差固定y−y_fit。横坐标无变化输出未定义原因，参数null、不改点或强过原点；不以正r/命中模型开门。每行等权仅描述性选择，保重复故同卡重复带额外权重，不假称统计独立/最优权重。B两图误差传播不同，参数不要求一致；未知真E/r，不计算真值相对误差或“≤1%通过”。A模型零残差也非独立实测。

## 未来真实下载后的命令（本轮未运行）

```sh
python3 -B "site/gaozhong-wuli/ch54/fit-template.py" /绝对路径/真实下载.csv /绝对路径/尚不存在的新输出目录
```

模板拒绝覆盖已有输出目录（失败残留同样保留）；父目录须已存在。只读CSV，不导入产品/kernel/shared/独立verifier。输出source-original.csv、fit-summary.json与三份derived-A-ui.csv/derived-B-inverse.csv/derived-B-ubox.csv，各保该视图所属行的**前41格逐格原文**，只追加x/y/y_fit/residual四数值列；合计5/7/7行是三个视图，绝不宣称19独立观测。undefined派生为空并在summary标明原因。source-original保原BOM/CRLF/引用字节，派生CSV重序列化只保证格值不变。

JSON另外保原字节/SHA；按current_run_id、record_id、first_entry_id/latest_entry_id到JSON的run/section records及attempts核来源。旧重构Reference.entry_id可能不同于CSV最新entry，不能用主表重算覆盖旧重构；迁移也不入本回归。模板不自动导入/回写JSON或课页。

主后续可用 `uv run --offline --with numpy --with matplotlib python` 读取三份派生表的x/y列，分别用NumPy polyfit(deg=1)与lstsq([x,1])作自由截距数值复核；保同一原ID/版本/重复、源SHA、单位、残差符号及实际argv/exit。此处只提供对接说明，没有执行、没有预置可冒真实下载的样例或放宽容差。Decimal/NumPy浮点差异应报告，不强行清残差；不以两种算法一致证明观测独立或理解。

## 本次检查边界

本次只允许语法编译和HTML/JSON/字段/哈希等静态核对，fit-template的main/load/process/free_intercept均未运行。九音TTS另有真实命令；无browser/产品/媒体播放/API/VM/科学suite/拟合执行。实际下载、加工、屏幕/打印、人工听审、最低实机与课堂效果待主后续验，不登记54。
