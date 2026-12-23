"""The page after signing in to Google or Outlook, in the languages of the app."""

from html import escape
from typing import NamedTuple

from fastapi.responses import HTMLResponse

from ..schedule_texts import Language


class Texts(NamedTuple):
    title: str
    enter: str
    account: str
    warning: str
    failed_title: str
    failed: str


TEXTS: dict[Language, Texts] = {
    "en": Texts(
        "Almost there",
        "Enter this code in rimpo to connect your calendar:",
        "The calendar will be connected to {account}.",
        "If that isn’t your account, or someone sent you here, close this page and don’t give anyone the code.",
        "The calendar wasn’t connected",
        "Go back to rimpo and try again. The access has to be allowed within 10 minutes.",
    ),
    "de": Texts(
        "Fast geschafft",
        "Gib diesen Code in rimpo ein, um deinen Kalender zu verbinden:",
        "Der Kalender wird mit {account} verbunden.",
        "Wenn das nicht dein Konto ist oder dich jemand hierher geschickt hat, schließe diese Seite und gib niemandem den Code.",
        "Der Kalender wurde nicht verbunden",
        "Geh zurück zu rimpo und versuche es noch einmal. Der Zugriff muss innerhalb von 10 Minuten erlaubt werden.",
    ),
    "es": Texts(
        "Ya casi está",
        "Escribe este código en rimpo para conectar tu calendario:",
        "El calendario se conectará a {account}.",
        "Si esa no es tu cuenta, o alguien te envió aquí, cierra esta página y no le des el código a nadie.",
        "El calendario no se conectó",
        "Vuelve a rimpo e inténtalo de nuevo. Hay que permitir el acceso en un plazo de 10 minutos.",
    ),
    "et": Texts(
        "Peaaegu valmis",
        "Kalendri ühendamiseks sisesta see kood rimposse:",
        "Kalender ühendatakse kontoga {account}.",
        "Kui see pole sinu konto või keegi saatis su siia, sulge see leht ja ära anna koodi kellelegi.",
        "Kalendrit ei ühendatud",
        "Mine tagasi rimposse ja proovi uuesti. Juurdepääs tuleb lubada 10 minuti jooksul.",
    ),
    "fr": Texts(
        "Presque terminé",
        "Saisissez ce code dans rimpo pour connecter votre agenda :",
        "L’agenda sera connecté à {account}.",
        "Si ce n’est pas votre compte, ou si quelqu’un vous a envoyé ici, fermez cette page et ne donnez le code à personne.",
        "L’agenda n’a pas été connecté",
        "Retournez dans rimpo et réessayez. L’accès doit être autorisé dans les 10 minutes.",
    ),
    "it": Texts(
        "Ci siamo quasi",
        "Inserisci questo codice in rimpo per collegare il tuo calendario:",
        "Il calendario verrà collegato a {account}.",
        "Se non è il tuo account, o se qualcuno ti ha mandato qui, chiudi questa pagina e non dare il codice a nessuno.",
        "Il calendario non è stato collegato",
        "Torna in rimpo e riprova. L’accesso va consentito entro 10 minuti.",
    ),
    "ja": Texts(
        "あと少しです",
        "カレンダーを接続するには、このコードを rimpo に入力してください：",
        "カレンダーは {account} に接続されます。",
        "自分のアカウントでない場合や、誰かに案内されてここに来た場合は、このページを閉じ、コードを誰にも教えないでください。",
        "カレンダーは接続されませんでした",
        "rimpo に戻って、もう一度お試しください。アクセスは 10 分以内に許可する必要があります。",
    ),
    "ko": Texts(
        "거의 다 됐어요",
        "캘린더를 연결하려면 rimpo에 이 코드를 입력하세요:",
        "캘린더가 {account} 계정에 연결됩니다.",
        "본인 계정이 아니거나 다른 사람이 여기로 보냈다면 이 페이지를 닫고 코드를 누구에게도 알려 주지 마세요.",
        "캘린더가 연결되지 않았어요",
        "rimpo로 돌아가 다시 시도하세요. 10분 안에 접근을 허용해야 합니다.",
    ),
    "pt-BR": Texts(
        "Quase lá",
        "Digite este código no rimpo para conectar sua agenda:",
        "A agenda será conectada a {account}.",
        "Se essa não é a sua conta, ou se alguém mandou você para cá, feche esta página e não passe o código para ninguém.",
        "A agenda não foi conectada",
        "Volte ao rimpo e tente de novo. O acesso precisa ser permitido em até 10 minutos.",
    ),
    "ru": Texts(
        "Почти готово",
        "Введите этот код в rimpo, чтобы подключить календарь:",
        "Календарь будет подключён к {account}.",
        "Если это не ваш аккаунт или вас сюда кто-то направил, закройте страницу и никому не сообщайте код.",
        "Календарь не подключён",
        "Вернитесь в rimpo и попробуйте ещё раз. Доступ нужно разрешить в течение 10 минут.",
    ),
    "zh-CN": Texts(
        "就快完成了",
        "在 rimpo 中输入此代码以连接你的日历：",
        "日历将连接到 {account}。",
        "如果这不是你的账号，或者是别人让你来到这里的，请关闭此页面，不要把代码告诉任何人。",
        "日历未连接",
        "请返回 rimpo 重试。需要在 10 分钟内允许访问。",
    ),
}

STYLE = (
    ":root{color-scheme:light dark}"
    "body{margin:0;padding:48px 24px;font:16px/1.5 system-ui,sans-serif;"
    "background:#fff;color:#182c38}"
    "main{max-width:420px;margin:0 auto}h1{font-size:24px;line-height:1.3;margin:0 0 16px}"
    "p{margin:0 0 16px}.code{font:600 32px/1.2 ui-monospace,monospace;letter-spacing:.08em;"
    "padding:16px;border-radius:12px;background:#dcebe5;color:#174a3d;text-align:center;"
    "user-select:all}.account{overflow-wrap:anywhere}"
    "@media(prefers-color-scheme:dark){body{background:#101c24;color:#e6edf0}"
    ".code{background:#1e3f38;color:#d5efe5}}"
)

HEADERS = {
    "Cache-Control": "no-store",
    # The address has the state of the sign-in.
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
}


def page(language: Language, account: str | None, code: str | None) -> HTMLResponse:
    texts = TEXTS.get(language, TEXTS["en"])
    if code and account:
        title = texts.title
        shown = f"{code[:4]}-{code[4:]}"
        body = (
            f"<p>{escape(texts.enter)}</p><p class=code>{escape(shown)}</p>"
            f"<p class=account>{escape(texts.account.format(account=account))}</p>"
            f"<p>{escape(texts.warning)}</p>"
        )
    else:
        title = texts.failed_title
        body = f"<p>{escape(texts.failed)}</p>"
    return HTMLResponse(
        f'<!doctype html><html lang="{language}"><meta charset=utf-8>'
        '<meta name=viewport content="width=device-width">'
        f"<title>{escape(title)}</title><style>{STYLE}</style>"
        f"<main><h1>{escape(title)}</h1>{body}</main></html>",
        status_code=200 if code else 400,
        headers=HEADERS,
    )
