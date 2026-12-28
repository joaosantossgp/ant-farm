"""What a request to the person must say (`ant_farm/asking.py`), a test for each rule."""
import contextlib
import io
import json
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ant_farm import asking

RUN = {"what": "A porta da loja ganha cor.", "changes": "Quem passa na rua vê a porta azul.", "otherwise": "Fica guardada, e nada muda na loja.",
       "recommended": "let_in", "why": "Outro agente revisou e deu certo.", "seen": False}
QUESTION = RUN | {"text": "Qual cor fica na porta?", "recommended": "Azul",
                  "options": [{"name": "Azul", "meaning": "Igual ao resto da loja"}, {"name": "Vermelho", "meaning": "Chama mais atenção"}]}


class Asking(unittest.TestCase):
    def wrong(self, **more) -> list[tuple[str, str]]:
        return asking.wrong(QUESTION | more)

    def test_a_whole_one_lacks_nothing(self):
        picture = {"file": "porta.png", "name": "Agora", "spot": [0.1, 0.2, 0.3, 0.4]}
        for whole in (RUN, QUESTION, QUESTION | {"seen": True, "pictures": [picture], "kind": "look"}, RUN | {"recommended": "later", "pictures": None}):
            self.assertEqual(asking.wrong(whole), [])
        for short in ("Continua parada", "De 1 a 5/1, na versão 2.0", "Usa o GitHub e/ou o Google"):  # a date and two words with a bar are no path
            self.assertEqual(self.wrong(otherwise=short), [], short)

    def test_each_part_must_be_there(self):
        for part in ("text", *asking.PARTS):
            for empty in (None, " \n", 5):
                self.assertEqual(self.wrong(**{part: empty}), [(part, "is missing")])
        for part in ("recommended", "seen", "options"):
            self.assertIn(part, [found for found, _ in asking.wrong({key: value for key, value in QUESTION.items() if key != part} | {"text": "Qual?"})])
        self.assertEqual({part for part, _ in asking.wrong({})}, {*asking.PARTS, "recommended", "seen"})
        self.assertEqual(asking.wrong("a text"), [("text", "is not an object")])

    def test_a_part_is_one_short_line(self):
        self.assertEqual(self.wrong(what="A porta.\nE a parede."), [("what", "is more than one line")])
        self.assertEqual(self.wrong(what="na porta " * 22), [])
        self.assertEqual(self.wrong(what="na porta " * 22 + "azulado"), [("what", "has 205 characters, and 200 is the most")])

    def test_two_options_or_more_and_the_recommended_is_one_of_them(self):
        one, two = QUESTION["options"]
        self.assertEqual(self.wrong(options=[one]), [("options", "are fewer than two")])
        self.assertEqual(self.wrong(options=[one, one]), [("options", "have the same name twice")])
        self.assertEqual(self.wrong(options=[one, two | {"meaning": ""}]), [("options", "2: its meaning is missing")])
        self.assertEqual(self.wrong(recommended="Verde"), [("recommended", "is not one of Azul, Vermelho")])
        self.assertEqual([part for part, _ in asking.wrong(RUN | {"recommended": "Azul"})], ["recommended"])

    def test_nothing_that_only_a_programmer_reads(self):
        for text, name in (("Depende da #12.", "number of a task"), ("Volta ao a1b2c3d de ontem.", "a commit"), ("Muda src/door/paint de lugar.", "a path"),
                           ("Muda o door.py de lugar.", "a path"), ("Fica em C:/loja de novo.", "a path"), ("Está em https://example.com para ler.", "an address"),
                           ("Escreva para a@example.com.", "an address"), ("Usa o `paint` de novo.", "code"), ("Troca o door_color da loja.", "code"),
                           *((f"O {word} da porta não passou.", "a word of the trade") for word in ("commit", "branch", "merge", "pull request", "driver", "issue", "label", "checks"))):
            (part, why), *_ = self.wrong(what=text)
            self.assertEqual(part, "what")
            self.assertIn(name, why, text)

    def test_a_part_that_says_nothing_or_is_short_english_is_refused(self):
        for text in ("-", "...", "N/A", "TBD", "null"):
            for part in asking.PARTS:
                self.assertEqual(self.wrong(**{part: text}), [(part, "says nothing")], text)
        self.assertEqual(self.wrong(changes="Remove old button now"), [("changes", "does not read as Portuguese")])
        for text in ("Nothing changes today", "Add new page"):
            self.assertEqual(self.wrong(changes=text), [("changes", "does not read as Portuguese")], text)

    def test_a_short_sentence_in_portuguese_is_never_refused(self):
        for text in ("Tudo continua igual hoje", "Clientes pagam menos frete", "Cada pessoa escolhe sozinha", "Nada muda.", "Loja abre mais cedo", "Botão azul bem maior",
                     "Igual à cor antiga", "Tudo fica como antes", "Fotos aparecem primeiro", "Remove fotos antigas", "Site carrega mais rápido hoje", "Preço aparece antes",
                     "Menos cliques", "Ninguém percebe diferença", "Porta azul combina melhor", "Pedidos novos chegam primeiro", "Caso for preciso", "Lista mostra menos coisas"):
            self.assertEqual(self.wrong(changes=text), [], text)

    def test_a_long_text_is_refused_at_once(self):
        start = time.perf_counter()
        self.assertEqual(len(self.wrong(what="x" * 5_000)), 1)
        self.assertLess(time.perf_counter() - start, 1)

    def test_a_request_in_english_is_refused(self):
        for text in ("The door of the shop is blue.", "Paint the door and tell customers", "Turn on package prices, start test, Settings row, docs, and the rest"):
            self.assertEqual(self.wrong(text=text), [("text", "does not read as Portuguese")], text)

    def test_only_the_question_asks(self):
        for part in ("what", "changes", "otherwise", "why"):
            self.assertEqual(self.wrong(**{part: "Por exemplo: qual cor fica na porta?"}), [(part, "asks something, and only `text` does")])

    def test_what_is_seen_has_a_picture_and_its_name_leads_nowhere(self):
        self.assertEqual(self.wrong(seen=True), [("pictures", "are missing, and it is about something that is seen")])
        for file in ("../porta.png", "a/b.png", "C:porta.png", "porta.svg", ".png", None):
            self.assertEqual([part for part, _ in self.wrong(seen=True, pictures=[{"file": file}])], ["pictures"], file)
            self.assertEqual(asking.pictures([{"file": file}]), [])
        self.assertEqual(asking.pictures([{"file": "a.png", "spot": [0, 0, 2, 1], "name": 3}]), [{"file": "a.png", "name": None, "spot": None}])

    def test_the_command_says_each_line_and_which_question(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / "asked.json"

            def run(asked) -> tuple[int, str]:
                file.write_text(asked if isinstance(asked, str) else json.dumps(asked), encoding="utf-8")
                with mock.patch.object(sys, "argv", ["asking", str(file)]), contextlib.redirect_stdout(io.StringIO()) as out:
                    return asking.main(), out.getvalue().strip()

            self.assertEqual(run([QUESTION, QUESTION]), (0, "whole"))
            self.assertEqual(run([QUESTION, QUESTION | {"why": None}]), (1, "question 2: why is missing"))
            self.assertEqual(run([QUESTION] * 9), (1, "the questions are 9, and 8 is the most"))
            self.assertEqual(run([]), (1, "there is no question"))
            self.assertEqual(run("{")[0], 2)

    def test_what_many_lack_is_said_once(self):
        self.assertEqual(asking.lacks([QUESTION, QUESTION | {"why": "", "what": ""}, QUESTION | {"what": ""}]), ["what", "why"])
        self.assertEqual(asking.lacks(None), [*asking.PARTS, "recommended", "seen"])

    def test_the_example_the_drivers_copy_is_whole(self):
        text = (Path(__file__).resolve().parents[1] / "docs" / "driver.md").read_text(encoding="utf-8")
        start = text.index('{"text": "Qual cor')
        self.assertEqual(asking.wrong(json.loads(text[start:text.index("\n\n", start)])), [])


if __name__ == "__main__":
    unittest.main()
