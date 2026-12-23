"""What the Gateway itself writes in a room for a schedule, in the languages of the app.

`Texts` names every text, so none can be missing in a language. In braces is what the Gateway
fills in; the tests compare it with English."""

from datetime import datetime
from typing import Literal, NamedTuple, get_args

# The files in public/locales.
Language = Literal[
    "en", "de", "es", "et", "fr", "it", "ja", "ko", "pt-BR", "ru", "zh-CN"
]
LANGUAGES: tuple[Language, ...] = get_args(Language)


class Texts(NamedTuple):
    # Under the question: how to answer, and where the answers go.
    answer_until: str
    consent: str
    # When answers stop counting on another day than the question's.
    time_on_day: str
    # Above the summary, for one person and for more.
    answered: tuple[str, str]
    missing: tuple[str, str]
    nobody_answered: str
    no_summary: str
    separator: str
    started_by: str
    # To the schedule's owner. "Schedules" and "Resume" as in the app.
    paused: str


TEXTS: dict[Language, Texts] = {
    "en": Texts(
        answer_until="Answer in this message’s thread until {until} ({zone}).",
        consent="Your answers go to {provider}, an AI provider, to write one summary for "
        "this room.",
        time_on_day="{time} on {day} {month_name}",
        answered=("Answered ({count}): {names}", "Answered ({count}): {names}"),
        missing=(
            "Didn’t answer ({count}): {names}",
            "Didn’t answer ({count}): {names}",
        ),
        nobody_answered="Nobody answered.",
        no_summary="The summary couldn’t be written. The answers are in the thread.",
        separator=", ",
        started_by="Started by the schedule {name}.",
        paused="{owner}: the schedule “{name}” was paused after {count} failures in a row. "
        "The reason is in the settings of {agent}, under Schedules, where you can resume it.",
    ),
    "de": Texts(
        answer_until="Antworte im Thread dieser Nachricht bis {until} ({zone}).",
        consent="Die Antworten gehen an {provider}, einen KI-Anbieter, der daraus eine "
        "Zusammenfassung für diesen Raum schreibt.",
        time_on_day="{day}.{month}., {time} Uhr",
        answered=(
            "Hat geantwortet ({count}): {names}",
            "Haben geantwortet ({count}): {names}",
        ),
        missing=(
            "Hat nicht geantwortet ({count}): {names}",
            "Haben nicht geantwortet ({count}): {names}",
        ),
        nobody_answered="Niemand hat geantwortet.",
        no_summary="Die Zusammenfassung konnte nicht geschrieben werden. Die Antworten "
        "stehen im Thread.",
        separator=", ",
        started_by="Gestartet vom Zeitplan „{name}“.",
        paused="{owner}: Der Zeitplan „{name}“ wurde nach {count} Fehlern in Folge pausiert. "
        "Der Grund steht in den Einstellungen von {agent} unter „Zeitpläne“. Dort kannst du "
        "ihn auch fortsetzen.",
    ),
    "es": Texts(
        answer_until="Responde en el hilo de este mensaje hasta las {until} ({zone}).",
        consent="Las respuestas se envían a {provider}, un proveedor de IA, para escribir un "
        "resumen para esta sala.",
        time_on_day="{time} del {day}/{month}",
        answered=("Respondió ({count}): {names}", "Respondieron ({count}): {names}"),
        missing=(
            "No respondió ({count}): {names}",
            "No respondieron ({count}): {names}",
        ),
        nobody_answered="Nadie respondió.",
        no_summary="No se pudo escribir el resumen. Las respuestas están en el hilo.",
        separator=", ",
        started_by="Iniciado por la programación «{name}».",
        paused="{owner}: la programación «{name}» se pausó tras {count} fallos seguidos. El "
        "motivo está en los ajustes de {agent}, en «Programaciones», donde puedes reanudarla.",
    ),
    "et": Texts(
        answer_until="Vasta selle sõnumi jutulõngas. Vastuseid oodatakse kuni {until} "
        "({zone}).",
        consent="Vastused saadetakse tehisaru teenusele {provider}, mis kirjutab neist "
        "jututoale ühe kokkuvõtte.",
        time_on_day="{day}.{month} kell {time}",
        answered=("Vastas ({count}): {names}", "Vastasid ({count}): {names}"),
        missing=("Ei vastanud ({count}): {names}", "Ei vastanud ({count}): {names}"),
        nobody_answered="Keegi ei vastanud.",
        no_summary="Kokkuvõtet ei õnnestunud kirjutada. Vastused on jutulõngas.",
        separator=", ",
        started_by="Käivitas ajakava „{name}“.",
        paused="{owner}: ajakava „{name}“ peatati pärast {count} järjestikust "
        "ebaõnnestumist. Põhjus on agendi {agent} seadetes jaotises „Ajakavad“, kus saad "
        "selle ka jätkata.",
    ),
    "fr": Texts(
        answer_until="Répondez dans le fil de ce message avant {until} ({zone}).",
        consent="Vos réponses sont envoyées à {provider}, un fournisseur d’IA, pour rédiger "
        "un résumé destiné à ce salon.",
        time_on_day="le {day}/{month} à {time}",
        answered=("A répondu ({count}) : {names}", "Ont répondu ({count}) : {names}"),
        missing=(
            "N’a pas répondu ({count}) : {names}",
            "N’ont pas répondu ({count}) : {names}",
        ),
        nobody_answered="Personne n’a répondu.",
        no_summary="Le résumé n’a pas pu être rédigé. Les réponses sont dans le fil.",
        separator=", ",
        started_by="Lancé par la planification « {name} ».",
        paused="{owner} : la planification « {name} » a été mise en pause après {count} "
        "échecs de suite. La raison est indiquée dans les paramètres de {agent}, sous "
        "« Planifications », où vous pouvez la reprendre.",
    ),
    "it": Texts(
        answer_until="Rispondi nel thread di questo messaggio entro le {until} ({zone}).",
        consent="Le risposte vengono inviate a {provider}, un fornitore di IA, per scrivere "
        "un riepilogo per questa stanza.",
        time_on_day="{time} del {day}/{month}",
        answered=(
            "Ha risposto ({count}): {names}",
            "Hanno risposto ({count}): {names}",
        ),
        missing=(
            "Non ha risposto ({count}): {names}",
            "Non hanno risposto ({count}): {names}",
        ),
        nobody_answered="Nessuno ha risposto.",
        no_summary="Non è stato possibile scrivere il riepilogo. Le risposte sono nel thread.",
        separator=", ",
        started_by="Avviato dalla programmazione «{name}».",
        paused="{owner}: la programmazione «{name}» è stata messa in pausa dopo {count} "
        "errori di fila. Il motivo è nelle impostazioni di {agent}, in «Programmazioni», "
        "dove puoi riprenderla.",
    ),
    "ja": Texts(
        answer_until="{until}（{zone}）までに、このメッセージのスレッドで回答してください。",
        consent="回答はAIプロバイダーの{provider}に送信され、このルーム向けの要約が1つ作成されます。",
        time_on_day="{month}月{day}日 {time}",
        answered=("回答あり（{count}人）：{names}", "回答あり（{count}人）：{names}"),
        missing=("回答なし（{count}人）：{names}", "回答なし（{count}人）：{names}"),
        nobody_answered="回答した人はいませんでした。",
        no_summary="要約を作成できませんでした。回答はスレッドにあります。",
        separator="、",
        started_by="スケジュール「{name}」により実行。",
        paused="{owner}：スケジュール「{name}」は{count}回続けて失敗したため、一時停止しました。"
        "理由は{agent}の設定の「スケジュール」で確認でき、そこから再開できます。",
    ),
    "ko": Texts(
        answer_until="{until}({zone})까지 이 메시지의 스레드에 답변해 주세요.",
        consent="답변은 AI 제공업체인 {provider}(으)로 전송되어 이 채팅방을 위한 요약 하나를 "
        "작성하는 데 쓰여요.",
        time_on_day="{month}월 {day}일 {time}",
        answered=("답변함({count}명): {names}", "답변함({count}명): {names}"),
        missing=(
            "답변하지 않음({count}명): {names}",
            "답변하지 않음({count}명): {names}",
        ),
        nobody_answered="아무도 답변하지 않았어요.",
        no_summary="요약을 작성하지 못했어요. 답변은 스레드에 있어요.",
        separator=", ",
        started_by="예약 ‘{name}’에 따라 실행됨.",
        paused="{owner}: 예약 ‘{name}’이(가) {count}번 연속으로 실패하여 일시중지되었어요. "
        "이유는 {agent} 설정의 ‘예약’에서 확인하고 다시 시작할 수 있어요.",
    ),
    "pt-BR": Texts(
        answer_until="Responda no tópico desta mensagem até {until} ({zone}).",
        consent="As respostas vão para {provider}, um provedor de IA, para escrever um "
        "resumo para esta sala.",
        time_on_day="{day}/{month} às {time}",
        answered=("Respondeu ({count}): {names}", "Responderam ({count}): {names}"),
        missing=(
            "Não respondeu ({count}): {names}",
            "Não responderam ({count}): {names}",
        ),
        nobody_answered="Ninguém respondeu.",
        no_summary="Não foi possível escrever o resumo. As respostas estão no tópico.",
        separator=", ",
        started_by="Iniciado pelo agendamento “{name}”.",
        paused="{owner}: o agendamento “{name}” foi pausado depois de {count} falhas "
        "seguidas. O motivo está nas configurações de {agent}, em “Agendamentos”, onde você "
        "pode retomar.",
    ),
    "ru": Texts(
        answer_until="Ответьте в ветке этого сообщения до {until} ({zone}).",
        consent="Ответы отправляются в {provider}, провайдеру ИИ, который составит одну "
        "сводку для этой комнаты.",
        time_on_day="{time} {day}.{month}",
        # Said without a verb, which would need the person's gender.
        answered=("Есть ответ ({count}): {names}", "Есть ответ ({count}): {names}"),
        missing=("Нет ответа ({count}): {names}", "Нет ответа ({count}): {names}"),
        nobody_answered="Никто не ответил.",
        no_summary="Не удалось составить сводку. Ответы есть в ветке.",
        separator=", ",
        started_by="Запущено по расписанию «{name}».",
        paused="{owner}: расписание «{name}» приостановлено, число сбоев подряд: {count}. "
        "Причина указана в настройках агента {agent}, в разделе «Расписания». Там же его "
        "можно возобновить.",
    ),
    "zh-CN": Texts(
        answer_until="请在 {until}（{zone}）之前在此消息的话题中回答。",
        consent="回答会发送给 AI 提供商 {provider}，用于为此房间撰写一份总结。",
        time_on_day="{month}月{day}日 {time}",
        answered=("已回答（{count} 人）：{names}", "已回答（{count} 人）：{names}"),
        missing=("未回答（{count} 人）：{names}", "未回答（{count} 人）：{names}"),
        nobody_answered="没有人回答。",
        no_summary="无法撰写总结。回答在话题中。",
        separator="、",
        started_by="由定时任务“{name}”启动。",
        paused="{owner}：定时任务“{name}”连续失败 {count} 次，已暂停。原因可在 {agent} 的设置中"
        "的“定时任务”里查看，也可以在那里恢复。",
    ),
}


def until_text(language: Language, until: datetime, now: datetime) -> str:
    """The time answers stop counting, with the day if that isn't today. Both are in the
    schedule's zone."""
    time = f"{until:%H:%M}"
    if until.date() == now.date():
        return time
    return TEXTS[language].time_on_day.format(
        time=time,
        day=until.day,
        month=f"{until.month:02}" if language == "ru" else until.month,
        month_name=f"{until:%B}",
    )


def people_line(language: Language, forms: tuple[str, str], names: list[str]) -> str:
    return forms[len(names) != 1].format(
        count=len(names),
        names=TEXTS[language].separator.join(sorted(names, key=str.casefold)),
    )
