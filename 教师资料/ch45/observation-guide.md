# 手填观察表字段说明
这是13列教学手填表，不是完整API/CSV数据表，不要求扩为全部导出列。
mode与导出mode一致（connected/isolated）；trial为手填试次序号，对照导出trial_id/sequence（已由kernel-ready核绑定）。d_m/C_F/Q_C/U_V/Ex_N_per_C/field_energy_J/delta_energy_J/W_source_J/W_external_J与合同同名字段逐一对应，无物理量缩写替换。
original_prediction与revised_reason是学生手填教学字段，须保留原理由，不能当科学数据拟合。最终导出教学字段名称另见kernel-ready/CSV字典，不能暗称此两列即API列。
两mode均为静态端点，同名量均适用；connected固定U，isolated固定Q。能量功以d0=4mm、U0=200V参考态为起点，不是上一行的差分。A/B的机械t、x/v/a/K及电流都未建模、不适用；本手填表不设这些列。完整导出如含它们，空不是0。d是结构距离，不是运动位移。模型数据非实测。

导出prediction_choice/prediction_reason保首次原预测，learning_summary是导出时最新会话摘要；手填revised_reason不冒充逐试次快照。精确54列顺序及9个null字段见kernel-ready.json。
