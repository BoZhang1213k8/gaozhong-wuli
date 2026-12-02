# 技术、隐私与待验说明

实现范围只在第48课生产文件与本课review实施材料；8共享库、前47课、总登记及冻结合同/几何/manifest/baseline/independent/design-history等只读。无git commit。临时构建与单beat配音脚本仅/tmp/ch48-implementation。

Ch48Lab只公开纯科学五API与冻结字段；Ch48UI公开mount/detach/guardStep，Ch48Media公开媒体、原题包装和不认证完成的记录卡。没有session/snapshot/restore API、测试注入、localStorage或学生状态恢复。学生过程仅闭包内存；主动点击下载JSON/CSV才保存本地文件，刷新会丢失未下载状态。教学页面不上传学生记录；真实Edge TTS生产仅发送旁白文本。JSON包含学生自由文本、首次错误、取消、修订与迁移原文，请按校内资料管理，避免填姓名账号等身份信息。

教师导航仅预览，不改变eligible或制造试次；教师工具是本机会话记录，非全班平台。JSON字段modes.voltage/section保留prediction、predictionSeconds、conditions、revisions、transfers、paperClaims、paperStartedISO与teacherQuestions；trials保留complete与取消原因。所有causalVerified、completionVerified为false，teachingGrade=null，不写done或finishCard。

本实施者只运行node --check及文本/hash/JSON结构静态核验，没有执行kernel/API/VM、产品model suite、浏览器或拟合模板。真实配音为另行明确授权的制作步骤，调用日志implementation-tts-calls.json/.log。未做人工听审或音频解码验收；音频decode由主另行执行并拥有其结果。独立有限科学验收及全部main-*、source-consistency.json、audio-decode.json归主，不覆盖、不改写结论。

待验：全部科学数值/CSV执行、浏览器实际交互、原生SVG几何与文字bbox、窄屏滚动、焦点/后台有效计时、真实下载及15组拟合、媒体同步、深链导航、实际触控与最低实机、人工听审、正式课标逐项、素材授权、D1/C2适用性、奇数非开发验收组、自然班前后测。静态通过不能替代这些；不授教学等级、不登记48。
