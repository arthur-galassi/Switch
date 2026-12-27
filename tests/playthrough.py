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

    def portrait(actor, hair, sheet="mirror"):
        # Compare a imagem no mesmo espelho, com o mesmo enquadramento.
        canvas = page.locator(
            f'canvas[data-ready="true"][data-actor="{actor}"][data-hair="{hair}"]:visible'
        )
        canvas.wait_for()
        if sheet:
            assert canvas.get_attribute("data-sheet") == actor + "-" + sheet
            assert canvas.evaluate("el => el.width > 300 && !!el.getContext('2d')")
        else:
            assert not canvas.get_attribute("data-sheet")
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

    # Depois do HTML, nenhuma cena precisa de rede.
    page.context.set_offline(True)
    def choose(label, passage):
        page.locator(".passage").get_by_text(label, exact=True).click()
        page.wait_for_function("name => SugarCube.State.passage === name", arg=passage)
        check()

    go("Apartamento")
    original_leo = character()
    assert original_leo["id"] == "leo"
    choose("Aceitar a aposta", "Corrida")
    choose("Arriscar o salto pela obra", "Boa noite")
    go("Sono", "Despertar")
    assert character()["id"] == "ana"
    assert character()["name"] == original_leo["name"] == "Léo"
    assert character()["age"] == original_leo["age"]
    assert page.evaluate("SugarCube.Engine.backward()")
    assert character() == original_leo
    go("Despertar", "Transformação")
    mirror = page.frame_locator(".chapter-shot iframe")
    mirror.locator("#play:enabled").wait_for()
    mirror.locator("#progress").fill("3000")
    assert mirror.locator("#timer").inner_text() == "3,0 s"
    choose("Trancar a porta e conferir o celular", "Corredor")
    go("Cozinha")
    dialogue = page.locator(".passage").inner_text()
    assert "Chora, piloto" in dialogue and "louça da semana é sua" in dialogue
    go("Registro", "Vestir")
    choose("Pedir a manhã de folga", "Manhã")
    go("Quarto")
    assert character()["clothes"]["shirt"] == "sage"
    go("Prévia", "Manhã", "Até amanhã", "Início", "Léo")
    portrait("leo", "brown", "room")
    page.locator("#previous").click()
    assert page.evaluate("SugarCube.State.passage") == "Início"
    go("Ana", "Espelho")
    assert character()["id"] == "ana"
    assert character()["hair"]["color"] == "brown"
    before = portrait("ana", "brown")

    go("Detalhe")
    assert portrait("ana", "brown") != before
    assert page.locator(".stage").get_attribute("data-camera") == "portrait"
    go("Quarto", "Armário", "Blusa")
    blouse = portrait("ana", "brown", "fashion")
    go("Armário", "Minissaia", "Armário", "Cropped")
    assert portrait("ana", "brown", "fashion") != blouse
    assert character()["clothes"] == {"shirt":"crop", "pants":"mini", "shoes":"white"}
    go("Quarto", "Clínica", "Redução mamária", "Clínica", "Aumento mamário")
    assert character()["body"]["bust"] == 50
    original = portrait("ana", "brown", None)
    go("Recuperação")
    assert character()["body"]["bust"] == 75
    assert portrait("ana", "brown", None) != original
    assert page.evaluate("SugarCube.Engine.backward()")
    assert character()["body"]["bust"] == 50
    assert page.evaluate("SugarCube.Engine.forward()")
    assert character()["body"]["bust"] == 75
    go("Quarto", "Clínica", "Redução de glúteos", "Recuperação")
    changed = character()
    job = page.evaluate("SugarCube.setup.genesisJob()")
    assert job["actor"] == "ana" and job["camera"] == "profile"
    assert job["clothes"] == changed["clothes"] and job["body"] == changed["body"]
    assert changed["body"]["glutes"] == 25 and changed["body"]["bust"] == 75
    assert page.evaluate("SugarCube.Save.slots.save(1)")
    go("Costas", "Corpo", "Armário", "Básico")
    assert page.evaluate("SugarCube.Save.slots.load(1)")
    assert character() == changed
    go("Quarto", "Clínica", "Aumento de glúteos", "Recuperação",
       "Quarto", "Clínica", "Redução mamária", "Recuperação", "Armário", "Básico")
    assert character()["body"]["glutes"] == character()["body"]["bust"] == 50
    go("Quarto", "Salão", "Loiro")
    portrait("ana", "blonde", "salon")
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
    portrait("ana", "blonde", None)

    # Comece outra partida na mesma origem, mantendo o salvamento local.
    page.evaluate("sessionStorage.clear()")
    page.context.set_offline(False)
    page.reload()
    page.context.set_offline(True)
    go("Início", "Léo", "Espelho")
    assert character()["id"] == "leo"
    previous = portrait("leo", "brown")
    assert previous != before
    for dest, color in [("Preto", "black"), ("Ruivo", "copper")]:
        go("Quarto", "Salão", dest, "Quarto", "Espelho")
        photo = portrait("leo", color)
        assert photo != previous
        previous = photo
    assert page.evaluate("SugarCube.Save.slots.load(0)")
    assert page.evaluate("SugarCube.State.passage") == "Espelho"
    assert character() == saved
    assert portrait("ana", "blonde") == dyed

    # A pista desbloqueia a terceira saída somente na partida atual.
    go("Quarto", "Plantão", "Fita")
    page.locator('.stage canvas[data-sheet="recorder"]').wait_for()
    assert page.locator(".stage video").count() == 0
    page.emulate_media(reduced_motion="no-preference")
    page.wait_for_function("""() => {
        const clip = document.querySelector('.stage video');
        return clip && !clip.paused && clip.currentTime > 0 && clip.videoWidth > 0;
    }""")
    with page.expect_download() as png:
        page.evaluate("SugarCube.setup.captureScene()")
    assert png.value.path().read_bytes().startswith(b"\x89PNG")
    page.emulate_media(reduced_motion="reduce")
    page.locator(".stage video").wait_for(state="detached")
    go("Agulha", "Resposta", "Plantão", "Agulha")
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
