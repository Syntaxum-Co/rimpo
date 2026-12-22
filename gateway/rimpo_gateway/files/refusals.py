"""Why a file was not read, in words for the person who asked."""

REFUSALS = {
    "en": {
        "not_found": "I can’t open that file here. It was deleted, or it isn’t in this room.",
        "unsupported": "I can only read CSV and Excel (.xlsx) files.",
        "too_large": (
            "That file is too large for me. The limits are 10 MB, 100,000 rows and "
            "200 columns."
        ),
        "unreadable": "That file is damaged, so I can’t read it.",
        "protected_or_old": (
            "That file has a password or is in Excel’s old format. Save it as .xlsx "
            "without a password and send it again."
        ),
        "empty": "That file has no data.",
        "no_key": (
            "I don’t have the key to that file, because it was sent before I could read "
            "this room. Send it again."
        ),
        "untrusted": (
            "I can’t confirm who sent that file, so I didn’t open it. Its sender has to "
            "verify their device and send it again."
        ),
        "not_enabled": "I’m not set up to read files.",
        "unavailable": "I can’t read files right now. Try again in a moment.",
    },
    "pt": {
        "not_found": "Não consigo abrir esse arquivo aqui. Ele foi apagado ou não está nesta sala.",
        "unsupported": "Só consigo ler arquivos CSV e Excel (.xlsx).",
        "too_large": (
            "Esse arquivo é grande demais para mim. Os limites são 10 MB, 100.000 linhas "
            "e 200 colunas."
        ),
        "unreadable": "Esse arquivo está danificado e não consigo ler.",
        "protected_or_old": (
            "Esse arquivo tem senha ou está no formato antigo do Excel. Salve como .xlsx "
            "sem senha e envie de novo."
        ),
        "empty": "Esse arquivo não tem dados.",
        "no_key": (
            "Não tenho a chave desse arquivo, porque ele foi enviado antes de eu poder ler "
            "esta sala. Envie de novo."
        ),
        "untrusted": (
            "Não consigo confirmar quem enviou esse arquivo, então não abri. Quem enviou "
            "precisa verificar o aparelho e enviar de novo."
        ),
        "not_enabled": "Não estou configurado para ler arquivos.",
        "unavailable": "Não consigo ler arquivos agora. Tente de novo daqui a pouco.",
    },
}


class FileRefused(ValueError):
    """The file is not read. `code` says why, and nothing about the file."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def explain(code: str, language: str | None) -> str:
    messages = REFUSALS["pt" if (language or "").lower().startswith("pt") else "en"]
    return messages[code]
