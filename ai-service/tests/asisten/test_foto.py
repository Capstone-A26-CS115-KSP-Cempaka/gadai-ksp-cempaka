"""Tes foto lampiran asisten: foto ikut ke Gemini sebagai bagian gambar, tanpa foto tetap teks biasa."""

from types import SimpleNamespace

from app.chatbot import CATATAN_FOTO, KSPAssistant


class GeminiPalsu:
    def __init__(self):
        self.contents = []
        self.models = SimpleNamespace(generate_content=self._buat)

    def _buat(self, model, contents, config):
        self.contents.append(contents)
        return SimpleNamespace(text="jawaban")


def asisten_palsu():
    bot = KSPAssistant.__new__(KSPAssistant)  # tanpa __init__: tidak memuat model/vektor
    bot.gemini_client = GeminiPalsu()
    return bot


def test_tanpa_foto_prompt_teks_biasa():
    bot = asisten_palsu()
    assert bot._call_gemini("halo")[0] == "jawaban"
    assert bot.gemini_client.contents == ["halo"]


def test_dua_foto_dikirim_sebagai_bagian_gambar_dengan_catatan():
    bot = asisten_palsu()
    bot._call_gemini("ini barang apa?", [(b"jpg", "image/jpeg"), (b"png", "image/png")])
    satu, dua, teks = bot.gemini_client.contents[0]
    assert (satu.inline_data.data, satu.inline_data.mime_type) == (b"jpg", "image/jpeg")
    assert (dua.inline_data.data, dua.inline_data.mime_type) == (b"png", "image/png")
    assert teks == "ini barang apa?" + CATATAN_FOTO
