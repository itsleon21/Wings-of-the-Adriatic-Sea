# 飞行动力与螺旋桨响应

固定步长内将空速与航迹分别计算：推力/阻力/重力沿航迹改变空速，俯仰与升力不足改变垂速，再按空速重建水平速度。改变航向时归一化方向，不用向量插值偷偷改变速度。低速保留重力下沉，避免空速归零后悬停。

升降使用步内平均垂速估计重力功；爬升消耗空速，下降获得空速。转弯载荷增加诱导阻力。已有巡航阻力参数包含总阻力，因此扣除参考巡航诱导阻力后再加入当前工况诱导阻力，避免双重计算让M5无法正常巡航。模型为质量归一化的简化能量模型，不是六自由度历史飞机仿真。

螺旋桨角速度由油门、机型、空中风车效应与停机状态决定；有升降速惯性。水面零油门最终停止，系泊/坠毁强制目标转速为0。空中零油门可由来流带动低速风车转动。模糊盘按实际角速度控制，不再按油门直接显隐。系泊发动机声关闭，总音量与海浪/酒店声保持正常。机库勾选「转动螺旋桨」仍为独立展示功能。

资料：FAA Airplane Flying Handbook Chapter 3 https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/04_afh_ch3.pdf
FAA Chapter 4 Energy Management https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/05_afh_ch4.pdf

验证：196项完整测试通过，包含同油门爬升/下降对比、转弯阻力、无动力拉升总能量、停泊停桨/风车/惯性、完整环岛起降及帧率独立性。实际操纵手感仍以玩家试飞为准。
