# 主真实下载后的拟合方法（实施者只交源，未执行）

源：implementation-fit-template.py。只用Python标准库csv/decimal等，不导入或调用产品kernel。独立验收实际下载完整31列CSV后，主可执行：

`python3 implementation-fit-template.py /绝对路径/真实下载.csv --output /绝对路径/新的分析目录`

模板要求原31列精确表头、每完整试次101点j0…100、t=j/5、科学窗20、步长.2；12个完整块保持两个重复参数，sequence缺号不合并。按采样j重启界定原trial块，不按id去重；A/B各保六次指定顺序。输入下载原文件字节另存original-31-columns-preserved.csv，原31格保持在processed-34-columns.csv的前31列，后加Q_t_fit_residual_C、I_parameter_fit_residual_A、R_inverse_section_fit_residual_ohm。原CSV/JSON不要覆盖。

15组全都自由截距，Decimal80中心化最小二乘：k=Σ(x−均x)(y−均y)/Σ(x−均x)²，b=均y−k均x，不强制过原点。每组输出n/k/b/R²/最大绝对残差，常量y的R²空白，不伪称完美拟合教学成功。

1. 每个完整trial各自Q-t，101点全取（含j0、零电压/零截面的宏观Q0）。12组，斜率是有向I，单位C/s=A。每一行Q_t_fit_residual_C都有值，包括常量Q组。
2. A六个j100端点I-U：6点，含U0、负U、重复U6；先验斜率.1 A/V，单位S。后者不是R，不删重复、不强制过零。
3. B六个j100端点I-S：6点，含S0与重复S1；先验斜率.6 A/mm²。上述两组对应端点填I_parameter_fit_residual_A，其余行空白。
4. B正S五个j100端点R对1/S：5点，重复S1保留，S0不能以Infinity/0代入R；先验斜率10 Ω·mm²。仅正S section端点填R_inverse_section_fit_residual_ohm，其他行空白。S0全部101原行照存。

selected-fit-points.csv用source_record关联CSV解析后记录序号，字段内换行不等于新记录。fits-15-free-intercept.csv列出15组结果；fits-15.svg提供15幅真实选点图及单位/刻度/自由截距线，原始点与拟合线分色。svg只在主实际执行模板时产生，实施者没有造示例数据或图。

数值全用Decimal解析实际下载数值，不恢复IEEE计算之前的数学真值；80位处理精度不等于仪器精度。模型数据不作实测，不从R²授教学等级。最新总结scope是导出时最新文本，不是每个试次当时的叙述；首预测、原错、两次重构、取消与错误迁移另看JSON。
