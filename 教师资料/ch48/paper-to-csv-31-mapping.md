# 手填到原31列逐列映射

A/B均按每试次抄元数据、每采样抄科学量；导出仍为31列，不用手填列数冒充下载格式。所有空白需在纸上注明null/不适用，不能混作漏填。A U0微观域仍成立；B S0宏观I/Q/W/G/P为0、微观null。

|序号|原CSV字段|手填来源与适用域|
|---|---|---|
|1|trial_id|抄实际下载试次ID；手填表trial_id|
|2|sequence|抄实际sequence，可缺号；两个重复分别保留|
|3|mode|A=voltage，B=section；手填mode|
|4|parameter_value|A电压V / B截面mm²；手填parameter_value|
|5|parameter_unit|A逐字V，B逐字mm^2|
|6|prediction_choice|抄第一次选择，不用修订覆盖|
|7|prediction_reason|抄第一次原理由，错误也保留|
|8|ui_started_iso|仅抄真实UI开始原文本，不编造|
|9|ui_completed_iso|仅完整试次抄真实UI结束原文本，不编造|
|10|event|A ohmic；B正steady/零open-gap|
|11|t_end_s|本课科学窗20 s，不填演示4 s|
|12|sample_step_s|采样间隔.2 s|
|13|sample_index|手填j，primitive整数0..100|
|14|t_s|手填t_s=j/5秒|
|15|phase|同event，不是暂态阶段|
|16|U_V|手填U_V，A参数电压/B固定6|
|17|I_A|手填I_A，有向，零值为0|
|18|R_material_ohm|手填R_material_ohm；A10，B正10/S，S0不适用空|
|19|R_from_UI_ohm|手填R_from_UI_ohm；I0时不适用空，不填0|
|20|G_S|手填G_S；A.1，B.1S；S0为0|
|21|E_x_V_per_m|手填E_x_V_per_m；正域U/L；S0不适用空|
|22|Q_signed_C|手填Q_signed_C=It，有向；j0为0|
|23|W_dissipated_J|手填W_dissipated_J=UI t≥0，非K|
|24|x_mean_m|手填x_mean_m=v t；U0是0，S0含j0均不适用空|
|25|vx_mean_m_per_s|手填vx_mean_m_per_s；S0不适用空|
|26|ax_mean_m_per_s2|有导体0；S0不适用空；可写共同模型注|
|27|F_electric_x_N|手填F_electric_x_N；S0不适用空|
|28|F_collision_x_N|手填F_collision_x_N；S0不适用空|
|29|F_net_x_N|有导体0；S0不适用空；可写共同模型注|
|30|latest_session_summary|抄导出时最新总结，不假装当时的试次总结|
|31|summary_scope|逐字latest-session-summary; not contemporaneous per trial|

纸笔独有的重构一/二、图像、条件与教师核验写在单上/JSON，不塞进原31列。下载文本可能有公式盾ASCII单引号，原文本保JSON，不得为拟合删除盾或改写原31列。
