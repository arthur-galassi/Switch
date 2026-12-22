"""Teste o Switch.html compilado com Python 3, Playwright e Chromium."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def play(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.goto(url)
    page.wait_for_function("window.SugarCube && SugarCube.State.passage")

    def check():
        errors.extend(page.locator(".passage .error, .passage .link-broken").all_inner_texts())
        assert not errors, errors

    def character():
        return page.evaluate("SugarCube.State.variables.character")

    def portrait(actor, hair):
        # Compare a imagem no mesmo espelho, com o mesmo enquadramento.
        canvas = page.locator(
            f'canvas[data-ready="true"][data-actor="{actor}"][data-hair="{hair}"]:visible'
        )
        canvas.wait_for()
        assert canvas.evaluate("""el => {
            const gl = el.getContext('webgl2');
            return gl && !gl.isContextLost() && gl.drawingBufferWidth > 0;
        }""")
        check()
        return canvas.screenshot()

    def go(*destinations):
        for destination in destinations:
            if destination in ("Ana", "Léo"):
                page.locator(".passage").get_by_text(destination, exact=True).click()
                destination = "Quarto"
            else:
                page.locator(f'.passage a[data-passage="{destination}"]').click()
            page.wait_for_function("name => SugarCube.State.passage === name", arg=destination)
            check()

    go("Léo")
    page.locator("#previous").click()
    assert page.evaluate("SugarCube.State.passage") == "Início"
    go("Ana", "Espelho")
    assert character()["id"] == "ana"
    assert character()["hair"]["color"] == "brown"
    before = portrait("ana", "brown")

    go("Detalhe")
    assert portrait("ana", "brown") != before
    assert page.locator(".stage").get_attribute("data-camera") == "portrait"
    go("Quarto", "Salão", "Loiro")
    assert character()["hair"]["color"] == "blonde"
    assert page.evaluate("SugarCube.Engine.backward()")
    assert character()["hair"]["color"] == "brown"
    assert page.evaluate("SugarCube.Engine.forward()")
    go("Quarto", "Espelho")
    assert page.evaluate("SugarCube.State.variables.scene.location") == "bedroom_mirror"
    saved = character()
    assert saved["hair"]["color"] == "blonde"
    dyed = portrait("ana", "blonde")
    assert dyed != before
    with page.expect_download() as png:
        page.evaluate("SugarCube.setup.captureScene()")
    assert png.value.path().read_bytes().startswith(b"\x89PNG")
    assert page.evaluate("SugarCube.Save.slots.save(0)")

    go("Quarto", "Academia", "Treino")
    trained = character()["body"]["muscle"]
    assert trained > saved["body"]["muscle"]
    go("Quarto")
    assert page.evaluate("SugarCube.Engine.backward()")
    assert character()["body"]["muscle"] == trained
    go("Quarto", "Armário", "Azul", "Quarto", "Espelho")
    assert character()["body"]["muscle"] == trained
    assert character()["clothes"]["shirt"] == "blue"
    assert character()["hair"] == saved["hair"]
    portrait("ana", "blonde")

    # Comece outra partida na mesma origem, mantendo o salvamento local.
    page.evaluate("sessionStorage.clear()")
    page.reload()
    go("Léo", "Espelho")
    assert character()["id"] == "leo"
    assert portrait("leo", character()["hair"]["color"]) != before
    assert page.evaluate("SugarCube.Save.slots.load(0)")
    assert page.evaluate("SugarCube.State.passage") == "Espelho"
    assert character() == saved
    assert portrait("ana", "blonde") == dyed

    # A pista desbloqueia a terceira saída somente na partida atual.
    go("Quarto", "Plantão", "Fita", "Agulha", "Resposta", "Plantão", "Agulha")
    assert page.locator('a[data-passage="Resposta"]').count() == 0
    go("Estação", "Plantão", "Agulha", "Eco")
    check()


if __name__ == "__main__":
    handler = partial(Files, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(
            executable_path=which("chromium"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        try:
            play(browser.new_page(reduced_motion="reduce"),
                 f"http://127.0.0.1:{server.server_port}/Switch.html")
        finally:
            browser.close()
            server.shutdown()
    print("Switch OK")
