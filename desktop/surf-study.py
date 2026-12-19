"""Capture the reference cameras from a local production preview, in a fresh profile."""
import argparse
import json
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

CAMERAS = json.loads(Path(__file__).with_name("surf-cameras.json").read_text())
# Expose the game in this Playwright page only. The preview server and
# distributed build remain untouched. Fail early if Vite changes the entry.
ENTRY = re.compile(
    r'(let \w+=)(new \w+\(\w+\))(,\w+=\w+\(\w+\);window.addEventListener\(`pagehide`)'
)
SETUP = """() => {
  const game = window.seaTest;
  game.loop.stop();
  game.clock.setAutomatic(false);
  game.weather.setAutomatic(false);
  game.daylight.lunarAge = .5;
  game.chase.keepAbove = () => {};
  document.body.classList.add('hud-hidden');
}"""
FRAME = """async ({hour, weather, eye, lookAt}) => {
  const g = window.seaTest;
  g.clock.waitUntil(hour);
  g.weather.select(weather, true);
  g.weatherEffects.clouds.setWeather(weather, true);
  g.chase.update = () => {
    g.camera.position.set(...eye);
    g.camera.lookAt(...lookAt);
    g.camera.fov = 55;
    g.camera.updateProjectionMatrix();
  };
  const clock = g.clock.current;
  g.renderer.toneMappingExposure = .98 + clock.nightness * .18 + clock.warm * .018;
  const ocean = g.world.ocean;
  for (let i = 0; i < 5; i++) {
    const sec = 16 + i / 30;
    g.flight.simulationTime = g.world.time = g.elapsed = sec;
    ocean.material.uniforms.time.value = sec;
    ocean.material.uniforms.windTravel.value = sec * (.12 + g.weather.current.wind * .68);
    ocean.mesh.forceUpdate = true;
    g.render(1, 1/24);
    await new Promise(requestAnimationFrame);
  }
}"""


def capture(browser, port, output):
    page = browser.new_page(viewport={"width": 1350, "height": 795}, device_scale_factor=1)
    errors = []

    def expose_game(route):
        response = route.fetch()
        code, count = ENTRY.subn(r'\1window.seaTest=\2\3', response.text())
        if count != 1:
            errors.append("Check the game entry in the local Vite build.")
            route.abort()
            return
        route.fulfill(response=response, body=code)

    page.route("**/assets/game-*.js", expose_game)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.add_init_script("""let s0=302365; Math.random=()=>{
        s0=(Math.imul(1664525,s0)+1013904223)>>>0; return s0/4294967296;
    }""")
    page.goto(f"http://127.0.0.1:{port}/index.html?aircraft=redwing&quality=high&weather=sunny&launch=1",
              wait_until="domcontentloaded", timeout=120000)
    if errors:
        raise RuntimeError(errors)
    page.wait_for_function("""window.seaTest && seaTest.started &&
        document.querySelector('#viewport')?.dataset?.model?.includes('GLB')""", timeout=230000)
    page.evaluate(SETUP)
    output.mkdir(parents=True, exist_ok=True)
    for camera in CAMERAS:
        page.evaluate(FRAME, camera)
        page.screenshot(path=output / (camera["id"] + ".jpg"), quality=96)
        if errors:
            raise RuntimeError(camera["id"], errors)
    print(f"Captured {len(CAMERAS)} cameras in {output}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--port", type=int, default=4185)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True,
            args=["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"])
        try:
            capture(browser, args.port, args.output)
        finally:
            browser.close()
