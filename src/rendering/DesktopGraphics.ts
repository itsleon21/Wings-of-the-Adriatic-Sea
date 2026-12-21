export const desktopGame = location.protocol === 'adriatic:';
const key = 'adriatic.desktop.graphics';
export type GraphicsOptions = ReturnType<typeof readGraphics>;
export function readGraphics() {
 let saved;
 try { saved = desktopGame ? JSON.parse(localStorage.getItem(key) ?? 'null') : null; } catch {}
 return {
  handling: desktopGame && saved?.handling !== 'assisted' ? 'realistic' : 'assisted',
  height: ['1080','1440','2160'].includes(saved?.height) ? saved.height as string : 'window',
  aa: ['fxaa','taa','taau','msaa'].includes(saved?.aa) ? saved.aa as string : 'fxaa',
  clouds: ['low','high'].includes(saved?.clouds) ? saved.clouds as string : 'preset',
  reflection: ['on','off'].includes(saved?.reflection) ? saved.reflection as string : 'preset',
  quality: ['cinema','ultra','high','balanced','performance','auto'].includes(saved?.quality) ? saved.quality as string : 'high',
 };
}
export function saveGraphics(options: GraphicsOptions) {
 if (desktopGame) try { localStorage.setItem(key, JSON.stringify(options)); } catch {}
}
export function desktopGraphicsMarkup() {
 if (!desktopGame) return '';
 return `<div id="desktop-graphics">
 <label>渲染分辨率 <select id="desktop-height"><option value="window">随窗口</option><option value="1080">1080p</option><option value="1440">1440p</option><option value="2160">2160p</option></select></label>
 <label>抗锯齿 <select id="desktop-aa"><option value="fxaa">FXAA</option><option value="taa">TAA</option><option value="taau">TAAU</option><option value="msaa">MSAA</option></select></label>
 <label>体积云 <select id="desktop-clouds"><option value="preset">随档位</option><option value="low">低</option><option value="high">高</option></select></label>
 <label>海面反射 <select id="desktop-reflection"><option value="preset">随档位</option><option value="off">关</option><option value="on">开</option></select></label>
 <label>自由飞行操纵 <select id="desktop-handling"><option value="realistic">拟真</option><option value="assisted">辅助</option></select></label>
 <button id="desktop-apply" type="button">应用并重启游戏</button>
 <h3>性能测试</h3><p>固定镜头航线，每段采样 16 秒。开始前请应用当前设置。</p>
 <div class="benchmark-links"><a href="./?bench=harbor&time=noon&weather=sunny">低空进港</a><a href="./?bench=cloud&time=noon&weather=cloudy">多云穿行</a><a href="./?bench=night&time=night&weather=sunny">夜间进近</a></div>
 </div>`;
}
