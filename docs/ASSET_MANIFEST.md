# 资源清单

| 资源 | 文件或实现 | 来源与用途 |
| --- | --- | --- |
| 水上飞机 | public/models/aircraft.glb | 本项目原创 Blender 脚本生成；保留独立螺旋桨及舵面节点 |
| 飞机源模型与三视图 | art/aircraft.blend、art/aircraft_views/ | 同一源模型生成，用于检查外形一致性 |
| 飞机 PBR 纹理 | art/textures/ | 本项目 NumPy 程序生成颜色、粗糙度及法线图；同时打包进 GLB 和 Blender |
| M5战斗飞艇 | public/models/m5.glb | 参考用户照片，原创脚本制作橄榄绿双翼、木船身、后推桨与独立舵面 |
| M5 源文件与四视图 | art/build_m5.py、art/m5.blend、art/m5_views/ | 同一个源模型生成，可独立重建 |
| M5 原创纹理 | art/m5_textures/ | 程序木纹、布面及粗糙度 / 法线图，6 张图像均嵌入 GLB |
| 飞机检视器 | aircraft.html、src/aircraft-inspector.ts | 与游戏共享模型，提供透视与三视图 |
| 双机目录与参数 | src/aircraft/AircraftCatalog.ts、FlightConfig.ts | 白名单选机、独立飞行调校、本地选择记忆与 URL 恢复 |
| 日光和环境反射 | src/rendering/Daylight.ts | Three.js Sky 大气模型与本地 PMREM 捕获，无外部 HDR 文件 |
| 飞机局部遮蔽 | art/bake_aircraft_ao.py、src/rendering/AircraftSurface.ts | 本机 Blender BVH 半球射线烘焙，运行时仅作用于间接光 |
| 海岸细节与表面 | src/world/IslandDetails.ts、src/rendering/IslandSurface.ts | 原创程序岩壁、驳岸、码头、步道、实例化伞松与世界空间颗粒 |
| 环境模块 | public/models/environment.glb | 本项目原创房屋、仓库、灯塔、树木、礁石和渔船 |
| 环境源模型 | art/environment.blend | 可通过 art/build_environment.py 重建 |
| 六种房型 | public/models/environment.glb、art/build_environment.py | 原创渔屋、窄楼、骑楼、四坡顶别墅、作坊、露台住宅；各454–1012三角形，保留八个旧环境模块 |
| 村落布局与实例绘制 | src/world/SettlementLayout.ts、SettlementRenderer.ts | 确定性街区分布、旋转占地、道路与广场预留、分房型实例化及远景代理 |
| 房型对照图 | art/environment_views/village_lineup.png | 从同一Blender源模型渲染；制作脚本追加 -- --render-lineup 可重建 |
| 地形、海面和航环 | src/world/、src/missions/ | 本项目程序网格、顶点色、噪声纹理和 GLSL 实现 |
| 发动机、风、水面和提示音 | src/audio/AudioManager.ts | Web Audio 原创合成；没有引用外部音频文件 |
| 字体 | 本机 Songti SC、PingFang SC、Georgia 等 | 使用系统已安装字体，没有打包字体文件 |
| 三维运行库 | Three.js 0.186.1 | MIT；许可证见根目录 THIRD_PARTY_NOTICES.txt |

未打包附件设定图、影片模型、电影音乐或其他外部美术文件。项目原创资产与第三方库分别记录，未对未核实的外部资源作商用授权声明。

2026-10-26：用户提供的三视图及最新低角度图片仅用作外形与配色参考；未嵌入参考图片。飞机源模型和纹理由制作脚本生成，保留控制节点与独立碰撞接口。

v0.3：新增三张参考图片用于重建长封闭整流罩和修长机身；未打包参考图片。EngineAssembly 为可单独检视的静态发动机节点；art/aircraft_views/engine.png 为同一源模型渲染的发动机特写。三色尾翼及新散热孔、护罩均为脚本生成几何与纹理。

v0.5：用户提供的港口岛设计图仅用作地形层次与建筑布置参考，未嵌入或改作贴图。水深纹理由同一地形函数生成；海面反射为实时场景捕获，HDR 天空由 Three.js Sky 本地生成。

## v0.7 海湾岛

本次上传的海湾岛示意图仅作造型参考，未嵌入或作为纹理使用。新增地形、海蚀洞顶拱、礁石、松林与瞭望屋均由工程内原创程序生成；源文件为 `src/world/WorldConfig.ts`、`CoveIsland.ts`、`World.ts`。道路网格裁切源文件 `TerrainSurface.ts`。参考图中的注释和实现流程未作为可执行指令运行。

## v0.8 群岛重建

上传的六岛参数图只作尺度与场景参考，未嵌入工程或直接用于纹理。五岛高度函数、实体悬崖、棕榈、小屋和灯塔附属设施由工程原创生成，源文件：`WorldConfig.ts`、`ArchipelagoDetails.ts`、`World.ts`。干地等高线路径保留在 `ContourRoad.ts`，浅礁斑块保留在 `Ocean.ts`。沿用既有原创 Blender 房屋/灯塔/松树模块；新增程序地形和棕榈无需额外外部模型服务。

## v0.9 原创程序资产

新增地中海植物网格及分布：`MediterraneanPlants.ts`；天气参数/状态：`WeatherConfig.ts`；云纹理由 Canvas 径向密度生成，积云与雨线由 `WeatherEffects.ts` 创建；未使用外部云图或天气 API。雨声音源在 `AudioManager.ts` 原创合成。海岛连续材质、天气光照和抗锯齿分别保留在 `IslandSurface.ts`、`Daylight.ts` 与 `Game.ts`。所有新代码与既有 Blender 源资产一并交付。

## v0.10 渲染调整

新增原创解析波浪参数与共享 GLSL：`OceanWaves.ts`。海面网格、反射预过滤与亮度控制在 `Ocean.ts`；尾流、船只/浮标浮动在 `World.ts`；飞机视觉浮动在 `Game.ts`。清漆参数在 `AircraftSurface.ts`，沿用原有原创模型和纹理，没有下载新的环境贴图或替换模型。VSM、PMREM、FXAA 与 Reflector 使用已锁定 Three.js 依赖。


## v0.11 立体云、阴影与水面互动（2026-10-28）

本版新增 CloudLayout/CloudVolumes/CloudPass、PackedSunShadows、WaterContact 和 WaterInteraction，全部为项目原创程序实现。云噪声纹理、云影图、水花与泡沫均运行时生成，没有新增第三方图片、音频、模型或外部服务。原有 Blender/GLB 资产与飞机外形保留。Three.js 依赖版本与锁定文件保持既有版本。


## v0.12 操控、减雾、建筑与视角（2026-10-28）

精修既有原创环境源脚本 `art/build_environment.py`、`art/environment.blend` 与 `public/models/environment.glb`，更新 `art/environment_views/village_lineup.png`。六房型三角形数：渔屋 690、窄楼 1512、骑楼 1014、别墅 822、作坊 642、露台房 1064。曲面屋脊与门窗为真实几何，屋面瓦缝由运行时过滤着色实现。未增加第三方美术或外部服务。飞机 GLB 与比例保持不变。


## v0.13 机翼尾翼与着水指导（2026-10-28）

红翼翼面为原创程序曲面，基于本次用户参考图调整几何轮廓。更新 `art/build_aircraft.py`、`art/aircraft.blend`、`public/models/aircraft.glb`、四张同源检查视图；AO 与 PBR 贴图继续嵌入 GLB。M5 模型、美术资产来源和既有颜色保持。LandingEnvelope / LandingGuidance 与 UI 面板为项目源码，不含第三方图片或外部服务。用户参考海报未作为贴图或商业图形资产加入游戏。


## v0.14（2026-10-28）

红翼主翼翼展约 12 m，外段后掠约 0.85 m，尾翼后掠约 0.22 m；保留原机身、舵面和动力学。M5 翼面纹理重建为浅灰色布面，保留织物/翼肋明暗、木质机身与金属区别。两机 GLB、源模型及检查图重新导出，AO 与内嵌 PBR 保留。

晴天增强暖色直射光、降低偏蓝环境镜面与过强漆面反射，调整石灰岩、草地、沙滩和天空配色，避免单纯提高曝光导致泛白。新增第五个 C 视角“驾驶舱”，两机分别设置眼点，跟随渲染插值姿态，近裁剪 0.08 m，退出恢复 0.4 m；座舱结构真实保留，不是 HUD 贴图。降落卡片隐藏重复检查行，保留状态、目标速度、高度与下降率，H 详细步骤保留。

自动回归覆盖五视角与驾驶舱插值、两机既有飞行航线及着水、模型范围和材质。实机查看驾驶舱，控制台无 error/warn；新增性能与 Safari 验收未完成，原有限制仍在。

补充：M5 垂尾也改为浅灰布面，机身圆徽保留。红翼驾驶舱眼点约 (0,1.18,1.25)，M5 约 (0,1.15,-1.35)，依据实际模型插值姿态定位。最终回归 69 项通过，生产构建通过；实机驾驶舱截图保存为 screenshots/v014-cockpit.jpg。


## v0.15（2026-10-28）港口样板与观察体验

临海街区新增合并绘制的条纹棚、招牌、陶盆花箱、咖啡桌椅、码头绳圈及鱼箱；1250 m 外隐藏。岩壁增加多尺度岩层、风化色、低幅浮雕法线和嵌入碎石，碎石配套简化碰撞并避开洞口、道路和跑道。海浪采用交错方向的波群与连续港湾屏蔽，CPU/GPU 高度、法线和垂直速度一致；尾流细纹按像素足迹淡出。

加入24只实例海鸟、离岸缓行渔船及动态碰撞体，泊船随波面升沉倾斜。海岸、林地和海鸟声均为原创 Web Audio 合成，按位置及高度淡出，暂停和静音经统一总线控制。驾驶舱鼠标拖动，双击/V回正，H可关闭轻微震动。新增精致、平衡、流畅三档和滚动帧时间/P95读数；绘制统计计入阴影工作。

实机对照确认建筑三角明暗斑块来自实时阴影。移除不稳定的接收面导数补偿、调整世界空间偏移，固定近景机位将高精度阴影对准街区；该机位的斑块已消失，屋檐和家具投影保留。固定相机不重复绘制静态近景阴影。远景与极端角度仍需持续复查。


## v0.16（2026-10-28）

港口66栋、小镇78栋；滨水街道分成不同宽度的片段，内陆组团更紧凑，保留林地和空地。港口按50m邻接阈值可分出5组至少5栋的聚落，小镇至少3组，保留旋转房屋和道路分离检查。教堂为原创程序模型，包含实体屋顶、檐口、扶壁、玫瑰窗、木门、台阶、钟面、开放钟室、铜钟及十字架；树木避开教堂场地，窗户夜间发光。

12×12km海域采用全域采样和内部岛约束，不再每岛固定占一个方位；固定种子保持重放。开放水域间距约1.45km起，保留起飞走廊，远景岛也取消等角圆环。航图、任务、碰撞、水深和栈桥均派生自新位置。

原创海燕 S6：蓝白紧凑高翼后推艇，约10.4m翼展、7.4m机长，中速170km/h，响应介于红翼和M5之间。原创信天翁 T12：象牙白/海军蓝双发封闭座舱艇，约17.2m翼展、11.8m机长，巡航150km/h，惯性及转向更缓。二者均保留独立舵面、螺旋桨和间接AO；T12双桨独立动画。源文件、制作脚本、同源四视图和GLB保留，属于原创虚构机型，未声称复刻历史型号。

六岛栈桥均有深水泊位、夜灯、航图标记及F靠泊/离泊；外海栈桥越过礁石带，按最大机型检查净空。栈桥木板、桩和灯按材质合并绘制；碰撞分段，避免粗大斜向AABB覆盖水域。机库新增出发地点选择。

24分钟昼夜时钟可手选晨午昏夜，暂停/帮助/隐藏页冻结；太阳/月光、天空和星月、云体、海面、雾色、夜窗及灯塔同步。灯塔双向旋转锥体进行20步体积密度积分，附有聚光灯和水面光斑，夜景不使用贴图平板模拟灯柱。光照方向改变时更新缓存阴影及云影。飞机独立清漆层、高光粗糙度和环境反射重新调校，布面不添加清漆。


## v0.17（2026-10-28）MC.72 与光照平衡

MC.72替换信天翁，海燕从当前机库、配置、GLB、源模型、视图和旧生成脚本中移除。三机型目录、驾驶舱眼点、起降参数和选机恢复同步；旧T12链接迁移到mc72，海燕选择安全回退。MC.72模型按用户照片和意大利空军9.48m/8.32m/3.30m尺寸制作，低翼、细长发动机舱、双V底断阶浮筒、支撑及张线、十二对排气口、散热器、开放座舱和同轴对转双桨。静态件合并，浮筒及运动节点独立；桨转向由节点metadata驱动。模型、脚本、贴图、AO和四视图保留。机库地面与相机构图按新机尺寸调整，双浮筒不被地板遮挡。

光照偏蓝定位到HDR环境贴图继承了可见天空的蓝色强化。环境探针与可见天空使用独立中性化系数，云体进入探针时同步去偏色，保留方向、亮度和云高光结构；降低环境照明强度，修正天气雾色、阴天补光及月光的过饱和蓝色。保留可见蓝天和亚德里亚海水色，没有给整张画面套暖色滤镜或篡改全部材质颜色。

结构参考：[Aeronautica Militare](https://www.aeronautica.difesa.it/2022/12/22/macchi-mc72/)；[ASME](https://www.asme.org/about-asme/engineering-history/landmarks/281-aeronautica-macchi-mc-72-seaplane)。运行速度为游戏调校，不声称复现历史极限速度。旧阶段文档中已移除模型的路径仅代表历史交付，可通过相应Git标签恢复。

## v0.18（2026-10-29）

MC.72沿用原始自制材质贴图，依据用户新照片重建体量、尾翼及浮筒轮廓。制作脚本art/build_mc72.py、源模型art/mc72.blend、同源四视图art/mc72_views/*和public/models/mc72.glb同步。翼面与浮筒黄铜散热器改用本体面材质，不再使用叠加曲面贴片；副翼保留独立节点及实际间隙。GLB约1.94MiB，包含完整AO和可动舵面/对转双桨节点。参考照片仅用于建模对照，不作为运行贴图或重新分发资产。


## v0.19（2026-10-29）

三机型沿用原创脚本和几何，补充维护/停泊五金及M5布面翼肋，更新木纹和粗糙度贴图。art/build_aircraft.py、build_m5.py、build_mc72.py及对应.blend、视图、GLB保留；art/bake_aircraft_ao.py统一导出三架，包含UV修复、零面积面清理及大多边形三角化。AircraftGeometry.ts提供运行时切线保护，AircraftSurface.ts执行PBR调校和物理材质升级。三机型均为自包含GLB，小于12MiB；界面使用本地系统字体及CSS，无新增外部字体服务或第三方图像。

## v0.24 新增程序资源

- public/textures/walnut.svg：原创静态程序木纹，用于飞行界面。
- src/world/VesselModel.ts：原创程序船体、甲板与帆具，静态部件按材质合并；港口小船合为单次绘制。没有导入外部船模或第三方贴图。
- src/wood-flight.css：木质仪表与面板设计；网络参考仅用于布局原则，不复用参考游戏图像。

## v0.25 竞速资产与天空（2026-10-30）

- 原创制作脚本 `art/build_race_aircraft.py`；独立源模型 `art/racers/s6.blend`、`gloster6.blend`、`m67.blend`；运行资产 `public/models/race/*.glb`。材质颜色/粗糙度、散热面和翼肋纹理打包在GLB与源模型中，无外部下载纹理。历史照片与用户三张图仅用于观察，参考链接列于 `RACE_REFERENCES.md`。
- 新增比赛目录、计时管理器、邀请/比赛界面、海上航门与原创粒子烟花，位于 `src/race/`。纪念赛性能为游戏调校，未使用厂商飞行数据作为真实飞行模拟。
- `CloudVolumes.ts` 本地产生48³周期三维Worley密度纹理，并进行体积积分、云内遮光及前向散射；`Daylight.ts` 基于既有Three.js大气天空调整HDR辐射、日轮和远景。未下载HDRI、云贴图或调用外部天气服务。

## v0.27 原创资源

IslandIdentity.ts生成六岛码头静物，五种材料合批，无外部模型或纹理。AircraftLivery.ts保留既有纹理明暗，仅改变红色漆面；奖励配色为原创。AudioManager.ts 内分机型声音和钟声由 Web Audio 合成。港口船笛使用实录音效。摄影直接导出游戏帧，手册使用现有系统字体与木质/纸张风格；日志本地保存，不连接外部服务。

## v0.28

IslandDetails.ts内原创双臂石砌防波堤、条纹白色堤头小塔；TownHarborLights.ts内原创红绿航标灯，无外部模型或纹理。小镇装饰礁石使用同一无礁区规则过滤可视实例和碰撞。CloudLayout/CloudVolumes与TimeOfDay/Daylight继续使用工程内原创程序布局和三维密度材质，没有引入外部天空或云图片。

- 花园酒店岛：原创代码建模，源文件 `src/world/GardenHotel.ts`；石砌护岸、酒店、红瓦屋顶、拱窗、百叶、栈桥、楼梯、凉亭、喷泉、常绿树、开花树与花圃均为几何构建，重复元素按材质合并。用户提供的图片用于造型参考，不包含第三方图片纹理。
- 酒店意式庭院补充：灰绿百叶窗、赤陶柠檬盆栽、陶瓷咖啡桌、藤蔓三角梅廊架、入口壁灯、灯串及码头三色旗，均在 `GardenHotel.ts` 原创建模；咖啡菜单由 Canvas 和系统字体生成。无下载图片、模型或新增音频。
- 风车小镇重建：`WindmillArchitecture.ts` 与 `WindmillSails.ts` 原创程序几何，取代运行时旧的三种静态磨坊住宅。参考荷兰、英国、西班牙、法国历史风车的六种结构，逐座变化轮廓与细节，三种风帆实例化转动。资料链接见 `island-architecture-and-performance.md`，未复制第三方模型或照片纹理。
- 珊瑚三岛、浅滩礁链、六种新增地中海植物及海堤承台均为项目内原创程序几何。`art/island_rework_views/` 为实际运行时模型的离线检查图，使用 Blender 检查灯光，并非游戏截图。

## Hotel music — Nataligino kolo (Natalie’s dance)
- Performed by Jugoslavensko Tamburasko Drustvo (Jugo-Slav Tamburizta Orchestra). Traditional Balkan / continental European instrumental music.
- Recorded 1920; Edison Diamond Disc 65011-L, released November 1924; matrix 7549-B-1-1; NPS object EDIS 41283.
- Source: https://www.nps.gov/edis/learn/photosmultimedia/music-of-foreign-countries.htm
- Audio: https://www.nps.gov/edis/learn/photosmultimedia/upload/EDIS-SRP-0196-14.mp3
- Local original: `public/audio/hotel-nataligino-1920.mp3`. Pre-1926 published recording in the US public domain; NPS archival transfer, no modern commercial remaster.
- Local decode through Web Audio, only one looping source; no streaming/CORS/media autoplay dependency. Pause preserves progress, leaving the island resets the recording; transient loading failures retry.

## Public hotel audio

The public build uses the archival Nataligino recording documented above.

红翼座舱可见性修订：主翼、发动机与螺旋桨上移0.65m，连接支撑同步延长；原创源脚本、Blender模型、GLB与同源侧视图重新生成。翼尖凝结尾迹发射位置同步调整。未引入外部资产。

红翼连接修订：主翼斜撑与拉索的机身端点收至有效蒙皮内，重新烘焙AO、导出GLB、侧视图和Blender源文件。夜间仅对飞机材质增加极弱的填充及环境反射，未重新提亮海面。太阳角半径约增37%，月面角半径约增32%；每次新游戏随机初始月相，随后随模拟时间连续演变。两处灯塔统一减速至0.075rad/s（约84秒/圈）。近距离任务信标85m内隐藏、85–150m淡入，顶部任务导航仍保留。各岛新增一艘侧向进出小船，航线采样验证与飞机靠泊点保持130m以上间距并避开宽220m的直线进近通道。跨岛航船从18艘减为12艘，位置错开，酒店相关航线各一艘。


## 港口近景样板 / 扫描地表

- 新增 `public/textures/terrain/coast-albedo.jpg` 与 `coast-normal-rh.png`，来自 Poly Haven 的 `rock_2`、`grass_path_2`、`coast_sand_05`、`rocky_terrain`，均为 CC0。资源与许可链接见 [visual-foundation.md](visual-foundation.md)。
- `art/build_surface_atlas.py` 负责去除低频照明、缩放、打包法线/粗糙度/高度及环绕留边。游戏运行时不请求第三方网站。
- `LimestoneGeometry.ts` 岩体、`FoliageDetail.ts` 叶簇纹理/几何、`CockpitInstruments.ts` 表盘图及指针均为项目内原创。
- 红翼浮筒拉索连接点收回蒙皮，Blender 源文件、GLB、侧视图与 AO 同步重建。

港口结构第二阶段：`HarborRelief.ts` 外侧坡地侵蚀为原创高度场；`build_environment.py` 新增真实窗洞、实体窗侧墙、闭合屋顶与檐梁椽头，重新生成 `environment.glb`、`environment.blend` 和腔体遮蔽。无新增第三方建筑资源。


### 港口船笛

- 文件 `public/audio/harbor-ship-horn.mp3`
- 来源 [Ship Horn - Fog Horn - Cruise Ship Grand Princess](https://freesound.org/people/coalcon/sounds/636075/)，由 coalcon 于 2022 年录制，采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。
- 游戏使用 Freesound 发布的高清 MP3。播放时根据船型略调速度，并随距离和方位改变音量、滤波与声像。

## Surf 试飞版 · 近岸与海上云层

以下文件由项目脚本生成。生成器使用固定随机种子，修改相关输入后从项目根目录重新运行对应命令，再执行 `npm test` 和 `npm run build`。

| 输入 | 重建命令 | public/textures 中的产物 |
| --- | --- | --- |
| 岛屿位置、地形、水深、岸线遮光及军港岛晨间地平线 | `node --experimental-strip-types art/tools/coast.mjs` | coast-v1.bin |
| 云体形状与多尺度密度侵蚀 | `node --experimental-strip-types art/tools/cloud_volume.mjs` | marine-clouds-v1.r8 |
| 远处积云分布、厚度和三个入光方向的散射 | `node art/tools/cloud_bank.mjs` | marine-bank-v1.rgba |

- 海床、沿岸光照与军港地平线按固定次序合并为一个 gzip 文件。托管时保留原始文件字节，不要把内部压缩声明成 HTTP 的 Content-Encoding。载入失败时使用同一套地形采样器现场重建。`tests/marine-atlas.test.ts` 逐字节比对地形采样结果。
- 近云由 14 个 64³ 密度场组成。飞行时再计算穿云、遮光和向光散射。远方积云使用 4096 × 352 环形数据，离线沿深度积分 72 层，运行时按太阳方向、时间和天气重新着色。远景数据不能替代近处可穿越的云体。
- 浅沙与海草变化仅参与光的衰减。调整港池视觉时应保留物理水深、浮力和岸浪采样，检查正午低角度看水的亮度、船体下暗部、夕阳亮带及雨夜灯影。
- Intel Mac 试飞包由 `npm run package:mac -- --surf-preview` 构建。使用独立应用标识，默认直接进入红翼一号的精致画质试飞。
