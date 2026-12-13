# 风暴与听证 · 动捕计划

使用已登录的 Mixamo。FBX Binary、Without Skin、30 FPS、不减帧、不勾 In Place。保留原始位移，游戏按甲板和道具的世界坐标求接触点。已有原件不重复下载。

| 章 | 需求 | 搜索 | 文件或处理 |
|---|---|---|---|
| 6 | 甩出绳圈 | throwing | rope_cast.fbx，单手自然挥出 |
| 6 | 拉绳、抓牢 | pulling rope | 复用 rope_pull、grab_pull，按桅杆和绳子解算 |
| 6 | 失衡 | stumbling | deck_stumble.fbx，侧晃和稳脚 |
| 6 | 负重换肩 | carrying box | 复用 box_hold、box_walk，按提手解算 |
| 7 | 坐着听、说、回头 | sitting、looking back | 复用 seated_wait、seated_talk、look_over_shoulder |
| 7 | 双臂交叉 | arms crossed | folded_arms.fbx，Female Sitting Pose，交臂坐姿。站姿另用双臂 IK |
| 7 | 插口袋、持帽、扣衣 | idle、buttoning | idle_hands_pocket 实际为背手，两帧定姿不采用。手部 IK 贴口袋、帽沿或衣襟 |
| 7 | 递听筒、扣腕、撤椅子 | phone、giving、pulling | 复用 phone_hold、give、receive，手与接触点同动 |
