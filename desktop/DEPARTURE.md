# 红翼一号离港复测

同一份 `departure-test.js` 通过键盘事件操纵飞机，从实际仪表上读取空速和高度。脚本会重置飞行三次，请使用独立的测试环境。桌面端的测试开关自动创建临时用户目录，不读取玩家存档。

## Intel Mac

在 Intel Mac 上从项目根目录运行 `npm run package:mac -- --surf-preview`。把试飞版从磁盘映像复制到「应用程序」后，用终端运行

```sh
"/Applications/Wings of the Adriatic - Surf.app/Contents/MacOS/Electron" --benchmark=departure
```

窗口会自行完成三趟飞行，输出一行以 `DEPARTURE` 开头的 JSON 后退出。直接双击图标则进入正常试飞。

## Chrome

运行 `npm run build` 和 `npm run preview -- --port 4185 --strictPort`。另开终端，在项目根目录使用装有 Playwright 的 Python 执行以下代码。该测试使用本机 Chrome，并将测试数据写到标准输出。

```python
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True,
        args=["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"])
    page = browser.new_page(viewport={"width":1440,"height":872}, device_scale_factor=1)
    page.add_init_script("""let s0=302365;Math.random=()=>{
      s0=(Math.imul(1664525,s0)+1013904223)>>>0; return s0/4294967296
    }""")
    page.goto("http://127.0.0.1:4185/index.html?aircraft=redwing&quality=high&weather=sunny&launch=1",
              wait_until="load", timeout=125000)
    print(json.dumps(page.evaluate(Path("desktop/departure-test.js").read_text())))
    browser.close()
```

## 判读

- 分开执行两种测试。保持窗口可见，不在后台同时进行编码或构建。先确认输出中的画布尺寸、画质及每次最高海拔，未完成拉起的记录应单独检查。
- `readyWithWarmupMs` 包含资源加载、着色器预热及首批帧采样。三趟在同一次启动内执行。第一趟含首次滑跑，随后两趟复用已加载的资源。
- 每趟等待 2 秒，解缆后持续加油。空速达到 60 km/h 拉起，海拔达到 45 米松杆。记录 17.5 秒。帧时间来自浏览器动画帧间隔，包含主线程等待和显示调度。
- 每趟分别比对平均帧时间 33.3 ms、P99 帧时间 50 ms 两项目标，并检查 `stalls` 中每个超过 100 ms 的事件。浏览器与安装版分开比较。不同平台的窗口合成、缓存和散热状态会影响结果。
- 目视检查时，在停泊、偏航、离水后回望水痕。水痕应留在实际轨迹上，短跳后不能在两次触水之间画出一条连续的泡沫。以贴水、295 米和 1,000 米高度分别检查近浪、远处周期条纹和水面闪烁。

## 红翼一号艇身复测

这版以 `art/sources/redwing-before-hull.glb` 为改造前的源模型。只在修改艇身时需要 Python 和 NumPy。游戏运行时直接加载烘好的模型。

```sh
python3 art/tools/redwing_hull.py
node --experimental-strip-types --test tests/refined-aircraft.test.ts tests/navigation-ui.test.ts tests/redwing-finish.test.ts tests/marine-light.test.ts
```

在机库切到侧视，观察座舱下方的断阶、座舱后缘的弧顶和垂尾下方收细的尾梁。艇身局部坐标以米为单位，艇首为负 Z。断阶前后缘约为 Z = 0.61、0.63。若后续改变艇底，须同步更新 `KeelProfile.ts` 的五段最低点和 `RedwingFinish.ts` 中浅色护底漆的转折位置。测试从机型配置读取眼位，校验水平、略抬头、略低头的前视通道。

光照复测采用相同的靠泊点和朝向，依次观察晴天早晚的背光面、晴天正午的艇底反光、雨天和深夜的码头灯。沿海面低空飞行时检查镜面反射与云影是否同步，切换机位后检查旧画面残影。运行离港性能测试时，应单独启动各个客户端，避免首次加载和着色器预热影响其他组的计时。报告分别保留启动时间、飞行帧时间和发生长帧时的速度及高度。

## 海面与云层复测

使用上文的本地预览和 Chrome 环境，等离港计时结束后再采集画面。请为每次采集指定一个新目录，脚本会覆盖其中同名的 JPG 文件。

```sh
python3 desktop/surf-study.py /private/tmp/adriatic-surf-check --port 4185
```

`surf-cameras.json` 保存了 22 个机位。坐标采用游戏世界的米制坐标，时间为十进制小时，例如 18.4 表示 18 时 24 分。脚本在独立浏览器页面内获取游戏实例，使用精致画质、1350 × 795 画布、55° 垂直视场角和固定的初始随机种子。每个机位等待五帧，再记录一张图。加载时间会影响船只和云的初始位置，比较时以整体明暗、边界和材质为准。截图不能用于判断帧率。

- 在 `chase`、`port` 和 `noon` 检查浅水层次、码头桩影和浮筒吃水线。迎光时再看 `sun` 和 `dusk`，确保外海仍有随浪起伏的亮带。
- 在 `fair`、`broken`、`climb` 检查远云轮廓和云底。用 `rainbank` 检查雨幕中是否还露出大片蓝天，近处积云是否比雨云背景过亮。
- 在 `horizon`、`night` 检查日落后云顶是否残留异常白边，以及夜港暖光是否掩盖了暗处的海面。
